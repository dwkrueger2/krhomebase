'use client'
// file: apps/web/features/communications/components/PersonCard.client.tsx
/**
 * The person card (web patch 633, the requester, Dec 2, 2026): who a staff user is, for every staff user. Picture, name, staff
 * code, email, phone and street address, each of the last three with a copy button; at most five open tasks and five WorkStream entries, one line each, with **Show more** in a new
 * tab. A line opens its record in the record panel.
 *
 * It holds directory details only. **Employee File** is a link for the person's own file, and, for a super admin, to Users;
 * the API decides what opens there. Where it is drawn: beside the WorkStream entries (with an X), and in the record panel,
 * which has its own. Always dark.
 *
 * The lines are read when the card opens and kept for a minute. The picture and details come from the browser.
 */

import type { Task, WorkstreamActivity } from '@krhomebase/contracts'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useThumb } from '@/components/ui/photoThumbs.client'
import { openKRCode, type KRCodeKind } from '@/components/ui/codeLinks'
import KRCopyButton from '@/components/ui/KRCopyButton.client'
import KRHomebaseIcon from '@/components/ui/KRHomebaseIcon.client'
import workDark from '@/components/ui/WorkDark.module.css'
import { tasksHref } from '@/features/code-links/codeAddress'
import { useOptionalDataStore } from '@/features/contacts/DataStoreProvider.client'
import type { KRContactRecord } from '@/features/contacts/types'
import { fetchTasks } from '@/features/tasks/api.client'
import { shortDue } from '@/features/tasks/taskGroups'
import { localToday, taskDueInfo } from '@/features/tasks/taskRows'
import { L } from '@/lib/KRUtilities'
import { fetchWorkstream } from '../api.client'
import { communicationInitials } from '../communicationTypes'
import { enteredByHref } from '../workstreamFilters'
import { writerPhotosOf } from '../writerPhotos'

/** Lines of each list. */
const LINES = 5
/** How long the lines are kept. */
const KEEP_MS = 60_000
const NO_CONTACTS: readonly KRContactRecord[] = []

const STYLES = {
  card: 'bg-(--kr-theme-shell-surface) text-(color:--kr-theme-text)',
  picture: 'rounded-full object-cover',
  initials: 'rounded-full bg-(--kr-theme-muted-surface) text-[16px] font-[800] text-(color:--kr-theme-text)',
  name: 'text-[13px] font-[800] leading-tight [overflow-wrap:anywhere]',
  line: 'text-[11px] leading-[1.35] text-(color:--kr-theme-text-muted) [overflow-wrap:anywhere]',
  link: 'text-(color:--kr-theme-accent) no-underline hover:underline',
  close: 'cursor-pointer rounded-[3px] border border-(--kr-theme-button-primary-background) bg-(--kr-theme-button-primary-background) text-(color:--kr-theme-text-inverse) hover:bg-(--kr-theme-button-primary-hover-background)',
  rule: 'border-t border-(--kr-theme-line)',
  heading: 'text-[10px] font-[800] uppercase tracking-[0.06em] text-(color:--kr-theme-text-muted)',
  row: 'cursor-pointer rounded-[2px] border-0 bg-transparent text-left text-[11px] leading-tight text-(color:--kr-theme-text) hover:bg-(--kr-theme-muted-surface) focus-visible:outline-2 focus-visible:outline-(--kr-theme-accent)',
  date: 'tabular-nums text-(color:--kr-theme-text-muted)',
  late: 'font-[700] tabular-nums text-(color:--kr-theme-danger)',
  icon: 'size-[12px]',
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
  card: 'p-[8px] gap-[6px] grid min-w-0',
  head: 'gap-[8px] flex items-start',
  picture: 'size-[56px] shrink-0',
  initials: 'grid place-items-center',
  words: 'min-w-0 flex-1',
  text: 'm-0',
  close: 'size-[24px] p-0 shrink-0 inline-flex items-center justify-center',
  list: 'pt-[4px] gap-0 grid min-w-0',
  listHead: 'gap-[6px] flex items-baseline justify-between',
  row: 'p-0 gap-[5px] grid min-h-[18px] min-w-0 grid-cols-[54px_minmax(0,1fr)_auto] items-center',
  cut: 'min-w-0 truncate',
} as const

