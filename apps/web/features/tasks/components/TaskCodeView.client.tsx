'use client'
// file: apps/web/features/tasks/components/TaskCodeView.client.tsx
/**
 * One task by its id, in the ID panel (web patch 625, the requester, Dec 2, 2026; it replaces the pop-up
 * `TaskCodeDialog` of web patch 571): reads the task and shows its card (`TaskDetailCard`: the fields, the WorkStream
 * entry box, the follow-up notes), with Edit opening the task's own Edit dialog. A change made here shows in
 * the Tasks list at once, and the other way round (`taskChanges.ts`, web patch 626).
 *
 * The panel gives the jumps (`renderJumps`): this feature does not know the panel.
 */

import type { Task } from '@krhomebase/contracts'
import { useEffect, useState, type ReactNode } from 'react'
import RainbowBusySpinner from '@/components/ui/RainbowBusySpinner.client'
import { L } from '@/lib/KRUtilities'
import { fetchTask } from '../api.client'
import { onTaskChanged } from '../taskChanges'
import TaskDetailCard from './TaskDetailCard.client'
import TaskEditDialog from './TaskEditDialog.client'

/** Padding, spacing, display, and layout utilities. */
const LAYOUT_STYLES = {
  body: 'p-[6px]',
  message: 'm-0',
} as const

/** Color, type, border, and general-esthetic utilities. */
const STYLES = {
  message: 'text-[12px] leading-[1.35] text-(color:--kr-theme-text)',
} as const

export interface TaskCodeViewProps {
  /** Where the Edit dialog is drawn. */
  dialogHost?: HTMLElement
  taskId: string
  /** May change tasks (staff roles): Edit and the note box show. */
  canWrite: boolean
  /** Drawn above the card, for the task on show. */
  renderJumps?: (task: Task) => ReactNode
  /** Told while a typed follow-up note is not saved. */
  onDirtyChange?: (dirty: boolean) => void
}

/** Reads the task, then draws its card; a failure is said in its place. */
export default function TaskCodeView({ canWrite, dialogHost, onDirtyChange, renderJumps, taskId }: TaskCodeViewProps) {
  const [task, setTask] = useState<Task | null>(null)
  const [failed, setFailed] = useState('')
  const [editing, setEditing] = useState(false)
  // Unsaved: a typed note, or the Edit dialog's form.
  const [noteDirty, setNoteDirty] = useState(false)
  const [formDirty, setFormDirty] = useState(false)
  useEffect(() => {
    onDirtyChange?.(noteDirty || formDirty)
    // Told about the work, not about the parent's new function.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formDirty, noteDirty])
  useEffect(() => onTaskChanged((changed) => (changed.id === taskId ? setTask(changed) : undefined)), [taskId])
  const closeEditor = (): void => {
    setEditing(false)
    setFormDirty(false)
  }

  useEffect(() => {
    let cancelled = false
    setTask(null)
    setFailed('')
    fetchTask(taskId)
      .then(({ task: loaded }) => {
        if (!cancelled) setTask(loaded)
      })
      .catch((error: unknown) => {
        if (cancelled) return
        L(`[TASK_CODE_VIEW:59] task failed taskId=${taskId}`)
        setFailed(error instanceof Error && error.message ? error.message : `Task ${taskId} could not be read.`)
      })
    return () => {
      cancelled = true
    }
  }, [taskId])

  if (!task) {
    return (
      <div className={LAYOUT_STYLES.body} data-kr-element="task-code-view">
        {failed ? (
          <p className={`${LAYOUT_STYLES.message} ${STYLES.message}`} role="status">
            {failed}
          </p>
        ) : (
          <RainbowBusySpinner busy hideWhenIdle={false} label="Loading..." size={14} />
        )}
      </div>
    )
  }
  return (
    <>
      {renderJumps?.(task)}
      <div className={LAYOUT_STYLES.body} data-kr-element="task-code-view">
        <TaskDetailCard canWrite={canWrite} task={task} onDirtyChange={setNoteDirty} onEdit={() => setEditing(true)} />
      </div>
      {editing ? (
        <TaskEditDialog
          container={dialogHost}
          key={task.id}
          task={task}
          onClose={closeEditor}
          onDirtyChange={setFormDirty}
          onSaved={(saved, done) => {
            setTask(saved)
            if (done) closeEditor()
          }}
        />
      ) : null}
    </>
  )
}
