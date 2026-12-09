'use client'
// file: apps/web/features/communications/components/ProbableNamesSection.client.tsx
/**
 * **Probable names (n)** (web patch 687; voice notes stage V3b, `docs/20_Voice_Notes_Plan.md`, decision 4, answers A and
 * C; the requester, Dec 8, 2026: "Yes save as plain words. You can make this a yellow note in the Entry Context window").
 * The yellow names still in the note being written, at the top of Entry Context, with the yellow notice "Names left yellow
 * are saved as plain words."
 *
 * Each name opens to its best one to three records (`probableMatches`, in the browser only), each with what makes it that
 * record and **Use**; then **New contact** (the `++` box with the name filled in, for people who may add contacts) and
 * **Not a name** (plain words). The editor holding the name does each (`probableNames.client.ts`). A yellow name pressed in
 * the note opens its row here. The same section is drawn under the note when no Entry Context is in view (`placement`
 * `"note"`), for the one name pressed.
 */

import { useEffect, useMemo, useRef, useState } from 'react'
import { buildContactFuzzyIndexes } from '@/features/contacts/contactSearchIndex'
import { probableMatches } from '../probableMatches'
import { markProbableNamesShown, type ProbableNamesSource } from '../probableNames.client'
import { loadTagLeads, loadTagUsers } from '../useWorkstreamTagging.client'
import type { WorkstreamTagLead, WorkstreamTagUser } from '../workstreamTags'

export interface ProbableNamesSectionProps {
  /** Null: no note holds yellow names; Entry Context then draws only the mark that says it is in view. */
  source: ProbableNamesSource | null
  tone: 'dark' | 'page'
  /** `"context"`: Entry Context, every name. `"note"`: under the note, only the name `onlyId`, with Close. */
  placement?: 'context' | 'note'
  onlyId?: string | null
  onClose?: () => void
}

/** Color, type, border, and general-esthetic utilities, on the dark Communication Colors and on a page. */
const STYLES = {
  dark: {
    box: 'border-b border-l-[3px] border-b-(--kr-theme-communication-line) border-l-(--kr-theme-workstream-tag-probable-line) bg-[color-mix(in_srgb,var(--kr-theme-workstream-tag-probable-fill)_55%,transparent)]',
    heading: 'text-[12px] font-bold text-(color:--kr-theme-workstream-tag-probable-text)',
    notice: 'text-[11px] leading-[1.3] text-(color:--kr-theme-workstream-tag-probable-text)',
    name: 'cursor-pointer border-0 bg-transparent text-left text-[12px] font-semibold text-(color:--kr-theme-workstream-tag-probable-text) hover:underline',
    kind: 'text-[10px] text-(color:--kr-theme-communication-text-muted)',
    record: 'text-[11.5px] font-semibold text-(color:--kr-theme-communication-accent)',
    context: 'text-[10.5px] leading-[1.25] text-(color:--kr-theme-communication-text-muted)',
    empty: 'text-[11px] text-(color:--kr-theme-communication-text-muted)',
    action: 'h-[18px] shrink-0 cursor-pointer rounded-[3px] border border-(--kr-theme-communication-line) bg-transparent px-[5px] text-[10.5px] font-bold text-(color:--kr-theme-communication-text) hover:border-(--kr-theme-communication-accent-strong) disabled:cursor-not-allowed disabled:opacity-50',
  },
  page: {
    box: 'rounded-[3px] border border-l-[3px] border-(--kr-theme-line) border-l-(--kr-theme-workstream-tag-probable-line) bg-[color-mix(in_srgb,var(--kr-theme-workstream-tag-probable-line)_12%,var(--kr-theme-card-surface))]',
    heading: 'text-[12px] font-bold text-(color:--kr-theme-text)',
    notice: 'text-[11px] leading-[1.3] text-(color:--kr-theme-text-muted)',
    name: 'cursor-pointer border-0 bg-transparent text-left text-[12px] font-semibold text-[color-mix(in_srgb,var(--kr-theme-workstream-tag-probable-line)_35%,var(--kr-theme-text))] hover:underline',
    kind: 'text-[10px] text-(color:--kr-theme-text-muted)',
    record: 'text-[11.5px] font-semibold text-(color:--kr-theme-accent)',
    context: 'text-[10.5px] leading-[1.25] text-(color:--kr-theme-text-muted)',
    empty: 'text-[11px] text-(color:--kr-theme-text-muted)',
    action: 'h-[18px] shrink-0 cursor-pointer rounded-[3px] border border-(--kr-theme-line) bg-transparent px-[5px] text-[10.5px] font-bold text-(color:--kr-theme-text) hover:border-(--kr-theme-accent) disabled:cursor-not-allowed disabled:opacity-50',
  },
} as const

/** Padding, spacing, display, and layout utilities. */
const LAYOUT_STYLES = {
  // 5px after the 3px bar: the text stays 8px from the edge, as Entry Context's other sections.
  box: 'pr-[8px] pl-[5px] py-[4px] gap-[3px] grid',
  boxNote: 'mt-[3px]',
  head: 'gap-[6px] flex items-center justify-between',
  text: 'm-0',
  list: 'm-0 p-0 gap-[2px] grid list-none',
  nameLine: 'gap-[4px] flex min-w-0 items-baseline',
  name: 'p-0 min-w-0 truncate',
  matches: 'ml-[8px] gap-[2px] grid',
  match: 'gap-[4px] flex min-w-0 items-start',
  matchText: 'min-w-0 flex-1 grid',
  actions: 'ml-[8px] gap-[4px] flex flex-wrap items-center',
} as const

