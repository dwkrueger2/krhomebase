'use client'
// file: apps/web/features/tasks/components/TaskRowEditors.client.tsx
/**
 * The cells of a task row that change the task in place (web patch 626, the requester, Dec 2, 2026): status and priority
 * (the browser's own lists), the due date (Today, Tomorrow, Next week, No date, or a typed date) and the people (tick
 * boxes). Each choice is saved at once; `useTaskList` shows it first and puts it back if the API refuses it. A reader gets
 * plain text.
 *
 * The task's card uses the same cells and the same list of people (web patch 629).
 */

import { TASK_PRIORITIES, TASK_STATUSES, type Task, type WorkstreamAssignee } from '@krhomebase/contracts'
import { useEffect, useRef, useState } from 'react'
import { dueChoices, isWholeDate, shortDue } from '../taskGroups'
import { assigneesFullLabel, assigneesShortLabel, taskDisplayId, taskDueInfo, taskPriorityLabel, taskStatusLabel } from '../taskRows'
import TaskRowPopover from './TaskRowPopover.client'

const STYLES = {
  // A cell that can be changed: plain until pointed at, so the rows stay quiet.
  field: 'px-[2px] h-[18px] w-full min-w-0 appearance-none truncate rounded-[2px] border border-transparent bg-transparent text-left text-[11.5px] leading-tight cursor-pointer hover:border-(--kr-theme-text-muted) hover:bg-(--kr-theme-muted-surface) focus-visible:outline-2 focus-visible:outline-(--kr-theme-accent)',
  option: 'bg-(--kr-theme-muted-surface) text-(color:--kr-theme-text)',
  plain: 'text-(color:--kr-theme-text)',
  muted: 'text-(color:--kr-theme-text-muted)',
  strong: 'font-[700] text-(color:--kr-theme-text)',
  accent: 'font-[700] text-(color:--kr-theme-accent)',
  alert: 'font-[700] text-(color:--kr-theme-danger)',
  orange: 'font-[700] text-(color:--kr-theme-orange)',
  figures: 'tabular-nums',
  choice: 'min-h-[22px] px-[6px] py-[1px] cursor-pointer rounded-[2px] border-0 bg-transparent text-left text-[12px] text-(color:--kr-theme-text) hover:bg-(--kr-theme-table-row-selected) focus-visible:outline-2 focus-visible:outline-(--kr-theme-accent)',
  choiceOn: 'font-[800] text-(color:--kr-theme-accent)',
  date: 'h-[24px] px-[4px] rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) text-[12px] text-(color:--kr-theme-text)',
  check: 'size-[13px] shrink-0 cursor-pointer',
  person: 'cursor-pointer text-[12px] text-(color:--kr-theme-text) hover:bg-(--kr-theme-table-row-selected)',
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
  choices: 'gap-[1px] grid',
  person: 'px-[4px] min-h-[22px] gap-[5px] flex items-center',
} as const

/** How long a typed date waits before it is saved, so a half typed one is not. */
const TYPED_DATE_MS = 900

/** The status cell's color. */
function statusTone(status: Task['status']): string {
  return status === 'in_progress' ? STYLES.accent : status === 'waiting' ? STYLES.strong : status === 'open' ? STYLES.plain : STYLES.muted
}

/** The priority cell's color. */
function priorityTone(priority: Task['priority']): string {
  return priority === 'urgent' ? STYLES.orange : priority === 'high' ? STYLES.strong : STYLES.muted
}

interface CellProps {
  task: Task
  canWrite: boolean
}

/** Status, changed in the row. */
export function TaskStatusCell({ canWrite, onChange, task }: CellProps & { onChange: (status: Task['status']) => void }) {
  const label = taskStatusLabel(task.status)
  if (!canWrite) return <span className={statusTone(task.status)}>{label}</span>
  return (
    <select aria-label={`Status of ${taskDisplayId(task)}`} className={`${STYLES.field} ${statusTone(task.status)}`} data-kr-element="task-row-status" title={`${label}: press to change`} value={task.status} onChange={(event) => onChange(event.target.value as Task['status'])}>
      {TASK_STATUSES.map((status) => (
        <option className={STYLES.option} key={status} value={status}>
          {taskStatusLabel(status)}
        </option>
      ))}
    </select>
  )
}

/** Priority, changed in the row. */
export function TaskPriorityCell({ canWrite, onChange, task }: CellProps & { onChange: (priority: Task['priority']) => void }) {
  const label = taskPriorityLabel(task.priority)
  if (!canWrite) return <span className={priorityTone(task.priority)}>{label}</span>
  return (
    <select aria-label={`Priority of ${taskDisplayId(task)}`} className={`${STYLES.field} ${priorityTone(task.priority)}`} data-kr-element="task-row-priority" title={`${label}: press to change`} value={task.priority} onChange={(event) => onChange(event.target.value as Task['priority'])}>
      {TASK_PRIORITIES.map((priority) => (
        <option className={STYLES.option} key={priority} value={priority}>
          {taskPriorityLabel(priority)}
        </option>
      ))}
    </select>
  )
}