interface PersonLines {
  tasks: Task[]
  entries: WorkstreamActivity[]
  readAt: number
}

const kept = new Map<string, PersonLines>()

async function readLines(userId: string): Promise<PersonLines> {
  // One more than is shown says whether there are more.
  const [tasks, entries] = await Promise.all([fetchTasks({ assigneeUserId: userId, limit: LINES + 1 }), fetchWorkstream({ enteredByUserId: userId, limit: LINES + 1 })])
  const lines = { tasks: tasks.tasks, entries: entries.activities, readAt: Date.now() }
  kept.set(userId, lines)
  return lines
}

/** "12/2" or "12/2/2025". */
export function shortDay(value: string, now = new Date()): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return `${date.getMonth() + 1}/${date.getDate()}${date.getFullYear() === now.getFullYear() ? '' : `/${date.getFullYear()}`}`
}

export interface PersonCardProps {
  userId: string
  name: string
  staffCode: string | null
  /** The signed-in person. */
  viewer: { userId: string; role: string } | null
  /** Draws the X; left out where something else closes it. */
  onClose?: () => void
}

/** A heading with its lines and Show more. */
function Lines({ children, count, empty, href, label, more }: { label: string; count: number; more: boolean; href: string; empty: string; children: ReactNode }) {
  return (
    <section className={`${LAYOUT_STYLES.list} ${STYLES.rule}`}>
      <div className={LAYOUT_STYLES.listHead}>
        <span className={STYLES.heading}>{label}</span>
        {count ? (
          <a className={`${STYLES.line} ${STYLES.link}`} href={href} rel="noopener" target="_blank" title={`${label} (opens in a new tab)`}>
            {more ? 'Show more' : 'Show all'}
          </a>
        ) : null}
      </div>
      {count ? children : <p className={`${LAYOUT_STYLES.text} ${STYLES.line}`}>{empty}</p>}
    </section>
  )
}

/** One line; a press opens the record in the record panel. */
function Line({ code, date, end, kind, late = false, words }: { kind: KRCodeKind; code: string; date: string; late?: boolean; words: string; end: string | null }) {
  return (
    <button className={`${LAYOUT_STYLES.row} ${STYLES.row}`} data-kr-element={`person-card-${kind}`} title={words} type="button" onClick={(event) => openKRCode({ kind, code }, { from: event.currentTarget })}>
      <span className={late ? STYLES.late : STYLES.date}>{date || '—'}</span>
      <span className={LAYOUT_STYLES.cut}>{words}</span>
      <span className={STYLES.date}>{end ?? ''}</span>
    </button>
  )
}

