'use client'
// file: apps/web/features/tasks/components/TaskRow.client.tsx
/**
 * One task row (web patch 626, the requester, Dec 2, 2026), in WorkStream's dark look: a check box that finishes the task,
 * the due date, title, client and matter, priority, status and people. The due date, priority, status and people
 * change in the row (`TaskRowEditors`); the client and matter are links to the record panel. The task's ID is on its card and in the row's tip, not in
 * a column (web patch 627, the requester); the search still finds it.
 *
 * A click (or Enter) opens the task's card beside the list, where it is changed (web patch 629). A finished task is struck
 * through. An expanded row shows the description under the title and every person by name.
 */

import type { Task, WorkstreamAssignee } from '@krhomebase/contracts'
import type { ReactNode } from 'react'
import KRCodeLink from '@/components/ui/KRCodeLink.client'
import KRCodeText from '@/components/ui/KRCodeText.client'
import KRHomebaseIcon from '@/components/ui/KRHomebaseIcon.client'
import { assigneesFullLabel, isTaskClosed, taskClientMatterNumber, taskDisplayId, taskLeadLabel } from '../taskRows'
import type { TaskRowChange } from '../useTaskList.client'
import { TaskDueCell, TaskPeopleCell, TaskPriorityCell, TaskStatusCell } from './TaskRowEditors.client'

const STYLES = {
  shell: 'border-b border-(--kr-theme-line) bg-(--kr-theme-shell-surface) hover:bg-(--kr-theme-muted-surface)',
  shellSelected: 'border-b border-(--kr-theme-line) bg-(--kr-theme-table-row-selected)',
  row: 'min-h-[20px] w-full cursor-pointer text-left text-[12px] leading-tight text-(color:--kr-theme-text) outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-(--kr-theme-accent)',
  check: 'size-[14px] cursor-pointer disabled:cursor-default',
  title: 'font-[700] text-(color:--kr-theme-accent)',
  titleDone: 'text-(color:--kr-theme-text-muted) line-through',
  cut: 'min-w-0 truncate',
  small: 'text-[10.5px] text-(color:--kr-theme-text-muted)',
  expandedText: 'text-[11px] leading-[1.3] whitespace-pre-line [overflow-wrap:anywhere] text-(color:--kr-theme-text-muted)',
  toggle: 'cursor-pointer border-0 border-l border-(--kr-theme-line) bg-transparent text-(color:--kr-theme-text) hover:bg-(--kr-theme-table-row-selected)',
  // b1: ' border-red-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b2: ' border-blue-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b3: ' border-green-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b4: ' border-purple-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
} as const

// const b1 = STYLES.b1
// const b2 = STYLES.b2
// const b3 = STYLES.b3
// const b4 = STYLES.b4

/** One column template for the heading and every row: check, Due, Title, Client / matter, Priority, Status, People. */
export const TASK_COLUMNS = 'px-[4px] gap-x-[4px] grid grid-cols-[18px_66px_minmax(120px,1fr)_minmax(84px,170px)_52px_72px_minmax(44px,84px)] items-center'
/** A row and its chevron (the heading keeps the same 20px column empty). */
export const TASK_ROW_SHELL = 'grid grid-cols-[minmax(0,1fr)_20px] items-stretch'

const LAYOUT_STYLES = {
  rowExpanded: 'items-start py-[2px]',
  check: 'm-0',
  title: 'gap-[2px] grid min-w-0',
  client: 'gap-[3px] flex min-w-0 items-baseline',
  toggle: 'p-0 grid place-items-center',
  chevron: 'size-[12px]',
} as const

/** A cell whose presses are its own, not the row's. */
function OwnCell({ children }: { children: ReactNode }) {
  return (
    <span className={STYLES.cut} role="cell" onClick={(event) => event.stopPropagation()}>
      {children}
    </span>
  )
}

export interface TaskRowProps {
  task: Task
  today: string
  canWrite: boolean
  /** The record panel shows this task. */
  selected: boolean
  expanded: boolean
  staff: readonly WorkstreamAssignee[]
  /** The staff list is wanted (its pop-up opens). */
  onStaffWanted: () => void
  /** A click: open the task's card; the row is where it opens from. */
  onSelect: (task: Task, row: Element) => void
  onToggle: (task: Task) => void
  onChangeFields: (task: Task, fields: TaskRowChange) => void
  onChangePeople: (task: Task, people: Task['assignees']) => void
}

