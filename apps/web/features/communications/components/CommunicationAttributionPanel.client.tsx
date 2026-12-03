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
 * Density Contract: 8px padding at the edges, 18px buttons, 11px rows. Communication Colors (the dark chat surface).
 */

import { DEFAULT_WORKSTREAM_TAG_PREFIXES } from '@krhomebase/contracts'
import { useMemo, useState, type ReactNode } from 'react'
import KRCodeLink from '@/components/ui/KRCodeLink.client'
import KRHomebaseIcon from '@/components/ui/KRHomebaseIcon.client'
import type { KRContactRecord } from '@/features/contacts/types'
import { usePreferences } from '@/features/preferences/PreferencesProvider.client'
import { L } from '@/lib/KRUtilities'
import { workstreamEntryContext, type EntryContextField, type EntryContextGroup, type WorkstreamInsertion } from '../workstreamEntryContext'
import { CONTACT_TAG_PREFIX, contactTagAvailable, NEW_CONTACT_TAG_PREFIX } from '../workstreamTags'
import { insertIntoWorkstreamEditor } from '../workstreamInsert.client'

interface CommunicationAttributionPanelProps {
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
  person: 'border-t border-(--kr-theme-communication-line)',
  personName: 'min-w-0 truncate text-[11px] font-bold text-(color:--kr-theme-communication-text)',
  personMeta: 'shrink-0 text-[10px] text-(color:--kr-theme-communication-text-subtle)',
  fieldLabel: 'text-[10px] font-bold text-(color:--kr-theme-communication-text-subtle)',
  fieldValue: 'min-w-0 truncate text-[11px] text-(color:--kr-theme-communication-text)',
  action:
    'size-[18px] cursor-pointer rounded-[3px] border border-(--kr-theme-communication-line) bg-transparent text-(color:--kr-theme-communication-text-muted) hover:border-(--kr-theme-communication-accent-strong) hover:text-(color:--kr-theme-communication-text)',
  actionIcon: 'size-[11px]',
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
  empty: 'm-0 px-[8px] py-[6px]',
  // 5px after the 3px bar: the text stays 8px from the edge
  group: 'pr-[8px] pl-[5px] py-[4px] gap-[2px] grid',
  line: 'gap-[4px] flex min-w-0 items-center',
  grow: 'min-w-0 flex-1',
  person: 'pt-[2px] gap-[1px] grid',
  field: 'gap-[4px] grid grid-cols-[42px_minmax(0,1fr)_auto_auto] items-center',
  status: 'm-0 px-[8px] py-[3px]',
  action: 'flex shrink-0 items-center justify-center',
} as const

/** Copy and Insert for one row. */
function RowActions({ label, onCopy, onInsert }: { label: string; onCopy: () => void; onInsert: () => void }) {
  return (
    <>
      {/* The mouse-down is kept from the panel, so the note keeps its caret */}
      <button aria-label={`Copy ${label}`} className={`${LAYOUT_STYLES.action} ${STYLES.action}`} data-kr-action="entry-context-copy" onClick={onCopy} onMouseDown={(event) => event.preventDefault()} title={`Copy ${label}`} type="button">
        <KRHomebaseIcon className={STYLES.actionIcon} name="copy" />
      </button>
      <button aria-label={`Insert ${label} into the note`} className={`${LAYOUT_STYLES.action} ${STYLES.action}`} data-kr-action="entry-context-insert" onClick={onInsert} onMouseDown={(event) => event.preventDefault()} title={`Insert ${label} into the note at the cursor (also copies it)`} type="button">
        <KRHomebaseIcon className={STYLES.actionIcon} name="insert" />
      </button>
    </>
  )
}

