'use client'
// file: apps/web/features/tasks/components/EntryTasks.client.tsx
/**
 * The tasks of one WorkStream entry, each on a thin line under it (web patch 630, stage 3 of the Tasks revamp, the
 * requester, Dec 2, 2026: "indented wire line connection - but keep it dense"). Used by the WorkStream feed, the client's
 * WorkStream tab, the entry's full view and the task card (which shows its task's neighbors).
 *
 * A row is a task row in small: the check box, title, due date, priority and people, changed in place and saved at once
 * (`useTaskCard`, `TaskRowEditors`); a click on the title opens the task in the record panel. Finished tasks are folded
 * behind "n done"; one finished here stays in view, so it can be unticked. **+ Task** adds one: Enter saves it and leaves
 * the box open for the next.
 *
 * The caller owns the entry and keeps its tasks current (`withTaskChange`). Always dark, like WorkStream. Saves go to the
 * live database, also under `pnpm dev`.
 */

import type { Task } from '@krhomebase/contracts'
import { useEffect, useRef, useState } from 'react'
import { openKRCode } from '@/components/ui/codeLinks'
import RainbowBusySpinner from '@/components/ui/RainbowBusySpinner.client'
import { useReportUnsavedChanges } from '@/components/ui/unsavedChanges.client'
import workDark from '@/components/ui/WorkDark.module.css'
import { L } from '@/lib/KRUtilities'
import { createTask } from '../api.client'
import { isTaskClosed, localToday, taskDisplayId } from '../taskRows'
import { useTaskCard } from '../useTaskCard.client'
import { useTaskStaff } from '../useTaskStaff.client'
import { TaskDueCell, TaskPeopleCell, TaskPriorityCell } from './TaskRowEditors.client'

const STYLES = {
  list: 'text-[12px] leading-tight text-(color:--kr-theme-text)',
  row: 'hover:bg-(--kr-theme-muted-surface)',
  rowCurrent: 'bg-(--kr-theme-table-row-selected)',
  // The line: down the left, and across to the row. The last row's line stops at its own middle.
  wire: 'relative self-stretch before:absolute before:top-0 before:bottom-0 before:left-[5px] before:border-l before:border-(--kr-theme-text-muted) after:absolute after:top-1/2 after:left-[5px] after:w-[8px] after:border-t after:border-(--kr-theme-text-muted)',
  wireLast: 'relative self-stretch before:absolute before:top-0 before:bottom-1/2 before:left-[5px] before:border-l before:border-(--kr-theme-text-muted) after:absolute after:top-1/2 after:left-[5px] after:w-[8px] after:border-t after:border-(--kr-theme-text-muted)',
  check: 'size-[13px] cursor-pointer disabled:cursor-default',
  title: 'cursor-pointer truncate rounded-[2px] border-0 bg-transparent text-left text-[12px] font-[700] text-(color:--kr-theme-accent) hover:underline focus-visible:outline-2 focus-visible:outline-(--kr-theme-accent)',
  titleDone: 'cursor-pointer truncate rounded-[2px] border-0 bg-transparent text-left text-[12px] text-(color:--kr-theme-text-muted) line-through focus-visible:outline-2 focus-visible:outline-(--kr-theme-accent)',
  quiet: 'cursor-pointer rounded-[2px] border-0 bg-transparent text-left text-[10.5px] font-[700] text-(color:--kr-theme-text-muted) hover:text-(color:--kr-theme-accent) focus-visible:outline-2 focus-visible:outline-(--kr-theme-accent)',
  input: 'h-[20px] w-full min-w-0 rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) text-[12px] text-(color:--kr-theme-text) outline-none placeholder:text-(color:--kr-theme-text-muted) focus:border-(--kr-theme-accent) disabled:opacity-60',
  save: 'h-[20px] cursor-pointer rounded-[2px] border border-(--kr-theme-orange) bg-(--kr-theme-orange) text-[11px] font-[800] text-white disabled:cursor-wait disabled:opacity-70',
  problem: 'text-[11px] font-[700] text-(color:--kr-theme-danger)',
  // b1: ' border-red-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b2: ' border-blue-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b3: ' border-green-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b4: ' border-purple-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
} as const

// const b1 = STYLES.b1
// const b2 = STYLES.b2
// const b3 = STYLES.b3
// const b4 = STYLES.b4

