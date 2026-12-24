'use client'
// file: apps/web/features/communications/components/WorkstreamSummaryCard.client.tsx
/**
 * The detail card beside the client WorkStream ledger (plan 10, stage 4), and its full view: the selected entry's
 * title, context, note, next steps and document link, with Open full view and Edit note; the full view (dark
 * Communication Colors) adds Reassign and, for a super admin, Delete entry. Ported from the default export of the old
 * `hb-components/KR-WorkStream/WorkstreamSummaryCard.client.tsx`.
 *
 * Unchanged: the card follows the ledger's selection; Escape or a press on the backdrop closes the full view; Edit
 * note opens the full view in edit mode with the type buttons; Delete asks first in `U6ConfirmationDialog`.
 *
 * Changes:
 *  - "Move client" is now Reassign (`WorkstreamReassignDialog`, decision D16): a client and one of its matters,
 *    `.0` first. The old move took a client only and dropped the matter.
 *  - The History section and its Add comment are not ported: comments were kept in the screen only and lost on
 *    reload (`workstream_activity_comment` has no route; reference section 3.2).
 *  - "Copy note link" copied an address no screen opened (`?activity=`); the card copies the WSID instead.
 *  - The status pill showed a fixed "Open"; it now shows the matter (`306.1 · Estate plan`).
 *  - The "updated" line says who recorded the entry and when, and when it last changed.
 *  - Saves go through the parent (`onUpdate`, `onDelete`), which calls the API and replaces the row.
 *  - Density Contract: 8px card padding, 12px note text, 24px buttons, 4px corners; the full view is drawn into
 *    `document.body` with `data-kr-theme-scope` (AGENTS: portals).
 *  - Nov 18, 2026 (FB-0016, FB-0017, web patch 570): the full view opens on a row's double-click (`openRequest`); its
 *    type buttons have their colors (it is drawn outside the WorkStream panel, so it carries the panel's color class
 *    from `Communications.module.css`); Edit note keeps every type chosen and, while Task is one, the task's people
 *    (several), as the composer does. A task named on the entry shows as "Task #<id>".
 *  - Nov 18, 2026 (web patch 571): the full view is `WorkstreamEntryDialog` (also used to add an entry and to open a
 *    followed WSID); the context line is `WorkstreamContextLine` (the client and the task are links, the types colored).
 *  - Nov 30, 2026 (web patch 596, the requester: no pop-up for the edit): Open full view and Edit note open the entry
 *    in its own row of the list (`onShowInPlace`; the row expands and draws the full view in place, Edit note going
 *    straight to the editor). The card no longer opens the pop-up; the tab owns the in-place view, its Reassign and
 *    its Delete entry.
 *  - Nov 30, 2026 (web patch 598, the requester: replies are comments, and "Next things to do" becomes Comments): the
 *    card says how many comments the entry has, with Read comments, which opens the entry in its row where they are
 *    listed and added. Next steps saved before stay shown ("Next steps") when an entry has some.
 *  - Dec 2, 2026 (web patch 615, the requester): **Billing note** beside Edit note, while `billingNoteClientId` is given,
 *    opens the AI billing note for this entry in a pop-out (`BillingNotePopOut`), as the entry's own row does.
 *  - Dec 13, 2026 (web patch 706, the requester: the client's tab follows the Workstream section): the card sits over
 *    Entry Context in the right column (`WorkstreamColumns`). Its buttons are the feed's own tools
 *    (`WorkstreamEntryTools`: Reply, Open, Edit, + Task, Reassign) in place of Add a comment, Open full view and Edit
 *    note; Billing note is gone from it, because Entry Context under it has that. An AI entry's links are listed under
 *    its note. The comments line shows only when there are comments.
 */

import KRCopyButton from '@/components/ui/KRCopyButton.client'
import AiEntryLinkList from './AiEntryLinks.client'
import { commentCountLabel } from './WorkstreamComments.client'
import { isLeadStreamEntry, type LedgerActivityRow } from '../workstreamLedgerRows'
// Read, not only imported: a CSS module imported for its side effect is left out of the production build (web patch 554).
import communicationColors from './Communications.module.css'
import { NoteFold } from './NoteFold.client'
import WorkstreamContextLine from './WorkstreamContextLine.client'
import { matterLabel, NoteBody, updatedLine } from './WorkstreamEntryDialog.client'
import WorkstreamEntryTools from './WorkstreamEntryTools.client'

export type { WorkstreamSummaryUpdate } from './WorkstreamEntryDialog.client'

export interface WorkstreamSummaryCardProps {
  row: LedgerActivityRow
  /**
   * Opens the entry in its row of the list: the full view, (`edit`) straight to the editor (web patch 596), or (`reply`)
   * the full view with the cursor in the comment box.
   */
  onShowInPlace: (edit: boolean, reply?: boolean) => void
  /** Opens the new task's line under the entry's row (web patch 706). */
  onAddTask?: () => void
  /** Moves the entry to another client or matter (web patch 706). */
  onReassign?: () => void
}