/** The kind the AI said, in words. */
const KIND_WORDS: Record<string, string> = { client: 'client?', matter: 'matter?', person: 'person?', lead: 'lead?', business: 'business?' }

const NO_LEADS: readonly WorkstreamTagLead[] = []
const NO_USERS: readonly WorkstreamTagUser[] = []

/** See the file comment. */
export default function ProbableNamesSection({ onClose, onlyId = null, placement = 'context', source, tone }: ProbableNamesSectionProps) {
  const look = STYLES[tone]
  const names = !source ? [] : placement === 'note' ? source.names.filter((name) => name.id === onlyId) : source.names
  const [open, setOpen] = useState<string | null>(placement === 'note' ? onlyId : null)
  const [lists, setLists] = useState<{ leads: readonly WorkstreamTagLead[]; users: readonly WorkstreamTagUser[] }>({ leads: NO_LEADS, users: NO_USERS })
  const marker = useRef<HTMLDivElement>(null)

  // Entry Context says it is in view, so a yellow name pressed in the note opens its row here.
  useEffect(() => {
    const element = marker.current
    if (placement !== 'context' || !element) return undefined
    markProbableNamesShown(element, true)
    return () => markProbableNamesShown(element, false)
  }, [placement])

  // The tag list's leads and staff, read once per page.
  useEffect(() => {
    let live = true
    void Promise.all([loadTagLeads(), loadTagUsers()]).then(([leads, users]) => { if (live) setLists({ leads, users }) })
    return () => { live = false }
  }, [])

  // A yellow name pressed in the note opens its row.
  const asked = source?.asked ?? null
  useEffect(() => {
    if (asked) setOpen(asked.id)
  }, [asked])

  // The fuzzy indexes are built once per contact list, and only once a row is open.
  const anyOpen = open !== null
  const contacts = source?.contacts
  const indexes = useMemo(() => (anyOpen && contacts?.length ? buildContactFuzzyIndexes(contacts) : undefined), [anyOpen, contacts])
  const openName = names.find((name) => name.id === open) ?? null
  const matches = useMemo(
    () => (openName && source ? probableMatches(openName, { contacts: source.contacts, indexes, leads: lists.leads, users: lists.users, matters: source.matters, clientId: source.clientId }, 3) : []),
    [indexes, lists, openName, source],
  )

  // One element stays as the marker whether or not names are listed, so the "shown" mark never points at a removed element.
  const shown = Boolean(source) && !(placement === 'context' && !names.length)

  return (
    <div data-kr-element={placement === 'context' ? 'entry-context-probable-marker' : 'rich-note-probable-name'} ref={placement === 'context' ? marker : undefined}>
      {shown && source ? (
        <section className={`${LAYOUT_STYLES.box} ${placement === 'note' ? LAYOUT_STYLES.boxNote : ''} ${look.box}`} data-kr-element="entry-context-probable-names">
          {/* Head: how many, and Close under the note */}
          <div className={LAYOUT_STYLES.head}>
            <span className={look.heading}>{placement === 'note' ? 'Probable name' : `Probable names (${names.length})`}</span>
            {onClose ? (
              <button className={look.action} data-kr-element="probable-name-close" onClick={onClose} type="button">
                Close
              </button>
            ) : null}
          </div>
          <p className={`${LAYOUT_STYLES.text} ${look.notice}`}>Names left yellow are saved as plain words.</p>
          {/* One line per yellow name; the open one shows its records and choices */}
          <ul className={LAYOUT_STYLES.list}>
            {names.map((name) => (
              <li data-kr-element="probable-name-row" key={name.id}>
                <div className={LAYOUT_STYLES.nameLine}>
                  <button aria-expanded={open === name.id} className={`${LAYOUT_STYLES.name} ${look.name}`} onClick={() => setOpen((current) => (current === name.id ? null : name.id))} title={name.hint || 'Show what it may be'} type="button">
                    {name.text}
                  </button>
                  <span className={look.kind}>{KIND_WORDS[name.kind] ?? ''}</span>
                </div>
                {open === name.id ? (
                  <>
                    <div className={LAYOUT_STYLES.matches}>
                      {matches.length ? (
                        matches.map((match) => (
                          <div className={LAYOUT_STYLES.match} data-kr-element="probable-name-match" key={match.candidate.key}>
                            <span className={LAYOUT_STYLES.matchText}>
                              <span className={look.record}>{match.candidate.label}</span>
                              <span className={look.context}>{[match.context, match.decision === 'AUTO' ? null : 'possible'].filter(Boolean).join(' · ')}</span>
                            </span>
                            <button className={look.action} data-kr-element="probable-name-use" onClick={() => source.choose(name.id, match.candidate)} title={`Tag ${name.text} as ${match.candidate.label}`} type="button">
                              Use
                            </button>
                          </div>
                        ))
                      ) : (
                        <span className={look.empty}>No record found{lists.leads === NO_LEADS ? ' yet' : ''}.</span>
                      )}
                    </div>
                    <div className={LAYOUT_STYLES.actions}>
                      {source.canCreate ? (
                        <button className={look.action} data-kr-element="probable-name-new-contact" onClick={() => source.newContact(name.id)} title={`Open New contact with ${name.text}`} type="button">
                          New contact
                        </button>
                      ) : null}
                      <button className={look.action} data-kr-element="probable-name-plain" onClick={() => source.plain(name.id)} title="Leave it as plain words" type="button">
                        Not a name
                      </button>
                    </div>
                  </>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  )
}
