'use client'
// file: apps/web/features/communications/components/CommunicationAttributionPanel.client.tsx
/**
 * Entry Context, the panel beside the WorkStream composer (`data-kr-id="communication-attribution-panel"`).
 *
 * History: ported from the old `hb-components/KR-Communications/CommunicationAttributionPanel.client.tsx` (the
 * selected WSID, "Awaiting selection" and a "Coming soon" notice for fuzzy and AI attribution), and removed from the
 * screen in web patch 590 because it served no purpose.
 *
 * Nov 30, 2026 (web patch 601, the requester): brought back as **Entry Context**. It lists what the entry being
 * written is about: the client chosen in the composer and the clients, matters and contacts tagged in the note
 * (`workstreamEntryContext`), each with its people (the client's own contacts and their related contacts and
 * businesses) and their phone, email and address. Nothing is read from the database: the rows come from the
 * browser's contact list.
 *
 *  - **Copy** puts the row's text on the clipboard.
 *  - **Insert** copies it too, and puts it into the note at the caret (`insertIntoWorkstreamEditor`): a name as a chip
 *    that opens the record, a phone formatted, an email as a `mailto:` link, an address on one line.
 *  - The client and matter codes are `KRCodeLink`s (apps/web/AGENTS.md, "Following a code").
 *
 * Dec 1, 2026 (web patch 602, the requester): Copy and Insert are icons (`copy`, and `insert`, an arrow into a bar),
 * named in their tips.
 *
 * Dec 1, 2026 (web patch 609, the requester): the **Billing note** block sits under the header while a client is chosen
 * (`billingNote`, drawn by the billing note feature's `BillingNoteSuggestBlock`, placed by `CommunicationsPanel`).
 *
 * Dec 2, 2026 (web patch 612, the requester): a 3px bar on the left marks each section without taking space: Sea Teal for
 * the Billing note, blue for each client or tagged contact.
 *
 * Dec 2, 2026 (web patch 631, the requester): the panel stays in view while the entries scroll, and while an entry is
 * selected it shows that entry's client, matter and tags (`entryLabel`), with **New entry** to go back to the one being
 * written.
 *
 * Dec 2, 2026 (web patch 635, the requester): the composer's **New contact** box (`++`) is drawn under the header, into the
 * element `newContactRef` receives (`WorkstreamNewContact`).
 *
 * Dec 2, 2026 (web patch 638, the requester): each contact is one line that opens when rested on (`EntryContextPerson`). A
 * contact's or client's chip in an entry opens its line here (`shown`) instead of the record panel.
 *
 * Dec 4, 2026 (FB-0030, web patch 649, the requester: the record panel was intrusive here): a client's code opens the
 * client's WorkStream in a new browser tab, and a matter's code that WorkStream filtered to the matter (`recordHref`,
 * `KRCodeLink` with `href`). A contact's Open does the same for its own page. The record panel is not opened from here;
 * a person's phones, email and address are in their line, which opens when rested on.
 *
 * Density Contract: 8px padding at the edges, 18px buttons, 11px rows. Communication Colors (the dark chat surface).
 *
 * Web patch 650: `tourButton`, the Entry Context tour's flag, at the right of the header (`entry-context-header`).
 *
 * Dec 8, 2026 (web patch 687; voice notes stage V3b, answers A and C): **Probable names (n)** under the header while the
 * note being written holds yellow names (`ProbableNamesSection`, read from `useProbableNames`): Use, New contact, Not a
 * name, and the notice that names left yellow are saved as plain words. Not shown while a saved entry is selected.
 */