/** The due date, with its quick choices. */
export function TaskDueCell({ canWrite, full = false, onChange, task, today }: CellProps & { /** The whole date, "(overdue)" with it (the card). */ full?: boolean; today: string; onChange: (dueDate: string | null) => void }) {
  const button = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const [typed, setTyped] = useState('')
  const timer = useRef(0)
  useEffect(() => () => window.clearTimeout(timer.current), [])
  const due = taskDueInfo(task, today)
  const tone = due.overdue ? STYLES.alert : task.dueDate ? STYLES.plain : STYLES.muted
  const words = full ? (due.overdue ? `${due.label} (overdue)` : due.label) : shortDue(task.dueDate, today) || '—'
  const title = due.overdue ? `Overdue: due ${due.label}` : due.label
  const marker = due.overdue ? 'task-overdue' : undefined
  if (!canWrite) {
    return (
      <span className={`${STYLES.figures} ${tone}`} data-kr-element={marker} title={title}>
        {words}
      </span>
    )
  }
  const choose = (date: string | null): void => {
    window.clearTimeout(timer.current)
    setOpen(false)
    if (date !== task.dueDate) onChange(date)
    button.current?.focus()
  }
  // Leaving with a whole date typed saves it too.
  const close = (): void => {
    window.clearTimeout(timer.current)
    setOpen(false)
    if (isWholeDate(typed) && typed !== task.dueDate) onChange(typed)
  }
  return (
    <>
      <button
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={`Due date of ${taskDisplayId(task)}: ${due.label}`}
        className={`${STYLES.field} ${STYLES.figures} ${tone}`}
        data-kr-action="task-row-due"
        data-kr-element={marker}
        ref={button}
        title={`${title}: press to change`}
        type="button"
        onClick={() => {
          setTyped(task.dueDate ?? '')
          setOpen(!open)
        }}
      >
        {words}
      </button>
      {open && button.current ? (
        <TaskRowPopover anchor={button.current} label={`Due date of ${taskDisplayId(task)}`} marker="task-due-choices" onClose={close}>
          <div className={LAYOUT_STYLES.choices}>
            {dueChoices(today).map((choice) => (
              <button className={`${STYLES.choice} ${choice.date === task.dueDate ? STYLES.choiceOn : ''}`} key={choice.label} type="button" onClick={() => choose(choice.date)}>
                {choice.label} · {shortDue(choice.date, today)}
              </button>
            ))}
            <button className={`${STYLES.choice} ${task.dueDate ? '' : STYLES.choiceOn}`} type="button" onClick={() => choose(null)}>
              No date
            </button>
          </div>
          <input
            aria-label="Another date"
            className={STYLES.date}
            type="date"
            value={typed}
            onChange={(event) => {
              const value = event.target.value
              setTyped(value)
              window.clearTimeout(timer.current)
              if (isWholeDate(value) && value !== task.dueDate) timer.current = window.setTimeout(() => choose(value), TYPED_DATE_MS)
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && isWholeDate(typed)) choose(typed)
            }}
          />
        </TaskRowPopover>
      ) : null}
    </>
  )
}

/** The tick boxes of the people; the first ticked is the main one. */
export function TaskPeopleChoices({ onChange, staff, task }: { task: Task; staff: readonly WorkstreamAssignee[]; onChange: (people: Task['assignees']) => void }) {
  // The staff, and anyone on the task who is no longer on that list.
  const people = [...staff.map((user) => ({ userId: user.id, label: user.displayName, staffCode: user.staffCode })), ...task.assignees.filter((person) => !staff.some((user) => user.id === person.userId))]
  return (
    <>
      {people.map((person) => (
        <label className={`${LAYOUT_STYLES.person} ${STYLES.person}`} key={person.userId}>
          <input
            checked={task.assignees.some((on) => on.userId === person.userId)}
            className={STYLES.check}
            type="checkbox"
            onChange={(event) => {
              const others = task.assignees.filter((on) => on.userId !== person.userId)
              onChange(event.target.checked ? [...others, person] : others)
            }}
          />
          {person.label}
        </label>
      ))}
      {people.length ? null : <span className={STYLES.muted}>Loading...</span>}
    </>
  )
}

/** The people, with their tick boxes; the first ticked is the main one. */
export function TaskPeopleCell({ canWrite, onChange, onOpen, staff, task }: CellProps & { staff: readonly WorkstreamAssignee[]; onOpen: () => void; onChange: (people: Task['assignees']) => void }) {
  const button = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const words = assigneesShortLabel(task)
  if (!canWrite) {
    return (
      <span className={STYLES.muted} title={assigneesFullLabel(task)}>
        {words}
      </span>
    )
  }
  return (
    <>
      <button
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={`People on ${taskDisplayId(task)}: ${assigneesFullLabel(task)}`}
        className={`${STYLES.field} ${task.assignees.length ? STYLES.strong : STYLES.muted}`}
        data-kr-action="task-row-people"
        ref={button}
        title={`${assigneesFullLabel(task)}: press to change`}
        type="button"
        onClick={() => {
          onOpen()
          setOpen(!open)
        }}
      >
        {words}
      </button>
      {open && button.current ? (
        <TaskRowPopover anchor={button.current} label={`People on ${taskDisplayId(task)}`} marker="task-people-choices" onClose={() => setOpen(false)}>
          <TaskPeopleChoices staff={staff} task={task} onChange={onChange} />
        </TaskRowPopover>
      ) : null}
    </>
  )
}
