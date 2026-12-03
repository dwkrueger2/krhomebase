'use client'
// file: apps/web/features/code-links/components/CodeRecordView.client.tsx
/**
 * One ID's content in the record panel (web patch 625): the jumps (`CodeJumps`), then the record.
 *
 *  - task: its card (`TaskCodeView`), or New task (`TaskCreateCard`, `NEW_TASK_CODE`), which becomes the card when saved; jumps to each assignee's tasks and the client.
 *  - workstream: the entry's full view, drawn in place with its editor and comments (`WorkstreamEntryLoader`); jumps to the
 *    people it is assigned to (else the writer) and the client.
 *  - client, matter, contact: from the browser's contact list, with no request; their own page is a jump.
 *  - lead: read from the API. user: the person card (`PersonCard`, web patch 633).
 *  - any: an ID typed in the search. The contact list first, then a task and an entry are asked for together; one match
 *    takes the ID's place, two are both offered.
 */

import { websiteAddress, websiteLabel, type Lead, type Task, type WorkstreamActivity, type WorkstreamAssignee } from '@krhomebase/contracts'
import { useEffect, useState, type ReactNode } from 'react'
import { NEW_TASK_CODE, type KRCodeTarget } from '@/components/ui/codeLinks'
import KRCodeLink from '@/components/ui/KRCodeLink.client'
import RainbowBusySpinner from '@/components/ui/RainbowBusySpinner.client'
import { fetchWorkstreamAssignees, fetchWorkstreamEntry } from '@/features/communications/api.client'
import PersonCard from '@/features/communications/components/PersonCard.client'
import WorkstreamEntryLoader from '@/features/communications/components/WorkstreamEntryLoader.client'
import { contactAddressLines } from '@/features/contacts/contactCopyText'
import { useOptionalDataStore } from '@/features/contacts/DataStoreProvider.client'
import type { KRContactRecord } from '@/features/contacts/types'
import { fetchLead } from '@/features/leads/api.client'
import { fetchTask } from '@/features/tasks/api.client'
import TaskCodeView from '@/features/tasks/components/TaskCodeView.client'
import { clientLabelOf } from '@/features/tasks/components/TaskClientPicker.client'
import TaskCreateCard from '@/features/tasks/components/TaskCreateCard.client'
import { L } from '@/lib/KRUtilities'
import { leadHref, pageHref } from '../codeAddress'
import { contactForContactCode, contactForTarget, staffName } from '../codeRecords'
import CodeJumps, { type JumpPerson } from './CodeJumps.client'

const NO_CONTACTS: readonly KRContactRecord[] = []
/** Roles that may not change tasks (the API refuses them too). */
const READ_ONLY_ROLES = ['client', 'external_cpa']

const STYLES = {
  name: 'm-0 text-[14px] font-[800] leading-tight [overflow-wrap:anywhere]',
  muted: 'm-0 text-[11.5px] leading-[1.3] text-(color:--kr-theme-text-muted)',
  text: 'm-0 text-[12px] leading-[1.35] [overflow-wrap:anywhere]',
  label: 'text-[10.5px] font-[700] text-(color:--kr-theme-text-muted)',
  link: 'underline underline-offset-2',
// b1: ' border-red-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
// b2: ' border-blue-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
// b3: ' border-green-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
// b4: ' border-purple-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
} as const

// const b1 = STYLES.b1
// const b2 = STYLES.b2
// const b3 = STYLES.b3
// const b4 = STYLES.b4

const LAYOUT_STYLES = {
  body: 'p-[8px] gap-[6px] grid',
  facts: 'm-0 gap-y-[2px] grid',
  fact: 'gap-x-[6px] grid grid-cols-[72px_minmax(0,1fr)] items-baseline',
  list: 'm-0 p-0 gap-[2px] grid list-none',
} as const

export interface CodeRecordViewProps {
  target: KRCodeTarget
  viewer: { userId: string; role: string } | null
  onDirtyChange: (dirty: boolean) => void
  /** The record was closed or deleted from inside (an entry's own Close or Delete). */
  onGone: () => void
  /** An `any` ID turned out to be this, or the new task was saved as this. */
  onResolved: (target: KRCodeTarget) => void
}