import { workstreamTagsOf } from '@krhomebase/contracts'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { KRCodeTarget } from '@/components/ui/codeLinks'
import KRCodeLink from '@/components/ui/KRCodeLink.client'
import { recordHref } from '@/features/code-links/codeAddress'
import type { KRContactRecord } from '@/features/contacts/types'
import { usePreferences } from '@/features/preferences/PreferencesProvider.client'
import { L } from '@/lib/KRUtilities'
import { entryContextPlace, workstreamEntryContext, type EntryContextGroup, type WorkstreamInsertion } from '../workstreamEntryContext'
import { insertIntoWorkstreamEditor } from '../workstreamInsert.client'
import { useProbableNames } from '../probableNames.client'
import EntryContextPerson, { RowActions } from './EntryContextPerson.client'
import ProbableNamesSection from './ProbableNamesSection.client'

interface CommunicationAttributionPanelProps {
  /** The tour flag of the Entry Context help tour, at the top right (web patch 650). */
  tourButton?: ReactNode
  /** The browser's contact list. */
  contacts: readonly KRContactRecord[]
  /** The client chosen in the composer (or the screen's own client), or null. */
  clientId?: string | null
  /** The matter chosen in the composer, or null. */
  matterId?: string | null
  /** The note's HTML as it is being written (its chips add context). */
  noteHtml?: string | null
  /** The selected entry's ID (its context shows); null for the entry being written. */
  entryLabel?: string | null
  /** Back to the entry being written. */
  onNewEntry?: () => void
  /** The AI billing note block (web patch 609), shown under the header; null without a client. */
  billingNote?: ReactNode
  /** Receives the element the New contact box is drawn into (web patch 635). */
  newContactRef?: (element: HTMLElement | null) => void
  /** The contact or client whose chip was pressed in an entry: its line opens; `count` grows with each press (web patch 638). */
  shown?: { target: KRCodeTarget; count: number } | null
}

/** Reusable color, typography, border, and control treatments owned by this component. */
const STYLES = {
  panel: 'border border-(--kr-theme-communication-line) bg-(--kr-theme-communication-surface) text-(color:--kr-theme-communication-text)',
  header: 'border-b border-(--kr-theme-communication-line)',
  eyebrow: 'text-[10px] font-black uppercase tracking-[.08em] text-(color:--kr-theme-communication-accent)',
  heading: 'text-[13px] font-bold leading-tight text-(color:--kr-theme-communication-text)',
  empty: 'text-[11px] leading-[1.3] text-(color:--kr-theme-communication-text-muted)',
  group: 'border-b border-l-[3px] border-b-(--kr-theme-communication-line) border-l-(--kr-theme-communication-accent-strong) last:border-b-0',
  groupName: 'min-w-0 truncate text-[12px] font-bold text-(color:--kr-theme-communication-text)',
  matterTitle: 'min-w-0 truncate text-[11px] text-(color:--kr-theme-communication-text-muted)',
  status: 'text-[10px] text-(color:--kr-theme-communication-text-muted)',
  newEntry: 'h-[20px] shrink-0 cursor-pointer rounded-[3px] border border-(--kr-theme-communication-line) bg-transparent px-[6px] text-[10px] font-bold text-(color:--kr-theme-communication-text-muted) hover:border-(--kr-theme-communication-accent-strong) hover:text-(color:--kr-theme-communication-text)',
// b1: ' border-red-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
// b2: ' border-blue-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
// b3: ' border-green-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
// b4: ' border-purple-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
} as const

// const b1 = STYLES.b1
// const b2 = STYLES.b2
// const b3 = STYLES.b3
// const b4 = STYLES.b4

/** Structural spacing and alignment utilities kept separate from visual treatments. */
const LAYOUT_STYLES = {
  // The column around it stays in view and scrolls (`CommunicationsPanel`).
  panel: 'min-w-0',
  header: 'px-[8px] py-[4px] gap-[6px] flex items-start justify-between',
  headerEnd: 'gap-[6px] flex shrink-0 items-center',
  empty: 'm-0 px-[8px] py-[6px]',
  // 5px after the 3px bar: the text stays 8px from the edge
  group: 'pr-[8px] pl-[5px] py-[4px] gap-[2px] grid',
  line: 'gap-[4px] flex min-w-0 items-center',
  grow: 'min-w-0 flex-1',
  status: 'm-0 px-[8px] py-[3px]',
} as const

