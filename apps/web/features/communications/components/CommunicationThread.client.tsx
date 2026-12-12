'use client'
// file: apps/web/features/communications/components/CommunicationThread.client.tsx
/**
 * The dark communication timeline: header, the count line, one row per WorkStream entry, and (new) the paging footer.
 *
 * Ported from the old `hb-components/KR-Communications/CommunicationThread.client.tsx`. Unchanged: avatars and the
 * author line outside the bubble, the type badge, the WSID at the end of the line, URLs and @mentions turned into links
 * and pills, stored HTML sanitized again before it is drawn (`cleanNoteHtml`), the collapsed view where a
 * row expands on click, and a click selecting the entry for the attribution panel.
 *
 * Changed:
 * - Newest first (the requester's decision D10). The count line says so, and the footer says when older entries exist
 *   ("Showing 50 entries; older entries are available.") with a "Load older entries" button.
 * - The source label names the entry's client, matter or lead (the firm feed mixes every client); the subject is shown
 *   when it is not just the note's first line; a task shows its assignee; a linked document shows as a link.
 * - Reactions, quotes, the "＋ 🙂" reaction button and the "⋮" more-actions button are gone: the API stores none of
 *   them and both buttons did nothing. Reply stays (it selects the entry, as before) with an SVG icon.
 * - Density Contract: 24px avatars, 3px row padding, 4px corners on the bubble (it had 3px and 14px), 12px text.
 * - Nov 18, 2026 (FB-0016, web patch 570): the type badge names every type of the entry ("Note + Task").
 * - Nov 18, 2026 (web patch 571, "Following a code"): the source label ("Matter 090.0 · Name") opens the client's
 *   detail (or the lead), its hover naming the client ("Open Client 090 Best In Class"); the WSID opens the entry's
 *   dialog (`KRCodeLink`).
 * - Nov 23, 2026 (FB-0019, web patch 586): an entry's avatar is its writer's photo circle when their contact has a
 *   photo (`photoOf`, `KRPhotoCircle`, 24px); otherwise their initials, as before.
 * - Nov 30, 2026 (web patch 597, the requester: the feed should open entries the way the client tab does): an entry
 *   opens in place under its byline (`renderInPlace`, the parent's `WorkstreamEntryDialog` with `inline`): Open shows
 *   the full view, the pencil goes straight to the editor, and a double-click opens it too. No pop-up.
 * - Nov 30, 2026 (web patch 597): a note's client and matter chips get their descriptive tip from the contact list
 *   (`retitleWorkstreamTagChips`: "Open Client 090 Best In Class · Matter 090.0 · ..."), also in older notes.
 * - Nov 30, 2026 (web patch 598, API patch 63, the requester): Reply works. It opens the entry in place with the cursor
 *   in its comment box (a reply is a comment, `workstream_activity_comment`); before, it only selected the entry for
 *   the attribution panel removed in web patch 590. An entry with comments shows their count beside its type
 *   (`WorkstreamCommentBadge`), expanded or folded, and the badge opens the entry where they are listed.
 * - Dec 2, 2026 (web patch 630, the requester): an entry's tasks hang under it on a thin line (`EntryTasks`), and + Task
 *   adds one; a folded entry says how many are done ("1/3"). The byline's "Task #..." link is gone where they show.
 * - Dec 2, 2026 (web patch 631, the requester): the writer's picture is a cached small copy with a hover card
 *   (`WriterIcon`); the selected entry has a yellow bar on its left, the one pointed at a muted dark yellow one.
 * - Dec 2, 2026 (web patch 633, the requester): the writer's picture and name open the person card (`onOpenPerson`).
 * - Dec 2, 2026 (web patch 638, the requester): a contact's or client's chip opens its line in Entry Context.
 * - Dec 2, 2026 (web patch 632, the requester): a double-click on the text edits the note, as Edit does; elsewhere on the
 *   row it opens the entry.
 *
 * Web patch 650: `tourButton`, the feed tour's flag, at the right of the header.
 */

