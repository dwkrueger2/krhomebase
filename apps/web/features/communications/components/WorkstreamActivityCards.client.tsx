'use client'
// file: apps/web/features/communications/components/WorkstreamActivityCards.client.tsx
/**
 * One row of the client WorkStream ledger (plan 10, stage 4), in its dense single line or its expanded form.
 * Ported from the old `hb-components/KR-WorkStream/WorkstreamActivityCards.client.tsx`; the columns, the row button
 * that selects, and the +/− button that expands only this row are unchanged.
 *
 * Changes:
 *  - Colors read the theme tokens with no fallback values; the old `--kr-theme-link` and `--kr-theme-communication-text-strong`
 *    do not exist here, so the title uses the accent and the text the ordinary text token.
 *  - Density Contract: 12px titles and 10.5px small print (the old 9px was below the contract's smallest text), a
 *    20px row, 20px expand button with the Chevron icon (no text glyph; AGENTS: icons live in `KRHomebaseIcons`).
 *  - The type column is wider (84px) so "Work in progress" fits; long values end in an ellipsis.
 *  - Nov 18, 2026 (FB-0016, web patch 570): a double-click opens the entry's full view, as "Open full view" does
 *    (`onOpen`); an entry with several types lists them all ("Note · Task"), in full on hover.
 *  - Nov 18, 2026 (web patch 571): the type column (120px) names the first type by priority in full and the others as
 *    colored letter chips (`WorkstreamKindCell`, "Phone Call · ENT"), every type in full on hover.
 *  - Nov 30, 2026 (web patch 596, the requester): an expanded row given `expandedContent` draws it under its line, the
 *    whole width of the row: the entry's full view in place, with the pencil that goes straight to the editor
 *    (`WorkstreamEntryDialog` with `inline`). The line then shows the title only; the full view carries the note.
 *  - Nov 30, 2026 (web patch 598, the requester: "we need signifiers to have it indicate if there's a comment when the
 *    row is collapsed"): an entry with comments shows a speech bubble and their count after its title
 *    (`WorkstreamCommentBadge`), folded or expanded; expanding the row shows them.
 *  - Dec 2, 2026 (web patch 630, the requester): the entry's tasks hang under its line (`EntryTasks`); the full view in
 *    place shows them itself.
 *  - Dec 13, 2026 (web patch 706, the requester: the client's tab works as the Workstream section does): the person's name
 *    opens their card (`onOpenPerson`), an AI entry shows its link count after its title, which folds its links open
 *    under the row (`AiEntryLinks`), and the selected entry's + Task opens the new task's line here (`addingTask`). The
 *    line is no longer one big button, because those are buttons of their own: a press anywhere on it still selects the
 *    entry, and its title is the button the keyboard reaches. The row carries its WSID, so a chip in it can be followed.
 *  - LeadStream (docs/28, web patch 723, the requester, Dec 24, 2026): a lead's entry in a client's list has the LeadStream colors and says "LeadStream L012", a
 *    link to the lead; the entry that says the lead became a client has the same link.
 */

import { useState, type ReactNode } from 'react'
import KRCodeLink from '@/components/ui/KRCodeLink.client'
import { KRHomebaseIcons } from '@/components/ui/KRHomebaseIcon.client'
import EntryTasks from '@/features/tasks/components/EntryTasks.client'
import { convertedLeadCode, isLeadStreamEntry, type LedgerActivityRow, type LedgerRowPresentation } from '../workstreamLedgerRows'
import AiEntryLinkList, { AiEntryLinkCount } from './AiEntryLinks.client'
import WorkstreamCommentBadge from './WorkstreamCommentBadge.client'
import { WorkstreamKindCell } from './WorkstreamTypeTags.client'
import WorkstreamWipButton from './WorkstreamWipButton.client'
import WorkstreamAiBadge from './WorkstreamAiBadge.client'
// Read, not only imported: a CSS module imported for its side effect is left out of the production build (web patch 554).
import communicationColors from './Communications.module.css'

export interface WorkstreamActivityCardsProps {
  row: LedgerActivityRow
  /** Effective presentation after the ledger-wide and per-row choices. */
  presentation: LedgerRowPresentation
  /** Whether this row supplies the detail card. */
  selected?: boolean
  /** Selects the row without changing its presentation. */
  onSelect: (row: LedgerActivityRow) => void
  /** Switches only this row between the two presentations. */
  onTogglePresentation: (row: LedgerActivityRow) => void
  /** A double-click: opens the entry's full view (FB-0016). */
  onOpen?: (row: LedgerActivityRow) => void
  /** Drawn under the line while expanded: the entry's full view in place (web patch 596). */
  expandedContent?: ReactNode
  /** The person's name was pressed (web patch 706); the entry is not selected by it. */
  onOpenPerson?: (userId: string, name: string) => void
  /** The new task's line shows under this row (the selected entry's + Task), and is told when it closes. */
  addingTask?: boolean
  onAddingTaskEnd?: () => void
}