/** Resting this long on a line opens it; what opened closes this long after the pointer left the list. */
const REST_MS = 120
const LEAVE_MS = 250

const NONE: readonly string[] = []

/** Entry Context: see the file comment. */
export default function CommunicationAttributionPanel({ tourButton, billingNote = null, clientId = null, contacts, entryLabel = null, matterId = null, newContactRef, noteHtml = null, onNewEntry, shown = null }: CommunicationAttributionPanelProps) {
  const prefixes = workstreamTagsOf(usePreferences().data.preferences)
  const groups: EntryContextGroup[] = useMemo(() => workstreamEntryContext({ contacts, clientId, matterId, html: noteHtml }), [clientId, contacts, matterId, noteHtml])
  const [status, setStatus] = useState('')
  // The yellow names in the note being written (web patch 687).
  const probable = useProbableNames()
  // The lines opened by resting on them, open until the pointer leaves the list, and the one kept open.
  const [opened, setOpened] = useState<readonly string[]>(NONE)
  const [kept, setKept] = useState<string | null>(null)
  const restTimer = useRef(0)
  const leaveTimer = useRef(0)
  useEffect(() => () => {
    window.clearTimeout(restTimer.current)
    window.clearTimeout(leaveTimer.current)
  }, [])

  // A chip was pressed: its line opens and stays open.
  const shownKey = shown ? entryContextPlace(groups, shown.target) : null
  useEffect(() => {
    if (shownKey) setKept(shownKey)
    // Each press, also of the same chip again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown?.count])

  function open(key: string): void {
    setOpened((current) => (current.includes(key) ? current : [...current, key]))
  }

  function leaveList(): void {
    window.clearTimeout(restTimer.current)
    window.clearTimeout(leaveTimer.current)
    leaveTimer.current = window.setTimeout(() => setOpened(NONE), LEAVE_MS)
  }

  function copy(text: string, label: string): void {
    void navigator.clipboard?.writeText(text).then(
      () => setStatus(`Copied ${label}.`),
      () => setStatus('The browser refused the clipboard.'),
    )
  }

  /** Copies the row and puts it into the note at the caret. */
  function insert(text: string, insertion: WorkstreamInsertion, label: string): void {
    void navigator.clipboard?.writeText(text).catch(() => undefined)
    const done = insertIntoWorkstreamEditor(insertion)
    setStatus(done ? `Inserted ${label}.` : `Copied ${label}. Click in the note, then Insert again.`)
    L(`[ENTRY_CONTEXT:104] insert kind=${insertion.kind} done=${done}`)
  }

  return (
    <aside className={`${LAYOUT_STYLES.panel} ${STYLES.panel}`} data-kr-id="communication-attribution-panel">
      {/* Header */}
      <div className={`${LAYOUT_STYLES.header} ${STYLES.header}`} data-kr-element="entry-context-header">
        <div>
          <span className={STYLES.eyebrow}>Entry context</span>
          <h2 className={STYLES.heading}>{entryLabel ? `Entry ${entryLabel}` : groups.length ? 'Copy or insert into the note' : 'Nothing tagged yet'}</h2>
        </div>
        <span className={LAYOUT_STYLES.headerEnd}>
          {entryLabel && onNewEntry ? (
            <button className={STYLES.newEntry} data-kr-action="entry-context-new" title="Show the entry you are writing" type="button" onClick={onNewEntry}>
              New entry
            </button>
          ) : null}
          {/* The tour flag (web patch 650) */}
          {tourButton}
        </span>
      </div>
      {/* Probable names: the yellow names in the note being written (web patch 687) */}
      {entryLabel ? null : <ProbableNamesSection source={probable} tone="dark" />}
      {/* New contact: the composer's editor draws its box here (web patch 635) */}
      <div data-kr-element="entry-context-new-contact" ref={newContactRef} />
      {/* Billing note: the AI suggestion from the note (web patch 609) */}
      {billingNote}
      {!groups.length ? (
        // Empty: no client chosen and nothing tagged
        <p className={`${LAYOUT_STYLES.empty} ${STYLES.empty}`} data-kr-element="entry-context-empty">
          {entryLabel ? 'This entry has no client and nothing tagged. ' : ''}Choose a client, or tag one in the note ({prefixes.client} client, {prefixes.matter} matter, {prefixes.person} person, {prefixes.entity} business{prefixes.contact ? `, ${prefixes.contact} any contact` : ''}{prefixes.newContact ? `, ${prefixes.newContact} new contact` : ''}). Its contacts show here to copy or insert.
        </p>
      ) : null}
      {/* The clients and contacts: an opened line closes once the pointer, or the keyboard, has left them all */}
      <div
        data-kr-element="entry-context-groups"
        onBlur={(event) => {
          if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) leaveList()
        }}
        onPointerEnter={() => window.clearTimeout(leaveTimer.current)}
        onPointerLeave={leaveList}
      >
      {groups.map((group) => (
        // One client (or one tagged contact) and the people around it
        <section className={`${LAYOUT_STYLES.group} ${STYLES.group}`} data-kr-element="entry-context-group" key={group.key}>
          {/* The client; a contact with no client account is named by its own line alone (web patch 638) */}
          {group.code || group.insert ? <div className={LAYOUT_STYLES.line}>
            {group.code && group.codeLabel ? <KRCodeLink {...group.code} href={recordHref(group.code, 'workstream') ?? undefined} title={`Open the WorkStream of ${group.codeLabel} ${group.heading} in a new tab`} tone="dark">{group.codeLabel}</KRCodeLink> : null}
            <span className={`${LAYOUT_STYLES.grow} ${STYLES.groupName}`} title={group.heading}>{group.heading}</span>
            {group.insert ? <RowActions label={group.codeLabel ?? group.heading} onCopy={() => copy(`${group.codeLabel ?? ''} ${group.heading}`.trim(), 'the client')} onInsert={() => insert(`${group.codeLabel ?? ''} ${group.heading}`.trim(), group.insert!, 'the client')} /> : null}
          </div> : null}
          {group.matters.map((matter) => (
            <div className={LAYOUT_STYLES.line} data-kr-element="entry-context-matter" key={matter.key}>
              <KRCodeLink {...matter.code} href={recordHref(matter.code, 'workstream') ?? undefined} title={`Open the WorkStream of Matter ${matter.number} · ${matter.title} in a new tab`} tone="dark">{matter.number}</KRCodeLink>
              <span className={`${LAYOUT_STYLES.grow} ${STYLES.matterTitle}`} title={matter.title}>{matter.title}</span>
              <RowActions label={`matter ${matter.number}`} onCopy={() => copy(`${matter.number} ${matter.title}`, `matter ${matter.number}`)} onInsert={() => insert(`${matter.number} ${matter.title}`, matter.insert, `matter ${matter.number}`)} />
            </div>
          ))}
          {group.people.map((person) => (
            <EntryContextPerson
              key={person.key}
              kept={kept === person.key}
              open={kept === person.key || opened.includes(person.key)}
              person={person}
              shownCount={shownKey === person.key ? shown!.count : 0}
              onCopy={(field, words) => copy(field.text, words)}
              onInsert={(field, words) => insert(field.text, field.insert, words)}
              onKeep={() => {
                // Letting go of it does not close it under the pointer.
                open(person.key)
                setKept((current) => (current === person.key ? null : person.key))
              }}
              onLeave={() => window.clearTimeout(restTimer.current)}
              onReach={() => open(person.key)}
              onRest={() => {
                window.clearTimeout(restTimer.current)
                restTimer.current = window.setTimeout(() => open(person.key), REST_MS)
              }}
            />
          ))}
        </section>
      ))}
      </div>
      {status ? <p className={`${LAYOUT_STYLES.status} ${STYLES.status}`} role="status">{status}</p> : null}
    </aside>
  )
}