import { cleanNoteHtml } from '@krhomebase/contracts'
import KRCodeLink from '@/components/ui/KRCodeLink.client'
import KRCodeText from '@/components/ui/KRCodeText.client'
import KRHomebaseIcon from '@/components/ui/KRHomebaseIcon.client'
import { KRHomebaseIcons } from '@/components/ui/KRHomebaseIcon.client'
import RainbowBusySpinner from '@/components/ui/RainbowBusySpinner.client'
import { useState, type ReactNode } from 'react'
import { useOptionalDataStore } from '@/features/contacts/DataStoreProvider.client'
import type { KRContactRecord } from '@/features/contacts/types'
import EntryTasks from '@/features/tasks/components/EntryTasks.client'
import { taskCountLabel } from '@/features/tasks/entryTasks'
import { linkCodesInNoteHtml, retitleWorkstreamTagChips, WORKSTREAM_TAG_CHIP_STYLES } from '../workstreamTags'
import { subjectIsDistinct, WORKSTREAM_COMMUNICATION_ACTIVITY_OPTIONS, type CommunicationEntry } from '../communicationTypes'
import { useFollowNoteTag } from '../workstreamFollow.client'
import type { WriterPhoto } from '../writerPhotos'
import { NoteFold } from './NoteFold.client'
import WorkstreamCommentBadge from './WorkstreamCommentBadge.client'
import WriterIcon from './WriterIcon.client'
import WorkstreamWipButton from './WorkstreamWipButton.client'
import AiEntryLinkList, { AiEntryLinkCount } from './AiEntryLinks.client'
import WorkstreamAiBadge from './WorkstreamAiBadge.client'
// Practice accounts (web patch 698; docs/19): the striped pill on a practice account's entry, expanded or collapsed.
import { PracticePill } from '@/components/ui/PracticeMark.client'

interface CommunicationThreadProps {
  /** The tour flag of the feed's help tour, at the right of the header (web patch 650). */
  tourButton?: ReactNode
  collapsedView: boolean
  messages: CommunicationEntry[]
  contextLabel?: string
  selectedWsid: string | null
  onSelectMessage: (wsid: string) => void
  /** The first page is loading (the list is replaced when it arrives). */
  loading?: boolean
  /** The API said more entries exist (`nextCursor`). */
  hasOlder?: boolean
  /** The next page is loading. */
  loadingOlder?: boolean
  onLoadOlder?: () => void
  /** Reassign an entry to another client and matter (D16, Nov 13, 2026). Absent: no Reassign button. */
  onReassign?: (wsid: string) => void
  /** The writer's photo and details by user id, or null for the initials (web patch 586). */
  photoOf?: (userId: string) => WriterPhoto | null
  /** The writer's picture or name was pressed (web patch 633); the entry is not selected by it. */
  onOpenPerson?: (userId: string, name: string) => void
  /** What an empty list says. */
  emptyMessage?: string
  /** The entry open in place (web patch 597), drawn by `renderInPlace` instead of its bubble. */
  inPlaceWsid?: string | null
  renderInPlace?: (message: CommunicationEntry) => ReactNode
  /**
   * Opens an entry in place: its full view, (`edit`) straight to the editor, or (`reply`, web patch 598) its full view
   * with the cursor in the comment box. Absent: no Open or Edit tools, and Reply only selects.
   */
  onOpenInPlace?: (wsid: string, edit: boolean, reply?: boolean) => void
}

/** Stable empty list when the thread is drawn outside the data store. */
const NO_CONTACTS: readonly KRContactRecord[] = []