/** Color, type, border, and general-esthetic utilities for a row. */
const STYLES = {
  // The yellow bar on the left: the selected row's, and a muted one under the pointer (web patch 631).
  shell: 'border-b border-l-[3px] border-b-(--kr-theme-communication-line) border-l-transparent bg-(--kr-theme-communication-surface) hover:border-l-(--CommunicationHoverBar)',
  shellSelected: 'border-b border-l-[3px] border-b-(--kr-theme-communication-line) border-l-(--CommunicationSelectedBar) bg-(--kr-theme-communication-reaction-surface)',
  main: 'cursor-pointer text-(color:--kr-theme-communication-text)',
  kind: 'text-[10px] font-[800] uppercase tracking-[0.03em] text-(color:--kr-theme-teal)',
  matter: 'text-[10.5px] font-[700] tabular-nums text-(color:--kr-theme-communication-accent)',
  // The row's button: it looks like the title it is.
  title: 'p-0 cursor-pointer border-0 bg-transparent text-left text-[12px] font-[800] text-(color:--kr-theme-communication-accent) outline-none focus-visible:ring-2 focus-visible:ring-(--kr-theme-accent)',
  summary: 'text-[11px] leading-[1.3] text-(color:--kr-theme-communication-text-muted)',
  meta: 'text-[10.5px] text-(color:--kr-theme-communication-text-muted)',
  person: 'p-0 cursor-pointer border-0 bg-transparent text-left text-[10.5px] text-(color:--kr-theme-communication-text-muted) hover:text-(color:--kr-theme-communication-text) hover:underline focus-visible:outline-2 focus-visible:outline-(--kr-theme-communication-accent-strong)',
  leadStream: 'text-[10px] font-[800] text-(color:--kr-theme-workstream-tag-lead-text)',
  toggle: 'border-0 border-l border-(--kr-theme-communication-line) bg-transparent text-(color:--kr-theme-communication-text) cursor-pointer hover:bg-(--kr-theme-communication-reaction-surface)',
} as const

/** Padding, spacing, display, and layout utilities for a row. */
const LAYOUT_STYLES = {
  // Web patch 697: a column for the WIP button (empty, no width, when the note has no billing entry).
  shell: 'grid grid-cols-[minmax(0,1fr)_auto_20px] items-stretch',
  wip: 'pr-[3px] flex items-center',
  // 3px less on the left: the bar takes them.
  main: 'block min-w-0 w-full pr-[6px] pl-[3px] py-[1px]',
  // Columns in visual order: type, matter, title (and summary when expanded), date, person. The type column is 120px:
  // the widest it can be is "PHONE CALL" and six letter chips (web patch 571). The date and the person give way where the
  // column is narrow (beside Entry Context at 1024px, web patch 706), so nothing runs under the chevron.
  line: 'gap-x-[5px] grid min-h-[18px] min-w-0 w-full grid-cols-[120px_46px_minmax(100px,1fr)_minmax(0,96px)_minmax(0,96px)] items-center max-[767px]:grid-cols-[104px_42px_minmax(0,1fr)]',
  lineExpanded: 'items-start py-[2px]',
  content: 'min-w-0 text-left',
  truncate: 'min-w-0 truncate text-left',
  hideOnMobile: 'max-[767px]:hidden',
  summary: 'mt-[2px] block whitespace-pre-line',
  leadStream: 'shrink-0 whitespace-nowrap',
  toggle: 'grid place-items-center p-0',
  chevron: 'size-[12px]',
  // Web patch 596: the full view in place, under the line, across both columns.
  expandedContent: 'col-span-3 min-w-0',
  tasks: 'col-span-3 min-w-0 pl-[14px]',
  // Web patch 598: the title and its comment badge share the title column; the title gives way first.
  titleCell: 'gap-[4px] flex min-w-0 items-center',
  titleText: 'min-w-0 truncate',
} as const

