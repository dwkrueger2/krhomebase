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
 */

import { useState } from 'react'
import KRCopyButton from '@/components/ui/KRCopyButton.client'
import { billingNoteOffer } from '@/features/billing-note/billingNoteText'
import BillingNotePopOut from '@/features/billing-note/components/BillingNotePopOut.client'
import { refreshWorkstreamEntry } from '../workstreamEntryNews.client'
import { commentCountLabel } from './WorkstreamComments.client'
import { activityTypesOf, type LedgerActivityRow } from '../workstreamLedgerRows'
import { NoteFold } from './NoteFold.client'
import WorkstreamContextLine from './WorkstreamContextLine.client'
import { matterLabel, NoteBody, updatedLine } from './WorkstreamEntryDialog.client'

export type { WorkstreamSummaryUpdate } from './WorkstreamEntryDialog.client'

export interface WorkstreamSummaryCardProps {
  row: LedgerActivityRow
  /** Opens the entry in its row of the list: the full view, or (`edit`) straight to the editor (web patch 596). */
  onShowInPlace: (edit: boolean) => void
  /** The client the AI billing note is for (web patch 615); left out, no Billing note button. */
  billingNoteClientId?: string | null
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
  primaryAction:
    'min-h-[24px] px-[8px] py-[2px] cursor-pointer rounded-[3px] border border-(--kr-theme-communication-accent-strong) bg-(--kr-theme-communication-accent-strong) text-[11px] font-[800] text-(color:--kr-theme-communication-surface-elevated) hover:bg-(--kr-theme-communication-accent)',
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
  actions: 'mt-[2px] gap-[6px] flex flex-wrap',
  comments: 'gap-[6px] flex flex-wrap items-center',
} as const

/** Renders the selected entry's card and, when asked, its dialog. */
export default function WorkstreamSummaryCard({ billingNoteClientId = null, onShowInPlace, row }: WorkstreamSummaryCardProps) {
  const [billingNoteOpen, setBillingNoteOpen] = useState(false)
  const { activity } = row

  const nextSteps = activity.nextSteps.length ? (
    <ul className={`${LAYOUT_STYLES.list} ${STYLES.list}`}>
      {activity.nextSteps.map((step, index) => (
        <li key={`${index}-${step}`}>{step}</li>
      ))}
    </ul>
  ) : null

  return (
      <article className={`${LAYOUT_STYLES.card} ${STYLES.card}`} data-kr-element="workstream-summary-card" data-kr-id={`kr-workstream-summary-card-${row.id}`} data-kr-record-id={row.id}>
        {/* The entry's identity: its type, id and date. */}
        <div className={LAYOUT_STYLES.header}>
          <p className={STYLES.eyebrow}>WorkStream note</p>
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
        {/* The replies (web patch 598): read and added in the entry's row. */}
        <p className={STYLES.label}>Comments</p>
        <div className={LAYOUT_STYLES.comments} data-kr-element="workstream-summary-comments">
          <p className={STYLES.muted}>{activity.commentCount ? commentCountLabel(activity.commentCount) : 'No comments yet.'}</p>
          <button className={STYLES.action} data-kr-element="workstream-read-comments" title="Show the entry in its row, with its comments" type="button" onClick={() => onShowInPlace(false)}>
            {activity.commentCount ? 'Read comments' : 'Add a comment'}
          </button>
        </div>
        {activity.documentUrl ? (
          <div aria-label="WorkStream files and folders" className={LAYOUT_STYLES.links}>
            <a className={STYLES.link} href={activity.documentUrl} rel="noopener noreferrer" target="_blank">
              {activity.documentLabel || activity.documentUrl}
            </a>
          </div>
        ) : null}
        <span className={STYLES.updated}>{updatedLine(activity)}</span>
        <div className={LAYOUT_STYLES.actions}>
          {billingNoteClientId && billingNoteOffer(activity, false, activity.note) === 'on' ? (
            <button className={STYLES.action} data-kr-action="workstream-billing-note" title="Suggest a billing description from this note" type="button" onClick={() => setBillingNoteOpen(true)}>
              Billing note
            </button>
          ) : null}
          {/* In the entry's own row of the list (web patch 596), not a pop-up */}
          <button className={STYLES.action} data-kr-element="workstream-open-full-view" title="Show the whole entry in its row" type="button" onClick={() => onShowInPlace(false)}>
            Open full view
          </button>
          <button className={STYLES.primaryAction} data-kr-element="workstream-edit-note" title="Edit the entry in its row" type="button" onClick={() => onShowInPlace(true)}>
            Edit note
          </button>
        </div>
        {/* The AI billing note, floating beside the note (web patch 615) */}
        {billingNoteOpen && billingNoteClientId ? (
          <BillingNotePopOut
            clientId={billingNoteClientId}
            matterId={activity.matterId ?? null}
            readNote={() => ({ text: activity.note, activityAt: activity.activityAt })}
            types={activityTypesOf(activity)}
            wsid={activity.wsid}
            onBillingChanged={(wsid) => void refreshWorkstreamEntry(wsid)}
            onClose={() => setBillingNoteOpen(false)}
          />
        ) : null}
      </article>
  )
}