/** Draws one task. */
export default function TaskRow({ canWrite, expanded, onChangeFields, onChangePeople, onSelect, onStaffWanted, onToggle, selected, staff, task, today }: TaskRowProps) {
  const closed = isTaskClosed(task.status)
  const leadLabel = taskLeadLabel(task)
  return (
    <div aria-selected={selected} className={`${TASK_ROW_SHELL} ${selected ? STYLES.shellSelected : STYLES.shell}`} data-kr-element="tasks-ledger-row-shell" data-kr-presentation={expanded ? 'Expanded' : 'SingleLine'} role="row">
      <div
        aria-label={`${taskDisplayId(task)}: ${task.title}`}
        className={`${TASK_COLUMNS} ${expanded ? LAYOUT_STYLES.rowExpanded : ''} ${STYLES.row}`}
        data-kr-element="tasks-ledger-row"
        tabIndex={0}
        title={`${taskDisplayId(task)}: click to open`}
        onClick={(event) => onSelect(task, event.currentTarget)}
        onKeyDown={(event) => {
          // Enter and Space on the row itself, not on something inside it.
          if (event.target !== event.currentTarget || (event.key !== 'Enter' && event.key !== ' ')) return
          event.preventDefault()
          onSelect(task, event.currentTarget)
        }}
      >
        {/* Finish the task, or reopen it */}
        <OwnCell>
          <input
            aria-label={closed ? `Reopen ${taskDisplayId(task)}` : `Complete ${taskDisplayId(task)}`}
            checked={closed}
            className={`${LAYOUT_STYLES.check} ${STYLES.check}`}
            data-kr-action="complete-task"
            disabled={!canWrite}
            title={closed ? 'Reopen this task' : 'Mark this task completed'}
            type="checkbox"
            onChange={(event) => onChangeFields(task, { status: event.target.checked ? 'completed' : 'open' })}
          />
        </OwnCell>
        <OwnCell>
          <TaskDueCell canWrite={canWrite} task={task} today={today} onChange={(dueDate) => onChangeFields(task, { dueDate })} />
        </OwnCell>
        {/* Title, with the description and the people by name when expanded */}
        {expanded ? (
          <span className={LAYOUT_STYLES.title} role="cell">
            <span className={closed ? STYLES.titleDone : STYLES.title}>{task.title}</span>
            {task.description ? (
              <span className={STYLES.expandedText}>
                <KRCodeText text={task.description} />
              </span>
            ) : null}
            <span className={STYLES.expandedText}>{assigneesFullLabel(task)}</span>
          </span>
        ) : (
          <span className={`${STYLES.cut} ${closed ? STYLES.titleDone : STYLES.title}`} role="cell" title={task.title}>
            {task.title}
          </span>
        )}
        {/* Client and matter */}
        <span className={`${STYLES.cut} ${LAYOUT_STYLES.client} ${STYLES.small}`} role="cell" title={[task.matterNumber ?? task.clientNumber, task.clientDisplayName, task.matterTitle].filter(Boolean).join(' · ') || taskLeadLabel(task) || 'Firm task'}>
          <span>
            {task.matterId && task.matterNumber ? (
              <KRCodeLink clientId={task.clientId} code={task.matterId} kind="matter" title={`Open Matter ${task.matterNumber}`}>
                {task.matterNumber}
              </KRCodeLink>
            ) : task.clientId ? (
              <KRCodeLink code={task.clientId} kind="client" title={`Open Client ${task.clientNumber ?? ''}`}>
                {taskClientMatterNumber(task)}
              </KRCodeLink>
            ) : leadLabel ? (
              <KRCodeLink code={task.entry!.leadId!} kind="lead" title={`Open Lead ${leadLabel}`}>
                {taskClientMatterNumber(task)}
              </KRCodeLink>
            ) : (
              taskClientMatterNumber(task)
            )}
          </span>
          {leadLabel && task.entry?.leadName ? <span className={STYLES.cut}>{task.entry.leadName}</span> : null}
          {task.clientId && task.clientDisplayName ? (
            <span className={STYLES.cut}>
              <KRCodeLink code={task.clientId} kind="client" title={`Open Client ${task.clientNumber ?? ''} ${task.clientDisplayName}`}>
                {task.clientDisplayName}
              </KRCodeLink>
            </span>
          ) : null}
        </span>
        <OwnCell>
          <TaskPriorityCell canWrite={canWrite} task={task} onChange={(priority) => onChangeFields(task, { priority })} />
        </OwnCell>
        <OwnCell>
          <TaskStatusCell canWrite={canWrite} task={task} onChange={(status) => onChangeFields(task, { status })} />
        </OwnCell>
        <OwnCell>
          <TaskPeopleCell canWrite={canWrite} staff={staff} task={task} onChange={(people) => onChangePeople(task, people)} onOpen={onStaffWanted} />
        </OwnCell>
      </div>
      {/* Expands or folds only this row */}
      <button aria-label={expanded ? `Collapse ${taskDisplayId(task)}` : `Expand ${taskDisplayId(task)}`} className={`${LAYOUT_STYLES.toggle} ${STYLES.toggle}`} data-kr-element="tasks-ledger-row-toggle" title={expanded ? 'Collapse task row' : 'Expand task row'} type="button" onClick={() => onToggle(task)}>
        <KRHomebaseIcon className={`${LAYOUT_STYLES.chevron} ${expanded ? 'rotate-180' : ''}`} name="chevron" />
      </button>
    </div>
  )
}
