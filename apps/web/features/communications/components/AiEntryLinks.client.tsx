'use client'
// file: apps/web/features/communications/components/AiEntryLinks.client.tsx
/**
 * The links an AI saved with a WorkStream entry (web patch 703, API patch 137; plan
 * `docs/25_AI_Entry_Chips_And_Links_Plan.md`, section 10; the requester, Dec 11, 2026: "Let's list this under the note,
 * but can I have a little wire connector things just like we do with the task", "I do like the link counter", "I do not
 * like it inside the sentences").
 *
 *  - `AiEntryLinkCount`: the count in the entry's header ("3 links"), which folds and opens the list in the feed.
 *  - `AiEntryLinkList` (the default): the list under the note, each link on a thin line joined by the wire the task
 *    lines use (`EntryTasks`): an icon for its kind, its label, its site, and a button that copies the address. Open in
 *    the entry's full view, folded in the feed until the count is pressed.
 *
 * The kind and the site come from the address the API checked (contracts `aiEntryLinks.ts`), never from the AI's words.
 * A link opens in a new window cut off from KR Homebase (`noopener noreferrer`). Nothing is drawn without links.
 */

import type { AiLinkKind, WorkstreamActivity, WorkstreamEntryLink } from '@krhomebase/contracts'
import KRCopyButton from '@/components/ui/KRCopyButton.client'
import KRHomebaseIcon, { type KRHomebaseIconName } from '@/components/ui/KRHomebaseIcon.client'

/** Color, type, border, and general-esthetic utilities. */
const STYLES = {
  list: 'text-[12px] leading-tight',
  row: 'hover:bg-(--kr-theme-communication-surface-raised)',
  // The wire, as on the task lines (`EntryTasks`): down the left, and across to the row. The last row's line stops at
  // its own middle.
  wire: 'relative self-stretch before:absolute before:top-0 before:bottom-0 before:left-[5px] before:border-l before:border-(--kr-theme-communication-text-muted) after:absolute after:top-1/2 after:left-[5px] after:w-[8px] after:border-t after:border-(--kr-theme-communication-text-muted)',
  wireLast: 'relative self-stretch before:absolute before:top-0 before:bottom-1/2 before:left-[5px] before:border-l before:border-(--kr-theme-communication-text-muted) after:absolute after:top-1/2 after:left-[5px] after:w-[8px] after:border-t after:border-(--kr-theme-communication-text-muted)',
  linkIcon: 'size-[12px] text-(color:--kr-theme-communication-text-muted)',
  link: 'truncate text-[12px] font-[700] text-(color:--kr-theme-communication-accent) no-underline hover:underline focus-visible:outline-2 focus-visible:outline-(--kr-theme-communication-accent)',
  host: 'truncate text-[11px] text-(color:--kr-theme-communication-text-subtle)',
  countButton: 'shrink-0 cursor-pointer whitespace-nowrap rounded-[3px] border border-(--kr-theme-communication-line) bg-(--kr-theme-communication-surface-raised) text-[10.5px] font-[700] leading-tight text-(color:--kr-theme-communication-text) hover:border-(--kr-theme-communication-accent) focus-visible:outline-2 focus-visible:outline-(--kr-theme-communication-accent)',
  countIcon: 'size-[11px]',
  chevron: 'size-[9px] transition-transform duration-100',
  chevronOpen: 'size-[9px] rotate-180 transition-transform duration-100',
  // b1: ' border-red-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b2: ' border-blue-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b3: ' border-green-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b4: ' border-purple-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
} as const

// const b1 = STYLES.b1
// const b2 = STYLES.b2
// const b3 = STYLES.b3
// const b4 = STYLES.b4

/** Padding, spacing, display, and layout utilities. */
const LAYOUT_STYLES = {
  list: 'm-0 p-0 grid list-none',
  // The same columns as a task line's first three (wire, icon, then the words).
  row: 'gap-x-[3px] grid min-h-[20px] grid-cols-[15px_15px_minmax(0,1fr)] items-center',
  words: 'gap-[6px] flex min-w-0 items-center',
  linkIcon: 'justify-self-center',
  countButton: 'px-[4px] py-[0px] gap-[3px] inline-flex items-center',
} as const

const KIND_ICON: Record<AiLinkKind, KRHomebaseIconName> = { drive: 'note', doc: 'note', gmail: 'mail', web: 'link' }

const linksOf = (activity: WorkstreamActivity | null | undefined): readonly WorkstreamEntryLink[] => activity?.aiLinks ?? []

/** The count in the entry's header; its own press, so the row under it neither folds nor opens. */
export function AiEntryLinkCount({ activity, open, onToggle }: { activity: WorkstreamActivity | null | undefined; open: boolean; onToggle: () => void }) {
  const count = linksOf(activity).length
  if (!count) return null
  return (
    <button
      aria-expanded={open}
      className={`${LAYOUT_STYLES.countButton} ${STYLES.countButton}`}
      data-kr-element="ai-entry-link-count"
      title={open ? 'Hide the links' : 'Show the links'}
      type="button"
      onClick={(event) => {
        event.stopPropagation()
        onToggle()
      }}
      onDoubleClick={(event) => event.stopPropagation()}
    >
      <KRHomebaseIcon className={STYLES.countIcon} name="external-link" />
      {count === 1 ? '1 link' : `${count} links`}
      <KRHomebaseIcon className={open ? STYLES.chevronOpen : STYLES.chevron} name="chevron" />
    </button>
  )
}

/** The wired list under the note (see the file comment). */
export default function AiEntryLinkList({ activity }: { activity: WorkstreamActivity | null | undefined }) {
  const links = linksOf(activity)
  if (!links.length) return null
  return (
    <ul aria-label="Links" className={`${LAYOUT_STYLES.list} ${STYLES.list}`} data-kr-element="ai-entry-link-list" onClick={(event) => event.stopPropagation()} onDoubleClick={(event) => event.stopPropagation()}>
      {links.map((link, index) => (
        <li key={link.address} className={`${LAYOUT_STYLES.row} ${STYLES.row}`} data-kr-element="ai-entry-link-row">
          <span aria-hidden="true" className={index === links.length - 1 ? STYLES.wireLast : STYLES.wire} />
          <KRHomebaseIcon className={`${LAYOUT_STYLES.linkIcon} ${STYLES.linkIcon}`} name={KIND_ICON[link.kind]} />
          <span className={LAYOUT_STYLES.words}>
            <a className={STYLES.link} href={link.address} rel="noopener noreferrer" target="_blank" title={link.address}>
              {link.label}
            </a>
            {link.label === link.host ? null : <span className={STYLES.host}>{link.host}</span>}
            <KRCopyButton label={`the address of ${link.label}`} title="Copy the address" value={link.address} />
          </span>
        </li>
      ))}
    </ul>
  )
}