/** Draws the card. */
export default function PersonCard({ name, onClose, staffCode, userId, viewer }: PersonCardProps) {
  const contacts = useOptionalDataStore()?.contacts ?? NO_CONTACTS
  const person = useMemo(() => writerPhotosOf(contacts).get(userId) ?? null, [contacts, userId])
  const thumb = useThumb(person?.photo ?? null)
  const [lines, setLines] = useState<PersonLines | null>(() => kept.get(userId) ?? null)
  const [problem, setProblem] = useState('')
  const today = localToday()

  useEffect(() => {
    const known = kept.get(userId) ?? null
    setLines(known)
    setProblem('')
    if (known && Date.now() - known.readAt < KEEP_MS) return undefined
    let cancelled = false
    readLines(userId).then(
      (read) => {
        if (!cancelled) setLines(read)
      },
      () => {
        L(`[PERSON_CARD:150] lines failed`)
        if (!cancelled) setProblem('The tasks and entries could not be read.')
      },
    )
    return () => {
      cancelled = true
    }
  }, [userId])

  const own = viewer?.userId === userId
  const file = own ? { href: '/?section=user-settings&userSettingsSection=employee-file', label: 'My Employee File' } : viewer?.role === 'super_admin' ? { href: '/?section=firm-settings&firmSettingsSection=users', label: 'Employee File (Users)' } : null
  return (
    <div className={workDark.scope}>
      <section aria-label={name} className={`${LAYOUT_STYLES.card} ${STYLES.card} ${workDark.dark}`} data-kr-id="PersonCard" data-kr-user={userId}>
        {/* Who: picture, name, how to reach them, and the X */}
        <div className={LAYOUT_STYLES.head}>
          {thumb ? <img alt="" className={`${LAYOUT_STYLES.picture} ${STYLES.picture}`} src={thumb} /> : <span aria-hidden="true" className={`${LAYOUT_STYLES.picture} ${LAYOUT_STYLES.initials} ${STYLES.initials}`}>{communicationInitials(name, person?.email ?? '')}</span>}
          <div className={LAYOUT_STYLES.words}>
            <h3 className={`${LAYOUT_STYLES.text} ${STYLES.name}`}>{name}</h3>
            {staffCode ? <p className={`${LAYOUT_STYLES.text} ${STYLES.line}`}>Staff code {staffCode}</p> : null}
            {person?.email ? (
              <p className={`${LAYOUT_STYLES.text} ${STYLES.line}`}>
                <a className={STYLES.link} href={`mailto:${person.email}`}>
                  {person.email}
                </a>
                <KRCopyButton label={`email of ${name}`} value={person.email} />
              </p>
            ) : null}
            {person?.phone ? (
              <p className={`${LAYOUT_STYLES.text} ${STYLES.line}`}>
                <a className={STYLES.link} href={`tel:${person.phone.replace(/[^\d+]/g, '')}`}>
                  {person.phone}
                </a>
                <KRCopyButton label={`phone of ${name}`} value={person.phone} />
              </p>
            ) : null}
            {/* The address on as few lines as it needs; copied as an address block */}
            {person?.addressLines.length ? (
              <p className={`${LAYOUT_STYLES.text} ${STYLES.line}`} data-kr-element="person-card-address">
                {person.addressLines.join(', ')}
                <KRCopyButton label={`address of ${name}`} value={person.addressLines.join('\n')} />
              </p>
            ) : null}
            {file ? (
              <p className={`${LAYOUT_STYLES.text} ${STYLES.line}`}>
                <a className={STYLES.link} data-kr-action="person-employee-file" href={file.href} rel="noopener" target="_blank" title="Opens in a new tab">
                  {file.label}
                </a>
              </p>
            ) : null}
          </div>
          {onClose ? (
            <button aria-label="Close" className={`${LAYOUT_STYLES.close} ${STYLES.close}`} data-kr-action="person-card-close" title="Close" type="button" onClick={onClose}>
              <KRHomebaseIcon className={STYLES.icon} name="close" />
            </button>
          ) : null}
        </div>
        {problem ? (
          <p className={`${LAYOUT_STYLES.text} ${STYLES.line}`} role="status">
            {problem}
          </p>
        ) : lines ? (
          <>
            {/* At most five lines each */}
            <Lines count={lines.tasks.length} empty="No open tasks." href={tasksHref('user', userId)} label="Open tasks" more={lines.tasks.length > LINES}>
              {lines.tasks.slice(0, LINES).map((task) => (
                <Line code={task.id} date={shortDue(task.dueDate, today)} end={task.clientNumber} key={task.id} kind="task" late={taskDueInfo(task, today).overdue} words={task.title} />
              ))}
            </Lines>
            <Lines count={lines.entries.length} empty="No entries." href={enteredByHref(userId)} label="WorkStream entries" more={lines.entries.length > LINES}>
              {lines.entries.slice(0, LINES).map((entry) => (
                <Line code={entry.wsid} date={shortDay(entry.activityAt)} end={entry.clientNumber ?? entry.lcid} key={entry.wsid} kind="workstream" words={entry.title} />
              ))}
            </Lines>
          </>
        ) : (
          <p className={`${LAYOUT_STYLES.text} ${STYLES.line}`} role="status">
            Loading...
          </p>
        )}
      </section>
    </div>
  )
}