/** A read that is still going, found something, or failed with a sentence. */
type Loaded<T> = { state: 'loading' } | { state: 'done'; value: T } | { state: 'failed'; message: string }

/** Reads once for this key; a later key wins. */
function useLoaded<T>(key: string, read: () => Promise<T>, failure: string): Loaded<T> {
  const [loaded, setLoaded] = useState<Loaded<T>>({ state: 'loading' })
  useEffect(() => {
    let cancelled = false
    setLoaded({ state: 'loading' })
    read().then(
      (value) => {
        if (!cancelled) setLoaded({ state: 'done', value })
      },
      (error: unknown) => {
        L(`[CODE_RECORD_VIEW:80] read failed key=${key}`)
        if (!cancelled) setLoaded({ state: 'failed', message: error instanceof Error && error.message ? error.message : failure })
      },
    )
    return () => {
      cancelled = true
    }
    // The key names the record; a new function for the same record must not read it again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return loaded
}

/** A sentence in place of a record. */
function Notice({ children }: { children: ReactNode }) {
  return (
    <div className={LAYOUT_STYLES.body}>
      <p className={STYLES.text} role="status">
        {children}
      </p>
    </div>
  )
}

/** Loading, for a record read from the API. */
function Waiting() {
  return (
    <div className={LAYOUT_STYLES.body}>
      <RainbowBusySpinner busy hideWhenIdle={false} label="Loading..." size={14} />
    </div>
  )
}

/** Label and value rows; an empty value has no row. */
function Facts({ rows }: { rows: ReadonlyArray<[string, ReactNode]> }) {
  return (
    <dl className={LAYOUT_STYLES.facts}>
      {rows.filter(([, value]) => value).map(([label, value]) => (
        <div className={LAYOUT_STYLES.fact} key={label}>
          <dt className={STYLES.label}>{label}</dt>
          <dd className={STYLES.text}>{value}</dd>
        </div>
      ))}
    </dl>
  )
}

/** The people an entry's tasks jump goes to: those it is assigned to, else its writer. */
export function entryPeople(activity: WorkstreamActivity, staff: readonly WorkstreamAssignee[]): JumpPerson[] {
  const named = activity.assigneeUserIds.map((userId) => ({ userId, name: staff.find((user) => user.id === userId)?.displayName ?? '' })).filter((person) => person.name)
  if (named.length) return named
  return activity.performedByUserId && activity.performedByLabel ? [{ userId: activity.performedByUserId, name: staffName(activity.performedByLabel) }] : []
}

/** "Client 090", for the jumps. */
function clientWords(clientNumber: string | null | undefined): string {
  return clientNumber ? `Client ${clientNumber}` : 'Client'
}

/** A WorkStream entry, in place. */
function EntryView({ code, onDirtyChange, onGone, viewer }: { code: string } & Pick<CodeRecordViewProps, 'onDirtyChange' | 'onGone' | 'viewer'>) {
  const [entry, setEntry] = useState<{ activity: WorkstreamActivity; staff: readonly WorkstreamAssignee[] } | null>(null)
  const [failed, setFailed] = useState('')
  if (failed) return <Notice>{failed}</Notice>
  return (
    <>
      {entry ? <CodeJumps client={entry.activity.clientId ? { clientId: entry.activity.clientId, label: clientWords(entry.activity.clientNumber) } : null} people={entryPeople(entry.activity, entry.staff)} viewerId={viewer?.userId ?? null} /> : <Waiting />}
      <WorkstreamEntryLoader inline viewerRole={viewer?.role ?? null} wsid={code} onClose={onGone} onDirtyChange={onDirtyChange} onFailed={setFailed} onLoaded={(activity, staff) => setEntry({ activity, staff })} />
    </>
  )
}

/** A client, a matter or a contact, from the contact list. */
function ContactView({ target, viewer }: Pick<CodeRecordViewProps, 'target' | 'viewer'>) {
  const store = useOptionalDataStore()
  const contacts = store?.contacts ?? NO_CONTACTS
  const contact = contactForTarget(contacts, target)
  if (!contact) return contacts.length ? <Notice>This ID is not in the contact list.</Notice> : <Waiting />
  const matter = target.kind === 'matter' ? contact.relatedMatters?.find((related) => related.id === target.code) : undefined
  const website = websiteAddress(contact.website)
  const people: JumpPerson[] = viewer ? [{ userId: viewer.userId, name: '' }] : []
  const matters = target.kind === 'matter' ? [] : (contact.isClient ? contact.relatedMatters ?? [] : [])
  const pageLabel = target.kind === 'matter' ? 'Matter page' : contact.isClient ? 'Client page' : 'Contact page'
  return (
    <>
      <CodeJumps client={contact.clientId ? { clientId: contact.clientId, label: clientWords(contact.clientNumber) } : null} page={{ href: pageHref(target), label: pageLabel }} people={people} viewerId={viewer?.userId ?? null} />
      <div className={LAYOUT_STYLES.body} data-kr-element="record-panel-contact">
        <h3 className={STYLES.name}>{matter ? `${matter.matterNumber} · ${matter.title}` : contact.clientDisplayName?.trim() || contact.displayName}</h3>
        <p className={STYLES.muted}>
          {[contact.isClient && contact.clientNumber ? `Client ${contact.clientNumber}` : contact.typeLabel, matter ? contact.clientDisplayName || contact.displayName : contact.ecid ?? contact.icid, matter?.status].filter(Boolean).join(' · ')}
        </p>
        <Facts
          rows={[
            ['Phone', contact.phone],
            ['Phone 2', contact.phoneSecondary],
            ['Email', contact.email],
            ['Website', website ? <a className={STYLES.link} href={website} rel="noreferrer" target="_blank">{websiteLabel(website)}</a> : null],
            ['Address', contactAddressLines(contact).join(', ')],
          ]}
        />
        {matters.length ? (
          <ul aria-label="Matters" className={LAYOUT_STYLES.list}>
            {matters.map((related) => (
              <li className={STYLES.text} key={related.id}>
                <KRCodeLink clientId={contact.clientId} code={related.id} kind="matter" title={`Open Matter ${related.matterNumber} · ${related.title}`} tone="dark">
                  {related.matterNumber}
                </KRCodeLink>{' '}
                {related.title}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </>
  )
}

/** A lead, read by its LCID or id. */
function LeadView({ code, viewer }: { code: string } & Pick<CodeRecordViewProps, 'viewer'>) {
  const loaded = useLoaded<Lead>(code, async () => (await fetchLead(code)).lead, `Lead ${code} could not be read.`)
  if (loaded.state === 'loading') return <Waiting />
  if (loaded.state === 'failed') return <Notice>{loaded.message}</Notice>
  const lead = loaded.value
  const people = lead.assignedToUserId && lead.assignedToLabel ? [{ userId: lead.assignedToUserId, name: staffName(lead.assignedToLabel) }] : []
  return (
    <>
      <CodeJumps client={lead.convertedClientId ? { clientId: lead.convertedClientId, label: clientWords(lead.convertedClientNumber) } : null} page={{ href: leadHref(lead.lcid ?? lead.id), label: 'Lead page' }} people={people} viewerId={viewer?.userId ?? null} />
      <div className={LAYOUT_STYLES.body} data-kr-element="record-panel-lead">
        <h3 className={STYLES.name}>{lead.displayName}</h3>
        <p className={STYLES.muted}>{['Lead', lead.lcid, lead.status].filter(Boolean).join(' · ')}</p>
        <Facts
          rows={[
            ['Phone', lead.phone],
            ['Email', lead.email],
            ['Assigned', lead.assignedToLabel],
            ['Summary', lead.summary],
          ]}
        />
      </div>
    </>
  )
}

/** A staff user, named by the staff list. */
function UserView({ code, viewer }: { code: string } & Pick<CodeRecordViewProps, 'viewer'>) {
  const loaded = useLoaded(code, async () => (await fetchWorkstreamAssignees()).users.find((user) => user.id === code) ?? null, 'The staff list could not be read.')
  if (loaded.state === 'loading') return <Waiting />
  if (loaded.state === 'failed') return <Notice>{loaded.message}</Notice>
  if (!loaded.value) return <Notice>This person is not on the active staff list.</Notice>
  return (
    <div data-kr-element="record-panel-user">
      <PersonCard name={loaded.value.displayName} staffCode={loaded.value.staffCode} userId={code} viewer={viewer} />
    </div>
  )
}

/** What a typed ID may be: the records found for it. */
async function findCode(code: string): Promise<KRCodeTarget[]> {
  const reads = await Promise.allSettled([fetchTask(code), fetchWorkstreamEntry(code)])
  const found: KRCodeTarget[] = []
  if (reads[0].status === 'fulfilled') found.push({ kind: 'task', code })
  if (reads[1].status === 'fulfilled') found.push({ kind: 'workstream', code })
  // Nothing found is only certain when both answered "no such record"; anything else is a failure to say.
  const broken = reads.find((read): read is PromiseRejectedResult => read.status === 'rejected' && (read.reason as { status?: number } | null)?.status !== 404)
  if (!found.length && broken) throw broken.reason
  return found
}

/** An ID whose kind is not known yet. */
function AnyView({ code, onResolved }: { code: string } & Pick<CodeRecordViewProps, 'onResolved'>) {
  const contacts = useOptionalDataStore()?.contacts ?? NO_CONTACTS
  const contact = contactForContactCode(contacts, code)
  const loaded = useLoaded(contact ? '' : code, async () => (contact ? [] : findCode(code)), 'The ID could not be looked up. Try again.')
  const only = contact ? ({ kind: 'contact', code } as const) : loaded.state === 'done' && loaded.value.length === 1 ? loaded.value[0]! : null
  useEffect(() => {
    if (only) onResolved(only)
    // Once per match; the panel's new callback must not report it again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [only?.kind, only?.code])
  if (only || loaded.state === 'loading') return <Waiting />
  if (loaded.state === 'failed') return <Notice>{loaded.message}</Notice>
  if (!loaded.value.length) return <Notice>No task, WorkStream entry or contact has the ID {code}.</Notice>
  return (
    <div className={LAYOUT_STYLES.body}>
      <p className={STYLES.text}>Two records have this ID. Choose one:</p>
      <ul className={LAYOUT_STYLES.list}>
        {loaded.value.map((target) => (
          <li className={STYLES.text} key={target.kind}>
            <KRCodeLink {...target} tone="dark">
              {target.kind === 'task' ? `Task ${code}` : `WorkStream entry ${code}`}
            </KRCodeLink>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** A task being written, for the client it was started from when there is one (web patch 634). */
function NewTaskView({ clientId, ...form }: { clientId: string | null; onCreated: (task: Task) => void; onDirtyChange: (dirty: boolean) => void }) {
  const contact = (useOptionalDataStore()?.contacts ?? NO_CONTACTS).find((known) => clientId && known.isClient && known.clientId === clientId)
  return <TaskCreateCard client={contact ? { id: clientId!, label: clientLabelOf(contact) } : null} {...form} />
}

/** Draws the record an ID names. */
export default function CodeRecordView({ onDirtyChange, onGone, onResolved, target, viewer }: CodeRecordViewProps) {
  switch (target.kind) {
    case 'task':
      if (target.code === NEW_TASK_CODE) return <NewTaskView clientId={target.clientId ?? null} onCreated={(task) => onResolved({ kind: 'task', code: task.id })} onDirtyChange={onDirtyChange} />
      return (
        <TaskCodeView
          canWrite={!READ_ONLY_ROLES.includes(viewer?.role ?? '')}
          renderJumps={(task) => (
            <CodeJumps client={task.clientId ? { clientId: task.clientId, label: clientWords(task.clientNumber) } : null} people={task.assignees.map((person) => ({ userId: person.userId, name: person.label }))} viewerId={viewer?.userId ?? null} />
          )}
          taskId={target.code}
          onDirtyChange={onDirtyChange}
        />
      )
    case 'workstream':
      return <EntryView code={target.code} viewer={viewer} onDirtyChange={onDirtyChange} onGone={onGone} />
    case 'lead':
      return <LeadView code={target.code} viewer={viewer} />
    case 'user':
      return <UserView code={target.code} viewer={viewer} />
    case 'any':
      return <AnyView code={target.code} onResolved={onResolved} />
    default:
      return <ContactView target={target} viewer={viewer} />
  }
}
