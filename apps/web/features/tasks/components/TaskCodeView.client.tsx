'use client'
// file: apps/web/features/tasks/components/TaskCodeView.client.tsx
/**
 * One task by its id, in the record panel (web patch 625, the requester, Dec 2, 2026; it replaces the pop-up
 * `TaskCodeDialog` of web patch 571): reads the task and shows its card (`TaskDetailCard`: the fields, changed where they
 * stand since web patch 629, the WorkStream entry box, the follow-up notes). A change made here shows in the Tasks list at once, and the other way round (`taskChanges.ts`, web patch 626).
 *
 * The panel gives the jumps (`renderJumps`): this feature does not know the panel.
 */

import type { Task } from '@krhomebase/contracts'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import RainbowBusySpinner from '@/components/ui/RainbowBusySpinner.client'
import { L } from '@/lib/KRUtilities'
import { fetchTask } from '../api.client'
import { withSiblingChange } from '../entryTasks'
import { knownTask } from '../taskCache'
import { onTaskChanged } from '../taskChanges'
import TaskDetailCard from './TaskDetailCard.client'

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
  taskId: string
  /** May change tasks (staff roles). */
  canWrite: boolean
  /** Drawn above the card, for the task on show. */
  renderJumps?: (task: Task) => ReactNode
  /** Told while a change or a follow-up note is not saved. */
  onDirtyChange?: (dirty: boolean) => void
}

/** Reads the task, then draws its card; a failure is said in its place. */
export default function TaskCodeView({ canWrite, onDirtyChange, renderJumps, taskId }: TaskCodeViewProps) {
  // A task seen before shows at once, and is read again behind it (web patch 631).
  const [task, setTask] = useState<Task | null>(() => knownTask(taskId))
  const changedHere = useRef(false)
  const [failed, setFailed] = useState('')
  useEffect(() => onTaskChanged((changed) => {
    if (changed.id === taskId) changedHere.current = true
    setTask((current) => (changed.id === taskId ? changed : current ? withSiblingChange(current, changed) : current))
  }), [taskId])

  useEffect(() => {
    let cancelled = false
    const known = knownTask(taskId)
    changedHere.current = false
    setTask(known)
    setFailed('')
    fetchTask(taskId)
      .then(({ task: loaded }) => {
        // A change saved meanwhile is newer than this reading.
        if (!cancelled && !changedHere.current) setTask(loaded)
      })
      .catch((error: unknown) => {
        if (cancelled || changedHere.current) return
        setTask(null)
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
        <TaskDetailCard canWrite={canWrite} task={task} onDirtyChange={onDirtyChange} />
      </div>
    </>
  )
}
