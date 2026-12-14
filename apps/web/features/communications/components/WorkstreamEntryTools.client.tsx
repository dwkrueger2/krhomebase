'use client'
// file: apps/web/features/communications/components/WorkstreamEntryTools.client.tsx
/**
 * The tools under a WorkStream entry: Reply, Open, Edit, + Task and Reassign. One row of buttons for both WorkStream
 * screens: under each entry of the Workstream feed (`CommunicationThread`) and on the selected entry's card of a client's
 * WorkStream tab (`WorkstreamSummaryCard`).
 *
 * Web patch 706 (Dec 13, 2026, the requester: the two screens should be the same): taken out of `CommunicationThread`
 * with its look, words and markers unchanged (`communication-entry-*`). A tool is drawn only when its handler is given.
 */

import KRHomebaseIcon, { type KRHomebaseIconName } from '@/components/ui/KRHomebaseIcon.client'

export interface WorkstreamEntryToolsProps {
  /** Reply is a comment (web patch 598): opens the entry with the cursor in its comment box. */
  onReply: () => void
  replyTitle?: string
  /** The entry in place, whole (web patch 597). */
  onOpen?: () => void
  /** The entry in place, straight to the editor. */
  onEdit?: () => void
  /** The new task's line under the entry (web patch 630). */
  onAddTask?: () => void
  /** Moves the entry to another client and matter (D16). */
  onReassign?: () => void
}

const STYLES = {
  toolButton: 'px-[6px] h-[20px] cursor-pointer rounded-[3px] border-0 bg-transparent text-[10px] text-(color:--kr-theme-communication-text-subtle) hover:bg-(--kr-theme-communication-reaction-surface) hover:text-(color:--kr-theme-communication-text)',
  icon: 'h-[11px] w-[11px]',
} as const

const LAYOUT_STYLES = {
  tools: 'mt-[2px] gap-[3px] flex flex-wrap items-center',
  toolButton: 'gap-[3px] inline-flex items-center',
} as const

/** One tool. */
function Tool({ icon, label, markerElement, onPress, title }: { markerElement: string; icon: KRHomebaseIconName; label: string; onPress: () => void; title?: string }) {
  return (
    <button className={`${LAYOUT_STYLES.toolButton} ${STYLES.toolButton}`} data-kr-element={markerElement} title={title} type="button" onClick={onPress}>
      <KRHomebaseIcon className={STYLES.icon} name={icon} /> {label}
    </button>
  )
}

/** The row of tools; its presses are its own, not the entry's under it. */
export default function WorkstreamEntryTools({ onAddTask, onEdit, onOpen, onReassign, onReply, replyTitle = 'Reply with a comment on this entry' }: WorkstreamEntryToolsProps) {
  return (
    <div className={LAYOUT_STYLES.tools} data-kr-element="workstream-entry-tools" onClick={(event) => event.stopPropagation()}>
      <Tool markerElement="communication-entry-reply" icon="reply" label="Reply" title={replyTitle} onPress={onReply} />
      {onOpen ? <Tool markerElement="communication-entry-open" icon="chevron" label="Open" title="Show the whole entry here" onPress={onOpen} /> : null}
      {onEdit ? <Tool markerElement="communication-entry-edit" icon="pencil" label="Edit" title="Edit this entry here" onPress={onEdit} /> : null}
      {onAddTask ? <Tool markerElement="communication-entry-add-task" icon="check" label="+ Task" title="Add a task to this entry" onPress={onAddTask} /> : null}
      {onReassign ? <Tool markerElement="communication-entry-reassign" icon="external-link" label="Reassign" title="Move this entry to another client and matter" onPress={onReassign} /> : null}
    </div>
  )
}