/** Renders one ledger row, single line or expanded. */
export default function WorkstreamActivityCards({ addingTask = false, expandedContent, onAddingTaskEnd, onOpen, onOpenPerson, onSelect, onTogglePresentation, presentation, row, selected = false }: WorkstreamActivityCardsProps) {
  const expanded = presentation === 'Expanded'
  // With the full view drawn in place, the line keeps to the title (the note is in the view under it).
  const inPlace = expanded && Boolean(expandedContent)
  const commentCount = row.activity.commentCount ?? 0
  // An AI entry's links, folded until the count is pressed (web patch 703 in the feed, 706 here).
  const [linksOpen, setLinksOpen] = useState(false)
  const leadEntry = isLeadStreamEntry(row.activity)
  const leadCode = leadEntry ? (row.activity.lcid ?? row.activity.leadId) : convertedLeadCode(row.activity)
  // What follows the title in both forms: the lead whose LeadStream it belongs or points to, the AI badge, its link count and the comment count.
  const badges = (
    <>
      {leadCode ? (
        <span className={`${LAYOUT_STYLES.leadStream} ${STYLES.leadStream}`} data-kr-element="workstream-activity-card-leadstream">
          <KRCodeLink code={leadCode} kind="lead" title={leadEntry ? `Written while this client was lead ${leadCode}. Open the lead` : `Open lead ${leadCode} and its LeadStream`} tone="dark">
            {`LeadStream ${leadCode}`}
          </KRCodeLink>
        </span>
      ) : null}
      <WorkstreamAiBadge activity={row.activity} />
      {inPlace ? null : <AiEntryLinkCount activity={row.activity} open={linksOpen} onToggle={() => setLinksOpen((open) => !open)} />}
      <WorkstreamCommentBadge count={commentCount} />
    </>
  )
  const titleButton = (look: string): ReactNode => (
    // Its press is the line's: it bubbles to the line under it.
    <button aria-label={`${row.title}. ${row.summary}`} aria-pressed={selected} className={`${look} ${STYLES.title}`} data-kr-element="workstream-activity-card-title" type="button">
      {row.title}
    </button>
  )
  const { actorLabel, actorUserId } = row
  return (
    <article
      className={`${LAYOUT_STYLES.shell} ${selected ? STYLES.shellSelected : STYLES.shell} ${leadEntry ? communicationColors.leadStreamColors : ''}`}
      data-kr-element="workstream-activity-card"
      data-kr-presentation={presentation}
      data-kr-record-id={row.id}
      data-kr-wsid={row.id}
      role="listitem"
    >
      {/* The line: a press selects the entry, a double-click opens it; the title is its button for the keyboard */}
      <div className={`${LAYOUT_STYLES.main} ${STYLES.main}`} title={expanded ? undefined : row.summary} onClick={() => onSelect(row)} onDoubleClick={() => onOpen?.(row)}>
        <div className={`${LAYOUT_STYLES.line} ${expanded ? LAYOUT_STYLES.lineExpanded : ''}`}>
          <WorkstreamKindCell className={STYLES.kind} types={row.subgroups} />
          <span className={`${LAYOUT_STYLES.truncate} ${STYLES.matter}`}>{row.matterNumber}</span>
          {expanded && !inPlace ? (
            <span className={LAYOUT_STYLES.content}>
              <span className={LAYOUT_STYLES.titleCell}>
                {titleButton('block')}
                {badges}
              </span>
              <span className={`${LAYOUT_STYLES.summary} ${STYLES.summary}`}>{row.summary}</span>
            </span>
          ) : (
            <span className={LAYOUT_STYLES.titleCell}>
              {titleButton(LAYOUT_STYLES.titleText)}
              {badges}
            </span>
          )}
          <span className={`${LAYOUT_STYLES.truncate} ${LAYOUT_STYLES.hideOnMobile} ${STYLES.meta}`}>{row.occurredLabel}</span>
          {/* The person: a press opens their card, and is not a press on the entry */}
          {onOpenPerson && actorUserId ? (
            <button
              className={`${LAYOUT_STYLES.truncate} ${LAYOUT_STYLES.hideOnMobile} ${STYLES.person}`}
              data-kr-action="open-person"
              data-kr-element="workstream-activity-card-person"
              title={`Who is ${actorLabel}`}
              type="button"
              onClick={(event) => {
                event.stopPropagation()
                onOpenPerson(actorUserId, actorLabel.split(' - ').pop() ?? actorLabel)
              }}
              onDoubleClick={(event) => event.stopPropagation()}
            >
              {actorLabel}
            </button>
          ) : (
            <span className={`${LAYOUT_STYLES.truncate} ${LAYOUT_STYLES.hideOnMobile} ${STYLES.meta}`}>{actorLabel}</span>
          )}
        </div>
      </div>
      {/* WIP (web patch 697): the billing entries made from this note */}
      <span className={LAYOUT_STYLES.wip}>
        <WorkstreamWipButton activity={row.activity} />
      </span>
      {/* Expands or folds only this row. */}
      <button
        aria-label={expanded ? `Collapse ${row.title}` : `Expand ${row.title}`}
        className={`${LAYOUT_STYLES.toggle} ${STYLES.toggle}`}
        data-kr-element="workstream-activity-card-toggle"
        title={expanded ? 'Collapse activity card' : 'Expand activity card'}
        type="button"
        onClick={(event) => {
          event.stopPropagation()
          onTogglePresentation(row)
        }}
      >
        <KRHomebaseIcons.Chevron className={`${LAYOUT_STYLES.chevron} ${expanded ? 'rotate-180' : ''}`} />
      </button>
      {/* The entry's tasks, on their line (web patch 630) */}
      {inPlace ? null : (
        <div className={LAYOUT_STYLES.tasks}>
          {/* An AI entry's links, wired under the line, before its tasks, as in the feed (web patch 706) */}
          {linksOpen ? <AiEntryLinkList activity={row.activity} /> : null}
          <EntryTasks adding={addingTask} canWrite tasks={row.activity.tasks} wsid={row.id} onAddingEnd={onAddingTaskEnd} />
        </div>
      )}
      {/* The entry's full view in place (web patch 596): read, or edit through its pencil. */}
      {inPlace ? (
        <div className={LAYOUT_STYLES.expandedContent} data-kr-element="workstream-activity-card-expanded">
          {expandedContent}
        </div>
      ) : null}
    </article>
  )
}