/** Reusable color, typography, border, and message treatments owned by this component. */
const STYLES = {
  thread: 'border border-(--kr-theme-communication-line) bg-(--kr-theme-communication-surface) text-(color:--kr-theme-communication-text)',
  header: 'border-b border-(--kr-theme-communication-line)',
  eyebrow: 'text-[10px] font-black uppercase tracking-[.08em] text-(color:--kr-theme-communication-accent)',
  heading: 'text-[13px] font-bold leading-tight text-(color:--kr-theme-communication-text)',
  liveBadge: 'px-[6px] py-[2px] border border-(--kr-theme-communication-line) bg-(--kr-theme-communication-reaction-surface) text-[10px] text-(color:--kr-theme-communication-text-muted)',
  liveDot: 'h-[6px] w-[6px] rounded-full bg-(--CommunicationLiveDot)',
  meta: 'text-[10px] text-(color:--kr-theme-communication-text-subtle)',
  // One set of border colors per state: the bar's color is the left border's.
  row: 'cursor-pointer rounded-[3px] border border-l-[3px] border-transparent hover:border-y-(--kr-theme-communication-line) hover:border-r-(--kr-theme-communication-line) hover:border-l-(--CommunicationHoverBar)',
  rowSelected: 'cursor-pointer rounded-[3px] border border-l-[3px] border-y-(--kr-theme-communication-line) border-r-(--kr-theme-communication-line) border-l-(--CommunicationSelectedBar) bg-(--kr-theme-communication-surface-elevated)',
  byline: 'text-[10px] text-(color:--kr-theme-communication-text-subtle)',
  bylineStrong: 'text-[11px] text-(color:--kr-theme-communication-text)',
  bylineName: 'cursor-pointer border-0 bg-transparent text-[11px] font-bold text-(color:--kr-theme-communication-text) hover:underline focus-visible:outline-2 focus-visible:outline-(--kr-theme-communication-accent-strong)',
  bylineCode: 'font-mono text-[9px] text-(color:--kr-theme-communication-text-subtle)',
  accentBadge: 'text-[9px] capitalize text-(color:--kr-theme-communication-accent)',
  activityBadge: 'px-[4px] py-[1px] rounded-[3px] bg-(--kr-theme-communication-mention-background) text-[9px] text-(color:--kr-theme-communication-accent)',
  sourceBadge: 'text-[9px] text-(color:--kr-theme-communication-text-subtle)',
  emptyState: 'px-[8px] py-[8px] text-center text-[11px] leading-tight text-(color:--kr-theme-communication-text-muted)',
  bubble: 'px-[8px] py-[4px] rounded-[2px_4px_4px_4px] border border-transparent bg-(--kr-theme-communication-surface-elevated) text-[12px] leading-[1.3] text-(color:--kr-theme-communication-text) break-words whitespace-pre-wrap [&_a]:text-(color:--kr-theme-communication-accent) [&_a]:underline',
  subject: 'font-bold',
  link: 'text-(color:--kr-theme-communication-accent) underline decoration-(--kr-theme-communication-accent) underline-offset-2',
  mention: 'px-[3px] py-[1px] rounded-[3px] bg-(--kr-theme-communication-mention-background) font-extrabold text-(color:--kr-theme-communication-accent)',
  attachment: 'px-[6px] py-[2px] rounded-[3px] border border-(--kr-theme-communication-line) bg-(--kr-theme-communication-reaction-surface) text-[10px] text-(color:--kr-theme-communication-accent) no-underline',
  toolButton: 'px-[6px] h-[20px] cursor-pointer rounded-[3px] border-0 bg-transparent text-[10px] text-(color:--kr-theme-communication-text-subtle) hover:bg-(--kr-theme-communication-reaction-surface) hover:text-(color:--kr-theme-communication-text)',
  collapsedPreview: 'truncate text-[11px] text-(color:--kr-theme-communication-text-muted)',
  collapsedToggle: 'p-0 h-[16px] w-[16px] cursor-pointer border-0 bg-transparent text-(color:--kr-theme-communication-accent)',
  icon: 'h-[11px] w-[11px]',
  // Web patch 597: the entry open in place, framed like the bubble it replaces.
  inPlace: 'overflow-hidden rounded-[2px_4px_4px_4px] border border-(--kr-theme-communication-line)',
  footer: 'border-t border-(--kr-theme-communication-line) text-[11px] text-(color:--kr-theme-communication-text-muted)',
  olderButton: 'px-[8px] h-[24px] cursor-pointer rounded-[3px] border border-(--kr-theme-communication-line) bg-transparent text-[11px] font-bold text-(color:--kr-theme-communication-text-muted) hover:border-(--kr-theme-communication-accent-strong) hover:text-(color:--kr-theme-communication-text) disabled:cursor-not-allowed disabled:opacity-50',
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
  header: 'px-[8px] py-[4px] gap-[6px] flex items-center justify-between',
  liveBadge: 'gap-[4px] inline-flex shrink-0 items-center',
  headerEnd: 'gap-[6px] flex shrink-0 items-center',
  meta: 'px-[8px] pt-[4px] gap-x-[8px] flex flex-wrap',
  messageList: 'px-[6px] py-[4px] gap-[2px] grid',
  row: 'px-[4px] py-[3px] gap-[6px] grid grid-cols-[24px_minmax(0,1fr)]',
  byline: 'mb-[2px] gap-x-[6px] flex flex-wrap items-center',
  bylineCode: 'ml-auto',
  // Web patch 697: the WIP button sits right before the WSID, pushed right with it.
  bylineWip: 'ml-auto',
  messageTools: 'mt-[2px] gap-[3px] flex flex-wrap items-center',
  toolButton: 'gap-[3px] inline-flex items-center',
  attachments: 'mt-[3px] gap-[3px] flex flex-wrap',
  attachment: 'gap-[3px] inline-flex items-center',
  messageColumn: 'min-w-0',
  collapsedContent: 'min-w-0',
  collapsedHeader: 'gap-[6px] flex min-w-0 items-center',
  collapsedMeta: 'ml-auto shrink-0 text-[9px] text-(color:--kr-theme-communication-text-subtle)',
  collapsedRow: 'py-[1px]',
  collapsedToggle: 'shrink-0 inline-flex items-center justify-center',
  footer: 'px-[8px] py-[4px] gap-[6px] flex flex-wrap items-center justify-between',
  footerStatus: 'gap-[6px] inline-flex items-center',
} as const