/** Entry Context: see the file comment. */
export default function CommunicationAttributionPanel({ billingNote = null, clientId = null, contacts, entryLabel = null, matterId = null, newContactRef, noteHtml = null, onNewEntry }: CommunicationAttributionPanelProps) {
  const prefixes = usePreferences().data.preferences.workstreamTagPrefixes ?? DEFAULT_WORKSTREAM_TAG_PREFIXES
  const groups: EntryContextGroup[] = useMemo(() => workstreamEntryContext({ contacts, clientId, matterId, html: noteHtml }), [clientId, contacts, matterId, noteHtml])
  const [status, setStatus] = useState('')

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

  const field = (person: string, row: EntryContextField) => (
    <div className={LAYOUT_STYLES.field} data-kr-element="entry-context-field" key={row.kind + row.label}>
      <span className={STYLES.fieldLabel}>{row.label}</span>
      <span className={STYLES.fieldValue} title={row.text}>{row.text}</span>
      <RowActions label={`${person} ${row.label.toLowerCase()}`} onCopy={() => copy(row.text, row.label.toLowerCase())} onInsert={() => insert(row.text, row.insert, row.label.toLowerCase())} />
    </div>
  )

  return (
    <aside className={`${LAYOUT_STYLES.panel} ${STYLES.panel}`} data-kr-id="communication-attribution-panel">
      {/* Header */}
      <div className={`${LAYOUT_STYLES.header} ${STYLES.header}`}>
        <div>
          <span className={STYLES.eyebrow}>Entry context</span>
          <h2 className={STYLES.heading}>{entryLabel ? `Entry ${entryLabel}` : groups.length ? 'Copy or insert into the note' : 'Nothing tagged yet'}</h2>
        </div>
        {entryLabel && onNewEntry ? (
          <button className={STYLES.newEntry} data-kr-action="entry-context-new" title="Show the entry you are writing" type="button" onClick={onNewEntry}>
            New entry
          </button>
        ) : null}
      </div>
      {/* New contact: the composer's editor draws its box here (web patch 635) */}
      <div data-kr-element="entry-context-new-contact" ref={newContactRef} />
      {/* Billing note: the AI suggestion from the note (web patch 609) */}
      {billingNote}
      {!groups.length ? (
        // Empty: no client chosen and nothing tagged
        <p className={`${LAYOUT_STYLES.empty} ${STYLES.empty}`} data-kr-element="entry-context-empty">
          {entryLabel ? 'This entry has no client and nothing tagged. ' : ''}Choose a client, or tag one in the note ({prefixes.client} client, {prefixes.matter} matter, {prefixes.person} person, {prefixes.entity} business{contactTagAvailable(prefixes) ? `, ${CONTACT_TAG_PREFIX} any contact, ${NEW_CONTACT_TAG_PREFIX} new contact` : ''}). Its contacts show here to copy or insert.
        </p>
      ) : null}
      {groups.map((group) => (
        // One client (or one tagged contact) and the people around it
        <section className={`${LAYOUT_STYLES.group} ${STYLES.group}`} data-kr-element="entry-context-group" key={group.key}>
          <div className={LAYOUT_STYLES.line}>
            {group.code && group.codeLabel ? <KRCodeLink {...group.code} title={`Open ${group.codeLabel} ${group.heading}`} tone="dark">{group.codeLabel}</KRCodeLink> : null}
            <span className={`${LAYOUT_STYLES.grow} ${STYLES.groupName}`} title={group.heading}>{group.heading}</span>
            {group.insert ? <RowActions label={group.codeLabel ?? group.heading} onCopy={() => copy(`${group.codeLabel ?? ''} ${group.heading}`.trim(), 'the client')} onInsert={() => insert(`${group.codeLabel ?? ''} ${group.heading}`.trim(), group.insert!, 'the client')} /> : null}
          </div>
          {group.matters.map((matter) => (
            <div className={LAYOUT_STYLES.line} data-kr-element="entry-context-matter" key={matter.key}>
              <KRCodeLink {...matter.code} title={`Open Matter ${matter.number} · ${matter.title}`} tone="dark">{matter.number}</KRCodeLink>
              <span className={`${LAYOUT_STYLES.grow} ${STYLES.matterTitle}`} title={matter.title}>{matter.title}</span>
              <RowActions label={`matter ${matter.number}`} onCopy={() => copy(`${matter.number} ${matter.title}`, `matter ${matter.number}`)} onInsert={() => insert(`${matter.number} ${matter.title}`, matter.insert, `matter ${matter.number}`)} />
            </div>
          ))}
          {group.people.map((person) => (
            <div className={`${LAYOUT_STYLES.person} ${STYLES.person}`} data-kr-element="entry-context-person" key={person.key}>
              <div className={LAYOUT_STYLES.line}>
                <span className={`${LAYOUT_STYLES.grow} ${STYLES.personName}`} title={person.name.text}>{person.name.text}</span>
                <span className={STYLES.personMeta}>{person.meta}</span>
                <RowActions label={person.name.text} onCopy={() => copy(person.name.text, 'the name')} onInsert={() => insert(person.name.text, person.name.insert, 'the name')} />
              </div>
              {person.fields.map((row) => field(person.name.text, row))}
            </div>
          ))}
        </section>
      ))}
      {status ? <p className={`${LAYOUT_STYLES.status} ${STYLES.status}`} role="status">{status}</p> : null}
    </aside>
  )
}