/** Color, type, border, and general-esthetic utilities. */
const STYLES = {
  card: 'rounded-[4px] border border-(--kr-theme-communication-line) bg-(--kr-theme-communication-surface-elevated) text-(color:--kr-theme-communication-text)',
  eyebrow: 'm-0 text-[10px] font-[900] uppercase tracking-[0.07em] text-(color:--kr-theme-communication-text-muted)',
  date: 'text-[10.5px] font-[700] text-(color:--kr-theme-communication-text-muted)',
  title: 'm-0 text-[14px] font-[800] leading-[1.2] text-(color:--kr-theme-communication-text)',
  context: 'm-0 text-[11px] text-(color:--kr-theme-communication-text-muted)',
  pill: 'rounded-[3px] border border-(--kr-theme-communication-line) bg-(--kr-theme-communication-reaction-surface) text-[10.5px] font-[800] text-(color:--kr-theme-communication-text)',
  noteLines: 'text-[12px] leading-[1.35]',
  note: 'm-0 border-l-[3px] border-l-(--kr-theme-teal) text-[12px] leading-[1.35] whitespace-pre-line [overflow-wrap:anywhere] [&_a]:text-(color:--kr-theme-communication-accent) [&_a]:underline',
  label: 'm-0 text-[10px] font-[900] uppercase tracking-[0.07em] text-(color:--kr-theme-communication-text-muted)',
  list: 'text-[11.5px] leading-[1.3]',
  link: 'text-[11px] font-[700] text-(color:--kr-theme-communication-accent) underline-offset-2 hover:underline',
  updated: 'text-[10.5px] text-(color:--kr-theme-communication-text-muted)',
  muted: 'm-0 text-[11px] text-(color:--kr-theme-communication-text-muted)',
  action:
    'min-h-[24px] px-[8px] py-[2px] cursor-pointer rounded-[3px] border border-(--kr-theme-communication-line) bg-(--kr-theme-communication-surface) text-[11px] font-[800] text-(color:--kr-theme-communication-text) hover:border-(--kr-theme-communication-accent-strong)',
} as const

/** Padding, spacing, display, and layout utilities. */
const LAYOUT_STYLES = {
  card: 'p-[8px] gap-[4px] grid',
  header: 'gap-[6px] flex items-center justify-between',
  headerTools: 'gap-[6px] flex items-center',
  pill: 'px-[6px] py-[1px] inline-block justify-self-start',
  note: 'pl-[8px]',
  list: 'm-0 pl-[16px]',
  links: 'gap-x-[10px] gap-y-[4px] flex flex-wrap',
  comments: 'gap-[6px] flex flex-wrap items-center',
} as const

/** Renders the selected entry's card. */
export default function WorkstreamSummaryCard({ onAddTask, onReassign, onShowInPlace, row }: WorkstreamSummaryCardProps) {
  const { activity } = row

  const nextSteps = activity.nextSteps.length ? (
    <ul className={`${LAYOUT_STYLES.list} ${STYLES.list}`}>
      {activity.nextSteps.map((step, index) => (
        <li key={`${index}-${step}`}>{step}</li>
      ))}
    </ul>
  ) : null

  return (
      <article className={`${LAYOUT_STYLES.card} ${STYLES.card} ${isLeadStreamEntry(activity) ? communicationColors.leadStreamColors : ''}`} data-kr-element="workstream-summary-card" data-kr-id={`kr-workstream-summary-card-${row.id}`} data-kr-record-id={row.id} data-kr-wsid={row.id}>
        {/* The entry's identity: its type, id and date. */}
        <div className={LAYOUT_STYLES.header}>
          <p className={STYLES.eyebrow}>{isLeadStreamEntry(activity) ? 'LeadStream note' : 'WorkStream note'}</p>
          <div className={LAYOUT_STYLES.headerTools}>
            <KRCopyButton label={`Copy WSID ${row.id}`} title="Copy this entry's WSID" value={row.id} />
            <time className={STYLES.date} dateTime={activity.activityAt}>
              {row.occurredLabel}
            </time>
          </div>
        </div>
        <h2 className={STYLES.title}>{activity.title}</h2>
        <WorkstreamContextLine className={STYLES.context} row={row} />
        <span className={`${LAYOUT_STYLES.pill} ${STYLES.pill}`}>{matterLabel(activity, row.matterNumber)}</span>

        {/* The narrative and what comes next. */}
        {/* Web patch 694: a long note folds to five lines, with "...." and a chevron to open it. */}
        <NoteFold className={STYLES.noteLines} fadeColor="var(--kr-theme-communication-surface-elevated)">
          <NoteBody activity={activity} className={`${LAYOUT_STYLES.note} ${STYLES.note}`} />
        </NoteFold>
        {nextSteps ? <p className={STYLES.label}>Next steps</p> : null}
        {nextSteps}
        {/* An AI entry's links (web patch 706) */}
        <AiEntryLinkList activity={activity} />
        {/* The replies (web patch 598): read and added in the entry's row. */}
        {activity.commentCount ? (
          <div className={LAYOUT_STYLES.comments} data-kr-element="workstream-summary-comments">
            <p className={STYLES.muted}>{commentCountLabel(activity.commentCount)}</p>
            <button className={STYLES.action} data-kr-element="workstream-read-comments" title="Show the entry in its row, with its comments" type="button" onClick={() => onShowInPlace(false)}>
              Read comments
            </button>
          </div>
        ) : null}
        {activity.documentUrl ? (
          <div aria-label="WorkStream files and folders" className={LAYOUT_STYLES.links}>
            <a className={STYLES.link} href={activity.documentUrl} rel="noopener noreferrer" target="_blank">
              {activity.documentLabel || activity.documentUrl}
            </a>
          </div>
        ) : null}
        <span className={STYLES.updated}>{updatedLine(activity)}</span>
        {/* The feed's own tools (web patch 706); the entry opens in its row of the list (web patch 596), not a pop-up */}
        <WorkstreamEntryTools
          onReply={() => onShowInPlace(false, true)}
          onOpen={() => onShowInPlace(false)}
          onEdit={() => onShowInPlace(true)}
          onAddTask={activity.tasks ? onAddTask : undefined}
          onReassign={onReassign}
        />
      </article>
  )
}
