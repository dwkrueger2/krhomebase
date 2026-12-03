'use client'
// file: apps/web/features/communications/components/WorkstreamTaskStrip.client.tsx
/**
 * The new tasks written with a WorkStream entry (web patch 630, stage 3 of the Tasks revamp, the requester, Dec 2, 2026),
 * one thin row each under the editor while Task is one of the types: title (blank: the entry's), due date, priority and
 * people. Enter in a title adds a row; a row's × takes it away. It replaces the "Assignees" menu of one task.
 *
 * The parent owns the rows and sends them with the entry (`newTaskInputs`). The cells are the task row's own
 * (`TaskRowEditors`), given a task that does not exist yet. Always dark.
 */

import type { Task, WorkstreamAssignee } from '@krhomebase/contracts'
import { useEffect, useMemo, useRef } from 'react'
import KRHomebaseIcon from '@/components/ui/KRHomebaseIcon.client'
import workDark from '@/components/ui/WorkDark.module.css'
import { TaskDueCell, TaskPeopleCell, TaskPriorityCell } from '@/features/tasks/components/TaskRowEditors.client'
import { newTaskRow, type NewTaskRow } from '@/features/tasks/entryTasks'
import { localToday } from '@/features/tasks/taskRows'

/** The most tasks one entry is saved with (the contract's `WORKSTREAM_MAX_NEW_TASKS`). */
const MAX_ROWS = 20

const STYLES = {
  strip: 'rounded-[3px] border border-(--kr-theme-line) text-[12px] text-(color:--kr-theme-text)',
  label: 'text-[10.5px] font-[800] uppercase tracking-[0.04em] text-(color:--kr-theme-text-muted)',
  input: 'h-[22px] w-full min-w-0 rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) text-[12px] text-(color:--kr-theme-text) outline-none placeholder:text-(color:--kr-theme-text-muted) focus:border-(--kr-theme-accent) disabled:opacity-60',
  quiet: 'cursor-pointer rounded-[2px] border-0 bg-transparent text-[11px] font-[700] text-(color:--kr-theme-text-muted) hover:text-(color:--kr-theme-accent) focus-visible:outline-2 focus-visible:outline-(--kr-theme-accent) disabled:opacity-50',
  icon: 'size-[10px]',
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
  strip: 'mt-[4px] px-[6px] py-[4px] gap-[2px] grid',
  head: 'gap-[6px] flex items-center justify-between',
  row: 'gap-x-[4px] grid min-h-[24px] grid-cols-[minmax(0,1fr)_66px_54px_minmax(40px,90px)_16px] items-center',
  input: 'px-[5px]',
  quiet: 'p-0',
} as const

export interface WorkstreamTaskStripProps {
  rows: readonly NewTaskRow[]
  onChange: (rows: NewTaskRow[]) => void
  /** The staff, as the editor has them ("SAM1 - Sam Staff"). */
  assigneeOptions: ReadonlyArray<{ id: string; label: string }>
  /** Who a new row is for. */
  defaultAssigneeIds: readonly string[]
  disabled?: boolean
}

/** A task's fields for the cells, before there is a task. */
function rowAsTask(row: NewTaskRow, staff: readonly WorkstreamAssignee[]): Task {
  return {
    id: 'new',
    title: row.title,
    status: 'open',
    priority: row.priority,
    dueDate: row.dueDate,
    assignees: row.assigneeUserIds.map((userId) => {
      const person = staff.find((user) => user.id === userId)
      return { userId, label: person?.displayName ?? 'Staff', staffCode: person?.staffCode ?? null }
    }),
  } as unknown as Task
}

/** Draws the rows. */
export default function WorkstreamTaskStrip({ assigneeOptions, defaultAssigneeIds, disabled = false, onChange, rows }: WorkstreamTaskStripProps) {
  const today = localToday()
  const root = useRef<HTMLDivElement>(null)
  const focusKey = useRef<number | null>(null)
  const staff = useMemo<WorkstreamAssignee[]>(
    () =>
      assigneeOptions.map((option) => {
        const [code, ...name] = option.label.split(' - ')
        return { id: option.id, label: option.label, displayName: name.length ? name.join(' - ') : option.label, staffCode: name.length ? code! : null }
      }),
    [assigneeOptions],
  )

  // The keyboard goes to a row just added.
  useEffect(() => {
    if (focusKey.current === null) return
    root.current?.querySelector<HTMLInputElement>(`[data-kr-task-row="${focusKey.current}"] input`)?.focus()
    focusKey.current = null
  }, [rows])

  const change = (key: number, fields: Partial<NewTaskRow>): void => onChange(rows.map((row) => (row.key === key ? { ...row, ...fields } : row)))
  function add(): void {
    if (rows.length >= MAX_ROWS) return
    const row = newTaskRow({ assigneeUserIds: [...(rows.at(-1)?.assigneeUserIds ?? defaultAssigneeIds)], dueDate: rows.at(-1)?.dueDate ?? null })
    focusKey.current = row.key
    onChange([...rows, row])
  }

  return (
    <div className={workDark.scope} ref={root}>
      <div className={`${LAYOUT_STYLES.strip} ${STYLES.strip} ${workDark.dark}`} data-kr-element="workstream-task-strip" role="group" aria-label="Tasks of this entry">
        {/* What these rows are, and + Task */}
        <div className={LAYOUT_STYLES.head}>
          <span className={STYLES.label}>{rows.length === 1 ? 'Task' : `${rows.length} tasks`}</span>
          <button className={`${LAYOUT_STYLES.quiet} ${STYLES.quiet}`} data-kr-action="add-strip-task" disabled={disabled || rows.length >= MAX_ROWS} title="Add another task (Enter in a title)" type="button" onClick={add}>
            + Task
          </button>
        </div>
        {rows.map((row) => {
          const task = rowAsTask(row, staff)
          return (
            <div className={LAYOUT_STYLES.row} data-kr-element="workstream-task-strip-row" data-kr-task-row={row.key} key={row.key}>
              <input
                aria-label="Task title"
                className={`${LAYOUT_STYLES.input} ${STYLES.input}`}
                disabled={disabled}
                maxLength={300}
                placeholder="What is to be done (blank: the entry's title)"
                value={row.title}
                onChange={(event) => change(row.key, { title: event.target.value })}
                onKeyDown={(event) => {
                  if (event.key !== 'Enter' || event.ctrlKey || event.metaKey) return
                  event.preventDefault()
                  if (row.title.trim()) add()
                }}
              />
              <TaskDueCell canWrite={!disabled} task={task} today={today} onChange={(dueDate) => change(row.key, { dueDate })} />
              <TaskPriorityCell canWrite={!disabled} task={task} onChange={(priority) => change(row.key, { priority })} />
              <TaskPeopleCell canWrite={!disabled} staff={staff} task={task} onChange={(people) => change(row.key, { assigneeUserIds: people.map((person) => person.userId) })} onOpen={() => undefined} />
              {rows.length > 1 ? (
                <button aria-label={`Take away the task ${row.title}`} className={`${LAYOUT_STYLES.quiet} ${STYLES.quiet}`} data-kr-action="remove-strip-task" disabled={disabled} title="Take this task away" type="button" onClick={() => onChange(rows.filter((other) => other.key !== row.key))}>
                  <KRHomebaseIcon className={STYLES.icon} name="close" />
                </button>
              ) : null}
            </div>
          )
        })}
      </div>
    </div>
  )
}