const LAYOUT_STYLES = {
  list: 'm-0 p-0 grid list-none',
  row: 'gap-x-[3px] grid min-h-[20px] grid-cols-[15px_15px_minmax(0,1fr)_62px_50px_minmax(34px,72px)] items-center',
  check: 'm-0',
  title: 'p-0 min-w-0',
  foot: 'gap-x-[3px] grid min-h-[18px] grid-cols-[15px_minmax(0,1fr)] items-center',
  footWords: 'gap-[8px] flex items-center',
  quiet: 'p-0',
  add: 'gap-[4px] flex min-w-0 items-center',
  input: 'px-[4px]',
  save: 'px-[6px]',
  hidden: 'invisible',
  problem: 'm-0 pl-[18px]',
} as const

export interface EntryTasksProps {
  wsid: string
  /** The entry's tasks; undefined from an older server (nothing is drawn). */
  tasks: readonly Task[] | undefined
  canWrite: boolean
  /** The task whose card this is on: marked, and not a way to itself. */
  currentId?: string
  /** Shows the "+ Task" words (the feed has its own button). */
  showAdd?: boolean
  /** Opens the new task's box (the feed's button), and is told when it closes. */
  adding?: boolean
  onAddingEnd?: () => void
  /** Told while a new task's title is typed and not saved. */
  onDirtyChange?: (dirty: boolean) => void
  /** `page` on a card in the page's own colors (a lead's notes, web patch 634); dark by default. */
  tone?: 'dark' | 'page'
  /** `YYYY-MM-DD`; today by default (tests pass a fixed day). */
  today?: string
}

/** One task on its line. */
function EntryTaskRow({ canWrite, current, last, onStaffWanted, staff, task: saved, today }: { task: Task; canWrite: boolean; current: boolean; last: boolean; today: string; onStaffWanted: () => void; staff: ReturnType<typeof useTaskStaff>['staff'] }) {
  const { chooseFields, choosePeople, problem, task } = useTaskCard(saved)
  const closed = isTaskClosed(task.status)
  return (
    <li>
      <div className={`${LAYOUT_STYLES.row} ${current ? STYLES.rowCurrent : STYLES.row}`} data-kr-element="entry-task" data-kr-task={task.id}>
        <span aria-hidden="true" className={last ? STYLES.wireLast : STYLES.wire} />
        <input
          aria-label={closed ? `Reopen ${taskDisplayId(task)}` : `Complete ${taskDisplayId(task)}`}
          checked={closed}
          className={`${LAYOUT_STYLES.check} ${STYLES.check}`}
          data-kr-action="complete-task"
          disabled={!canWrite}
          title={closed ? 'Reopen this task' : 'Mark this task completed'}
          type="checkbox"
          onChange={(event) => chooseFields({ status: event.target.checked ? 'completed' : 'open' })}
        />
        {current ? (
          <span className={`${LAYOUT_STYLES.title} truncate`} title="This task">
            {task.title}
          </span>
        ) : (
          <button className={`${LAYOUT_STYLES.title} ${closed ? STYLES.titleDone : STYLES.title}`} data-kr-action="open-entry-task" title={`${task.title} · ${taskDisplayId(task)}: click to open`} type="button" onClick={(event) => openKRCode({ kind: 'task', code: task.id }, { from: event.currentTarget })}>
            {task.title}
          </button>
        )}
        <TaskDueCell canWrite={canWrite} task={task} today={today} onChange={(dueDate) => chooseFields({ dueDate })} />
        <TaskPriorityCell canWrite={canWrite} task={task} onChange={(priority) => chooseFields({ priority })} />
        <TaskPeopleCell canWrite={canWrite} staff={staff} task={task} onChange={choosePeople} onOpen={onStaffWanted} />
      </div>
      {problem ? (
        <p className={`${LAYOUT_STYLES.problem} ${STYLES.problem}`} role="alert">
          {problem}
        </p>
      ) : null}
    </li>
  )
}