/** A link, a chip or a button in the text: pressing it is its own, not the text's. */
export function isOwnPress(target: EventTarget): boolean {
  return Boolean((target as Element).closest?.('a, button, [data-ws-tag]'))
}

/** Converts safe URL and @mention tokens into accessible inline links/pills. */
function NoteText({ body, bodyHtml, contacts }: { body: string; bodyHtml: string | undefined; contacts: readonly KRContactRecord[] }) {
  const follow = useFollowNoteTag()
  // FB-0027: a tag chip in the note is followed (`useFollowNoteTag`), not the row; web patch 597: its tip names it.
  if (bodyHtml) return <span className={WORKSTREAM_TAG_CHIP_STYLES} dangerouslySetInnerHTML={{ __html: linkCodesInNoteHtml(retitleWorkstreamTagChips(cleanNoteHtml(bodyHtml), contacts)) }} onClick={follow} onKeyDown={follow} />
  return body.split(/(https?:\/\/[^\s]+|@[\w-]+)/g).map((part, index) => {
    if (/^https?:\/\//.test(part)) return <a className={STYLES.link} key={`${part}-${index}`} href={part} target="_blank" rel="noreferrer">{part}</a>
    if (/^@[\w-]+$/.test(part)) return <span key={`${part}-${index}`} className={STYLES.mention}>{part}</span>
    return <span key={`${part}-${index}`}><KRCodeText text={part} tone="dark" /></span>
  })
}

/** The writer's name: a press opens the person card, and is not a press on the entry. */
function AuthorName({ message, onOpen }: { message: CommunicationEntry; onOpen?: (userId: string, name: string) => void }) {
  if (!onOpen || !message.author.id) return <strong className={STYLES.bylineStrong}>{message.author.name}</strong>
  return (
    <button className={`p-0 ${STYLES.bylineName}`} data-kr-action="open-person" title={`Who is ${message.author.name}`} type="button" onClick={(event) => { event.stopPropagation(); onOpen(message.author.id, message.author.name) }} onDoubleClick={(event) => event.stopPropagation()}>
      {message.author.name}
    </button>
  )
}

/** The footer sentence for the paging state (D10): how many are shown, and whether older ones exist. */
export function threadPagingSentence(count: number, hasOlder: boolean): string {
  if (!count) return ''
  const entries = `${count} entr${count === 1 ? 'y' : 'ies'}`
  return hasOlder ? `Showing ${entries}; older entries are available.` : `Showing all ${entries}.`
}

/**
 * Renders the dark communication timeline. Avatars and author metadata remain
 * outside each bubble while replies, attachments, and WSID
 * selection stay available to the parent WorkStream context.
 *
 * The parent owns the entries (newest first), the selection, the collapsed view and paging; this component keeps only
 * which collapsed rows are expanded.
 */
export default function CommunicationThread({ tourButton, collapsedView, contextLabel = 'Firm WorkStream feed', emptyMessage = 'No communications are recorded for this context yet.', hasOlder = false, inPlaceWsid = null, loading = false, loadingOlder = false, messages, onLoadOlder, onOpenInPlace, onOpenPerson, onReassign, onSelectMessage, photoOf, renderInPlace, selectedWsid }: CommunicationThreadProps) {
  // The entry a task is being added to.
  const [addingTaskTo, setAddingTaskTo] = useState<string | null>(null)
  // The AI entries whose links are shown (web patch 703); folded until the count is pressed.
  const [linksOpen, setLinksOpen] = useState<ReadonlySet<string>>(new Set())
  const [expandedMessageIds, setExpandedMessageIds] = useState<Set<string>>(new Set())
  const contacts = useOptionalDataStore()?.contacts ?? NO_CONTACTS

  /** Toggles one communication row while the thread is in condensed mode. */
  function toggleMessage(message: CommunicationEntry): void {
    onSelectMessage(message.wsid)
    if (!collapsedView) return
    setExpandedMessageIds((current) => {
      const next = new Set(current)
      if (next.has(message.wsid)) next.delete(message.wsid)
      else next.add(message.wsid)
      return next
    })
  }

  /** Shows or folds one AI entry's links. */
  function toggleLinks(wsid: string): void {
    setLinksOpen((current) => {
      const next = new Set(current)
      if (!next.delete(wsid)) next.add(wsid)
      return next
    })
  }

  const pagingSentence = threadPagingSentence(messages.length, hasOlder)

  return (
    <section className={STYLES.thread} data-kr-id="communication-thread-card">
      {/* Thread header: whose communications these are, and the internal-log badge */}
      <div className={`${LAYOUT_STYLES.header} ${STYLES.header}`} data-kr-component="communication-header">
        <div><span className={STYLES.eyebrow}>WorkStream communications</span><h2 className={STYLES.heading}>{contextLabel}</h2></div>
        <span className={LAYOUT_STYLES.headerEnd}>
          <span className={`${LAYOUT_STYLES.liveBadge} ${STYLES.liveBadge}`}><span className={STYLES.liveDot} aria-hidden="true" /> Internal log</span>
          {/* The tour flag (web patch 650) */}
          {tourButton}
        </span>
      </div>
      {/* Count line: order, count and visibility */}
      <div className={`${LAYOUT_STYLES.meta} ${STYLES.meta}`}><span>Newest first · {messages.length} entr{messages.length === 1 ? 'y' : 'ies'} shown</span><span>Visibility: Internal</span><span>All entries have a WSID</span></div>
      {/* Entry list: newest at the top */}
      <div className={LAYOUT_STYLES.messageList}>
        {messages.length ? messages.map((message) => {
          const selected = message.wsid === selectedWsid
          // Every type of the entry, the main one first (FB-0016): "Note + Task".
          const activityLabel = (message.activityTypes?.length ? message.activityTypes : [message.activityType])
            .map((type) => WORKSTREAM_COMMUNICATION_ACTIVITY_OPTIONS.find((option) => option.value === type)?.label ?? type)
            .join(' + ')
          // Web patch 597: the entry open in place replaces its bubble with the full view (and is never folded).
          const inPlace = Boolean(renderInPlace) && inPlaceWsid === message.wsid
          const canOpen = Boolean(onOpenInPlace && message.activity)
          const expanded = inPlace || !collapsedView || expandedMessageIds.has(message.wsid)
          // Web patch 598: the comment signifier, which opens the entry where its comments are listed.
          const commentBadge = <WorkstreamCommentBadge count={message.activity?.commentCount ?? 0} onOpen={canOpen ? () => onOpenInPlace?.(message.wsid, false) : undefined} />
          return (
            <article key={message.wsid} className={`${LAYOUT_STYLES.row} ${collapsedView ? LAYOUT_STYLES.collapsedRow : ''} ${selected ? STYLES.rowSelected : STYLES.row}`} data-kr-collapsed-expanded={collapsedView ? expanded : undefined} aria-current={selected ? 'true' : undefined} data-kr-element="communication-entry" data-kr-wsid={message.wsid} data-kr-in-place={inPlace ? 'true' : undefined} onClick={() => { if (!inPlace) toggleMessage(message) }} onDoubleClick={() => { if (canOpen && !inPlace) onOpenInPlace?.(message.wsid, false) }}>
              {/* The writer's small picture, else the initials */}
              <WriterIcon user={message.author} writer={photoOf?.(message.author.id) ?? null} onOpen={onOpenPerson && message.author.id ? () => onOpenPerson(message.author.id, message.author.name) : undefined} />
              {expanded ? <div className={LAYOUT_STYLES.messageColumn}>
                {/* Message identity stays above the bubble to match the reference communication layout. */}
                <div className={`${LAYOUT_STYLES.byline} ${STYLES.byline}`}><AuthorName message={message} onOpen={onOpenPerson} /><span>{message.createdLabel}</span>{message.direction ? <span className={STYLES.accentBadge}>{message.direction}</span> : null}<span className={STYLES.activityBadge}>{activityLabel}</span><WorkstreamAiBadge activity={message.activity} />{inPlace ? null : <AiEntryLinkCount activity={message.activity} open={linksOpen.has(message.wsid)} onToggle={() => toggleLinks(message.wsid)} />}{commentBadge}<span className={STYLES.sourceBadge}>{message.sourceTarget ? <KRCodeLink code={message.sourceTarget.code} kind={message.sourceTarget.kind} title={message.sourceTarget.title} tone="dark">{message.sourceLabel}</KRCodeLink> : message.sourceLabel}</span>{message.activity?.clientIsPractice ? <PracticePill /> : null}{message.assigneeLabel ? <span>· Assigned to {message.assigneeLabel}</span> : null}{message.edited ? <span>· Edited</span> : null}{message.activity?.timeEntries?.length ? <span className={LAYOUT_STYLES.bylineWip}><WorkstreamWipButton activity={message.activity} /></span> : null}<code className={`${message.activity?.timeEntries?.length ? '' : LAYOUT_STYLES.bylineCode} ${STYLES.bylineCode}`}><KRCodeLink code={message.wsid} kind="workstream" tone="dark" />{message.activity?.taskId && !message.activity.tasks ? <> · <KRCodeLink code={message.activity.taskId} kind="task" tone="dark">{`Task #${message.activity.taskId}`}</KRCodeLink></> : null}</code></div>
                {inPlace ? (
                  // The entry's full view in place (web patch 597); its own clicks never fold or select the row.
                  <div className={STYLES.inPlace} data-kr-element="communication-entry-in-place" onClick={(event) => event.stopPropagation()} onDoubleClick={(event) => event.stopPropagation()}>
                    {renderInPlace?.(message)}
                  </div>
                ) : <>
                <div className={STYLES.bubble} title={canOpen ? 'Double-click to edit' : undefined} onDoubleClick={(event) => { if (!canOpen || isOwnPress(event.target)) return; event.stopPropagation(); onOpenInPlace?.(message.wsid, true) }}><NoteFold fadeColor="var(--kr-theme-communication-surface-elevated)">{subjectIsDistinct(message) ? <><span className={STYLES.subject}>{message.subject}</span>{'\n'}</> : null}<NoteText body={message.body} bodyHtml={message.bodyHtml} contacts={contacts} /></NoteFold></div>
                {message.attachments.length ? <div className={LAYOUT_STYLES.attachments}>{message.attachments.map((attachment) => <a className={`${LAYOUT_STYLES.attachment} ${STYLES.attachment}`} href={attachment.url} key={attachment.url} rel="noopener noreferrer" target="_blank" onClick={(event) => event.stopPropagation()}><KRHomebaseIcons.ExternalLink className={STYLES.icon} /> {attachment.label}</a>)}</div> : null}
                {/* An AI entry's links, wired under the note (web patch 703) */}
                {linksOpen.has(message.wsid) ? <AiEntryLinkList activity={message.activity} /> : null}
                {/* The entry's tasks, on their line (web patch 630) */}
                <EntryTasks adding={addingTaskTo === message.wsid} canWrite={canOpen} tasks={message.activity?.tasks} wsid={message.wsid} onAddingEnd={() => setAddingTaskTo(null)} />
                <div className={LAYOUT_STYLES.messageTools} onClick={(event) => event.stopPropagation()}>
                  <button className={`${LAYOUT_STYLES.toolButton} ${STYLES.toolButton}`} data-kr-element="communication-entry-reply" title={canOpen ? 'Reply with a comment on this entry' : undefined} type="button" onClick={() => (canOpen ? onOpenInPlace?.(message.wsid, false, true) : onSelectMessage(message.wsid))}><KRHomebaseIcons.Reply className={STYLES.icon} /> Reply</button>
                  {/* Web patch 597: the entry in place, as on the client tab (full view, or straight to the editor) */}
                  {canOpen ? <button className={`${LAYOUT_STYLES.toolButton} ${STYLES.toolButton}`} data-kr-element="communication-entry-open" title="Show the whole entry here" type="button" onClick={() => onOpenInPlace?.(message.wsid, false)}><KRHomebaseIcons.Chevron className={STYLES.icon} /> Open</button> : null}
                  {canOpen ? <button className={`${LAYOUT_STYLES.toolButton} ${STYLES.toolButton}`} data-kr-element="communication-entry-edit" title="Edit this entry here" type="button" onClick={() => onOpenInPlace?.(message.wsid, true)}><KRHomebaseIcon className={STYLES.icon} name="pencil" /> Edit</button> : null}
                  {canOpen && message.activity?.tasks ? <button className={`${LAYOUT_STYLES.toolButton} ${STYLES.toolButton}`} data-kr-element="communication-entry-add-task" title="Add a task to this entry" type="button" onClick={() => setAddingTaskTo(message.wsid)}><KRHomebaseIcon className={STYLES.icon} name="check" /> + Task</button> : null}
                  {onReassign ? <button className={`${LAYOUT_STYLES.toolButton} ${STYLES.toolButton}`} data-kr-element="communication-entry-reassign" type="button" onClick={(event) => { event.stopPropagation(); onReassign(message.wsid) }}><KRHomebaseIcons.ExternalLink className={STYLES.icon} /> Reassign</button> : null}
                </div>
                </>}
              </div> : <div className={LAYOUT_STYLES.collapsedContent}>
                <div className={LAYOUT_STYLES.collapsedHeader}><button aria-expanded={false} aria-label={`Expand ${message.author.name} ${activityLabel}`} className={`${LAYOUT_STYLES.collapsedToggle} ${STYLES.collapsedToggle}`} onClick={(event) => { event.stopPropagation(); toggleMessage(message) }} title="Expand communication entry" type="button"><KRHomebaseIcons.Chevron className={STYLES.icon} /></button><AuthorName message={message} onOpen={onOpenPerson} /><span className={STYLES.activityBadge}>{activityLabel}</span><WorkstreamAiBadge activity={message.activity} />{commentBadge}{message.activity?.clientIsPractice ? <PracticePill /> : null}{message.activity?.tasks?.length ? <span className={STYLES.activityBadge} data-kr-element="communication-entry-task-count" title="Tasks done">{taskCountLabel(message.activity.tasks)}</span> : null}<span className={LAYOUT_STYLES.collapsedMeta}>{message.createdLabel}</span></div>
                <div className={STYLES.collapsedPreview}>{message.body || message.subject}</div>
              </div>}
            </article>
          )
        }) : loading ? null : <p className={STYLES.emptyState}>{emptyMessage}</p>}
      </div>
      {/* Paging footer (D10): how many are shown, whether older entries exist, and the button that loads them */}
      {pagingSentence || loading ? (
        <div className={`${LAYOUT_STYLES.footer} ${STYLES.footer}`} data-kr-element="communication-thread-paging">
          <span className={LAYOUT_STYLES.footerStatus} role="status">
            {loading ? <RainbowBusySpinner busy label="Loading communications..." /> : pagingSentence}
          </span>
          {hasOlder && !loading ? (
            <button className={`${LAYOUT_STYLES.toolButton} ${STYLES.olderButton}`} data-kr-element="communication-thread-load-older" disabled={loadingOlder} onClick={onLoadOlder} type="button">
              {loadingOlder ? <RainbowBusySpinner busy label="Loading older entries..." /> : 'Load older entries'}
            </button>
          ) : null}
        </div>
      ) : null}
    </section>
  )
}
