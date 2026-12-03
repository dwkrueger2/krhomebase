'use client'
// file: apps/web/features/tasks/components/TaskWorkstreamBox.client.tsx
/**
 * The WorkStream entry a task came from, as a brief box on the task card (the requester, Nov 18, 2026, web patch 571):
 * its types (colored), date and title, and the note's first lines. The entry's code is linked once, in the task's
 * description just above ("From WorkStream (#SHZ7GWE.)", `TaskDetailCard`), so the box carries no link of its own then. The entry is the task's own (`task.entry`, migration 098); before that, the first `WS #<wsid>` the description names
 * (`findWorkstreamReferences`, D21); a task made from a WorkStream Task type names its entry that way.
 *
 * Dec 2, 2026 (web patch 627, the requester): a click on the title or the text starts editing the entry here, with the
 * entry's own editor (`WorkstreamEntryLoader`, in place; types, title, rich text, tags); Save or Cancel goes back to the
 * brief box. Unsaved text asks "Leave without saving?" as everywhere.
 *
 * Web patch 630 (the requester): the entry's tasks show under it (`EntryTasks`), this one marked.
 *
 * An entry that cannot be read shows the box's name alone. The type chips are
 * the WorkStream ones (`features/communications`), so the box carries that feature's color class.
 */

import { findWorkstreamReferences, type Task, type WorkstreamActivity } from '@krhomebase/contracts'
import { useEffect, useRef, useState } from 'react'
// Read, not only imported: a CSS module imported for its side effect is left out of the production build (web patch 554).
import communicationColors from '@/features/communications/components/Communications.module.css'
import WorkstreamEntryLoader from '@/features/communications/components/WorkstreamEntryLoader.client'
import { WorkstreamTypeTags } from '@/features/communications/components/WorkstreamTypeTags.client'
import { activityTypesOf } from '@/features/communications/workstreamLedgerRows'
import KRCodeLink from '@/components/ui/KRCodeLink.client'
import { fetchLinkedWorkstreamEntry } from '../api.client'
import { withTaskChange } from '../entryTasks'
import { onTaskChanged } from '../taskChanges'
import { formatShortDateTime } from '../taskRows'
import EntryTasks from './EntryTasks.client'

/** Color, type, border, and general-esthetic utilities. */
const STYLES = {
  box: 'rounded-[3px] border border-(--kr-theme-line) bg-(--kr-theme-muted-surface)',
  label: 'text-[10.5px] font-[700] uppercase tracking-[0.04em] text-(color:--kr-theme-text-muted)',
  // The title and the text: press to edit.
  editable: 'w-full min-w-0 cursor-text rounded-[2px] border border-transparent bg-transparent text-left hover:border-(--kr-theme-accent) hover:bg-(--kr-theme-card-surface) focus-visible:outline-2 focus-visible:outline-(--kr-theme-accent)',
  error: 'text-[11px] font-[700] text-(color:--kr-theme-danger)',
  title: 'text-[12px] font-[800] leading-tight [overflow-wrap:anywhere] text-(color:--kr-theme-text)',
  meta: 'text-[10.5px] text-(color:--kr-theme-text-muted)',
  excerpt: 'text-[11.5px] leading-[1.3] text-(color:--kr-theme-text) line-clamp-2 whitespace-pre-line',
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
  box: 'p-[6px] gap-[3px] grid',
  line: 'gap-x-[6px] gap-y-[2px] flex flex-wrap items-center',
  text: 'm-0',
  // Pulled out by its own padding and border, so the words stay in line with the box's name.
  editable: '-mx-[3px] px-[2px] py-[1px] gap-[2px] grid',
} as const

export interface TaskWorkstreamBoxProps {
  task: Pick<Task, 'id' | 'description' | 'entry'>
  /** May edit the entry (staff roles): its title and text start the editor. */
  canWrite?: boolean
  /** Told while the entry's edit is not saved. */
  onDirtyChange?: (dirty: boolean) => void
}