/** The box a new task's title is typed in. */
function NewEntryTask({ onDirtyChange, onEnd, wsid }: { wsid: string; onEnd: () => void; onDirtyChange?: (dirty: boolean) => void }) {
  const [title, setTitle] = useState('')
  const [saving, setSaving] = useState(false)
  const [problem, setProblem] = useState('')
  const box = useRef<HTMLInputElement>(null)
  const dirty = title.trim() !== ''
  useReportUnsavedChanges(`entry-task-new-${wsid}`, dirty)
  useEffect(() => {
    onDirtyChange?.(dirty)
    // Told about the words, not about the parent's new function.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dirty])
  useEffect(() => () => onDirtyChange?.(false), []) // eslint-disable-line react-hooks/exhaustive-deps
  // Again after a save, for the next one (a disabled box loses the keyboard).
  useEffect(() => {
    if (!saving) box.current?.focus()
  }, [saving])

  async function save(): Promise<void> {
    if (!dirty || saving) return
    setSaving(true)
    setProblem('')
    try {
      // With nobody named, the person's Task Settings decide (D20).
      const { task } = await createTask({ title: title.trim(), workstreamWsid: wsid })
      L(`[ENTRY_TASKS:146] created taskId=${task.id} wsid=${wsid}`)
      setTitle('')
    } catch (caught) {
      L(`[ENTRY_TASKS:149] not created wsid=${wsid}`)
      setProblem(caught instanceof Error && caught.message ? caught.message : 'The task was not saved.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <span className={LAYOUT_STYLES.add}>
        <input
          aria-label="New task on this entry"
          className={`${LAYOUT_STYLES.input} ${STYLES.input}`}
          data-kr-element="entry-task-new"
          disabled={saving}
          maxLength={300}
          placeholder="Enter Task details (Enter saves)"
          ref={box}
          value={title}
          onBlur={() => {
            if (!dirty && !saving) onEnd()
          }}
          onChange={(event) => setTitle(event.target.value)}
          onKeyDown={(event) => {
            // The box's own keys: not the row's, the panel's or the dialog's.
            event.stopPropagation()
            if (event.key === 'Enter') {
              event.preventDefault()
              void save()
            }
            if (event.key === 'Escape') {
              event.preventDefault()
              onEnd()
            }
          }}
        />
        {saving ? <RainbowBusySpinner ariaLabel="Saving the task" busy size={12} /> : null}
        <button className={`${LAYOUT_STYLES.save} ${STYLES.save} ${dirty ? '' : LAYOUT_STYLES.hidden}`} data-kr-action="add-entry-task" disabled={saving} type="button" onClick={() => void save()}>
          Add
        </button>
      </span>
      {problem ? (
        <p className={`${LAYOUT_STYLES.problem} ${STYLES.problem}`} role="alert">
          {problem}
        </p>
      ) : null}
    </>
  )
}

/** Draws the entry's tasks on their line; nothing when it has none and none is being added. */
export default function EntryTasks({ adding = false, canWrite, currentId, onAddingEnd, onDirtyChange, showAdd = false, tasks, today = localToday(), tone = 'dark', wsid }: EntryTasksProps) {
  const { staff, want } = useTaskStaff()
  const [ownAdding, setOwnAdding] = useState(false)
  const [showDone, setShowDone] = useState(false)
  // Tasks seen open here stay in view when they are finished.
  const seenOpen = useRef(new Set<string>())
  for (const task of tasks ?? []) if (!isTaskClosed(task.status)) seenOpen.current.add(task.id)
  if (!tasks) return null
  const open = canWrite && (adding || ownAdding)
  const shown = tasks.filter((task) => showDone || task.id === currentId || !isTaskClosed(task.status) || seenOpen.current.has(task.id))
  const folded = tasks.length - shown.length
  const foot = open || folded > 0 || (canWrite && showAdd)
  if (!shown.length && !foot) return null
  return (
    <div
      className={tone === 'dark' ? workDark.scope : undefined}
      data-kr-element="entry-tasks"
      // Nothing pressed in here is a press on the entry's row.
      onClick={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
    >
      <div className={tone === 'dark' ? `${workDark.dark} bg-transparent` : undefined}>
        <ul aria-label="Tasks on this entry" className={`${LAYOUT_STYLES.list} ${STYLES.list}`}>
          {shown.map((task, index) => (
            <EntryTaskRow canWrite={canWrite} current={task.id === currentId} key={task.id} last={index === shown.length - 1 && !foot} staff={staff} task={task} today={today} onStaffWanted={want} />
          ))}
          {foot ? (
            <li className={LAYOUT_STYLES.foot}>
              <span aria-hidden="true" className={STYLES.wireLast} />
              {open ? (
                <NewEntryTask
                  wsid={wsid}
                  onDirtyChange={onDirtyChange}
                  onEnd={() => {
                    setOwnAdding(false)
                    onAddingEnd?.()
                  }}
                />
              ) : (
                <span className={LAYOUT_STYLES.footWords}>
                  {canWrite && showAdd ? (
                    <button className={`${LAYOUT_STYLES.quiet} ${STYLES.quiet}`} data-kr-action="new-entry-task" title="Add a task to this entry" type="button" onClick={() => setOwnAdding(true)}>
                      + Task
                    </button>
                  ) : null}
                  {folded > 0 ? (
                    <button className={`${LAYOUT_STYLES.quiet} ${STYLES.quiet}`} data-kr-action="show-done-tasks" title="Show the finished tasks" type="button" onClick={() => setShowDone(true)}>
                      {folded} done
                    </button>
                  ) : null}
                </span>
              )}
            </li>
          ) : null}
        </ul>
      </div>
    </div>
  )
}