/** Draws the box for the task's WorkStream entry, or nothing when it has none. */
export default function TaskWorkstreamBox({ canWrite = false, onDirtyChange, task }: TaskWorkstreamBoxProps) {
  // The entry the task belongs to; an older server says it only in the description.
  const named = findWorkstreamReferences(task.description ?? '')[0] ?? null
  const wsid = task.entry?.wsid ?? (task.entry === undefined ? named : null)
  const [activity, setActivity] = useState<WorkstreamActivity | null>(null)
  const [editing, setEditing] = useState(false)
  const [problem, setProblem] = useState('')

  const boxRef = useRef<HTMLElement>(null)

  /** The cursor goes to the end of the text when the editor opens. */
  function focusText(): void {
    window.setTimeout(() => {
      const text = boxRef.current?.querySelector<HTMLElement>('[contenteditable="true"]')
      const page = text?.ownerDocument
      if (!text || !page || boxRef.current?.contains(page.activeElement)) return
      text.focus()
      const selection = page.getSelection()
      selection?.selectAllChildren(text)
      selection?.collapseToEnd()
    }, 0)
  }

  /** Back to the brief box. */
  function endEditing(): void {
    setEditing(false)
    onDirtyChange?.(false)
  }

  useEffect(() => {
    setActivity(null)
    setEditing(false)
    setProblem('')
    if (!wsid) return undefined
    let cancelled = false
    fetchLinkedWorkstreamEntry(wsid)
      .then((data) => {
        if (!cancelled) setActivity(data.activity)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [wsid])

  // A task saved anywhere in this window shows here too (web patch 630).
  useEffect(() => onTaskChanged((changed) => setActivity((current) => (current ? withTaskChange(current, changed) : current))), [])

  // A note that only repeats the task's description (the entry made with the task) is not shown twice (web patch 634).
  const note = activity?.note.trim() ?? ''
  const repeats = note !== '' && note === task.description?.trim()

  if (!wsid) return null
  return (
    <section aria-label={`WorkStream entry ${wsid}`} className={`${LAYOUT_STYLES.box} ${STYLES.box} ${communicationColors.panelColors}`} data-kr-element="task-workstream-box" ref={boxRef}>
      {/* The box's name, with the entry's link unless the description above already has it (one link, the requester's choice) */}
      <span className={STYLES.label}>
        WorkStream entry{' '}
        {named === wsid ? null : (
          <KRCodeLink code={wsid} kind="workstream">
            {wsid}
          </KRCodeLink>
        )}
      </span>
      {problem ? (
        <p className={`${LAYOUT_STYLES.text} ${STYLES.error}`} role="alert">
          {problem}
        </p>
      ) : null}
      {editing ? (
        // The entry's own editor, in place.
        <WorkstreamEntryLoader
          inline
          startEditing
          wsid={wsid}
          onClose={endEditing}
          onDirtyChange={onDirtyChange}
          onEditingEnd={endEditing}
          onFailed={(message) => {
            setProblem(message)
            endEditing()
          }}
          onLoaded={(entry) => {
            setActivity(entry)
            focusText()
          }}
        />
      ) : activity ? (
        <>
          <div className={LAYOUT_STYLES.line}>
            <WorkstreamTypeTags types={activityTypesOf(activity)} />
            <span className={STYLES.meta}>{formatShortDateTime(activity.activityAt)}</span>
            {activity.matterNumber ? <span className={STYLES.meta}>Matter {activity.matterNumber}</span> : null}
          </div>
          {canWrite ? (
            <button
              className={`${LAYOUT_STYLES.editable} ${STYLES.editable}`}
              data-kr-action="edit-task-workstream"
              title="Click to edit this entry"
              type="button"
              onClick={() => {
                setProblem('')
                setEditing(true)
              }}
            >
              <span className={STYLES.title}>{activity.title}</span>
              {repeats ? null : <span className={STYLES.excerpt}>{note || 'No note yet. Click to write one.'}</span>}
            </button>
          ) : (
            <>
              <p className={`${LAYOUT_STYLES.text} ${STYLES.title}`}>{activity.title}</p>
              {note && !repeats ? <p className={`${LAYOUT_STYLES.text} ${STYLES.excerpt}`}>{note}</p> : null}
            </>
          )}
          {/* The entry's tasks: this one and its neighbors (web patch 630) */}
          <EntryTasks canWrite={canWrite} currentId={task.id} showAdd tasks={activity.tasks} wsid={wsid} onDirtyChange={onDirtyChange} />
        </>
      ) : null}
    </section>
  )
}
