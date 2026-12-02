'use client'
// file: apps/web/features/tasks/components/TaskLedger.client.tsx
/**
 * The task rows of the Tasks screen (plan 10, stage 5; rebuilt Dec 2, 2026, web patch 626, the requester): a heading row,
 * then the tasks under Overdue, Today, This week, Later and No date (`groupTasks`), or one Done group; then the D10 line
 * and "Load more tasks" while more tasks exist than were read. Loading shows `RainbowBusySpinner`; a failure shows the
 * API's sentence with Try again; an empty list says so.
 *
 * Rows (`TaskRow`) follow the Density Contract's record row, about 20px. Real tasks only; the WorkStream entries stay on
 * the WorkStream screens. The panel (`TasksPanel`) owns the tasks and the changes; this component draws them only.
 *
 * Expand View / Single Line sets every row, and each row's chevron switches only that row (web patch 571).
 */

import type { Task, WorkstreamAssignee } from '@krhomebase/contracts'
import RainbowBusySpinner from '@/components/ui/RainbowBusySpinner.client'
import { groupTasks, type TaskGroupKey } from '../taskGroups'
import { localToday, moreTasksLine, type TaskView } from '../taskRows'
import type { TaskRowChange } from '../useTaskList.client'
import TaskRow, { TASK_COLUMNS, TASK_ROW_SHELL } from './TaskRow.client'

/** Color, type, border, and general-esthetic utilities. */
const STYLES = {
  table: 'rounded-[3px] border border-(--kr-theme-line) bg-(--kr-theme-shell-surface) text-(color:--kr-theme-text)',
  headRow: 'border-b border-(--kr-theme-line) bg-(--kr-theme-muted-surface)',
  headCell: 'overflow-hidden whitespace-nowrap text-left text-[10.5px] font-[700] uppercase tracking-[0.04em] text-(color:--kr-theme-text-muted)',
  group: 'border-b border-(--kr-theme-line) bg-(--kr-theme-card-surface) text-[10.5px] font-[900] uppercase tracking-[0.06em]',
  groupCount: 'font-[700] tabular-nums text-(color:--kr-theme-text-muted)',
  empty: 'text-[12px] text-(color:--kr-theme-text-muted)',
  error: 'text-[12px] font-[600] text-(color:--kr-theme-danger)',
  more: 'border-t border-(--kr-theme-line) bg-(--kr-theme-card-surface) text-[10.5px] text-(color:--kr-theme-text-muted)',
  moreButton: 'min-h-[22px] cursor-pointer rounded-[3px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) text-[11px] font-[700] text-(color:--kr-theme-text) hover:border-(--kr-theme-accent) disabled:cursor-not-allowed disabled:opacity-60',
  // b1: ' border-red-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b2: ' border-blue-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b3: ' border-green-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b4: ' border-purple-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
} as const

// const b1 = STYLES.b1
// const b2 = STYLES.b2
// const b3 = STYLES.b3
// const b4 = STYLES.b4

/** The group headings' colors: one class each. */
const GROUP_TONES: Readonly<Record<TaskGroupKey, string>> = {
  overdue: 'text-(color:--kr-theme-danger)',
  today: 'text-(color:--kr-theme-orange)',
  week: 'text-(color:--kr-theme-accent)',
  later: 'text-(color:--kr-theme-text)',
  none: 'text-(color:--kr-theme-text-muted)',
  done: 'text-(color:--kr-theme-success)',
}

/** Padding, spacing, display, and layout utilities. */
const LAYOUT_STYLES = {
  // The table scrolls sideways inside itself on narrow screens; the page never does.
  viewport: 'min-w-0 overflow-x-auto',
  table: 'min-w-[508px]',
  headCell: 'p-[1px]',
  group: 'px-[6px] py-[1px] gap-[5px] flex min-h-[18px] items-center',
  text: 'm-0',
  status: 'p-[8px] gap-[6px] flex items-center',
  more: 'px-[6px] py-[3px] gap-[6px] flex flex-wrap items-center justify-between',
  moreButton: 'px-[8px] py-[1px] gap-[4px] inline-flex items-center',
} as const

const HEADINGS = ['Due', 'Title', 'Client / matter', 'Priority', 'Status', 'People'] as const

export type TaskPresentation = 'Expanded' | 'SingleLine'

export interface TaskLedgerProps {
  /** The tasks to show, already filtered. */
  tasks: readonly Task[]
  view: TaskView
  canWrite: boolean
  /** The task the ID panel shows, or null. */
  selectedId: string | null
  onSelect: (task: Task, row: Element) => void
  /** Double-click: edit the task (absent when the viewer may not write). */
  onOpen?: (task: Task) => void
  onChangeFields: (task: Task, fields: TaskRowChange) => void
  onChangePeople: (task: Task, people: Task['assignees']) => void
  staff: readonly WorkstreamAssignee[]
  onStaffWanted: () => void
  loading: boolean
  /** The reason the list could not be read, or "". */
  error: string
  onRetry: () => void
  /** The sentence for an empty list (it depends on the filters). */
  emptyMessage: string
  /** How many tasks were read, and whether more exist (D10). */
  readCount: number
  hasMore: boolean
  onLoadMore: () => void
  /** `YYYY-MM-DD`; today by default (tests pass a fixed day). */
  today?: string
  /** Every row's presentation, and the rows switched apart from it by their own chevron. */
  presentation?: TaskPresentation
  presentationOverrides?: Readonly<Record<string, TaskPresentation>>
  onToggleRow: (task: Task) => void
}

/**
 * Renders the groups of task rows with their loading, failure, empty and "more exist" states.
 *
 * @returns The `tasks-ledger` section.
 */
export default function TaskLedger({ canWrite, emptyMessage, error, hasMore, loading, onChangeFields, onChangePeople, onLoadMore, onOpen, onRetry, onSelect, onStaffWanted, onToggleRow, presentation = 'SingleLine', presentationOverrides = {}, readCount, selectedId, staff, tasks, today = localToday(), view }: TaskLedgerProps) {
  const groups = groupTasks(tasks, today, view === 'done')
  const moreLine = moreTasksLine(readCount, hasMore)

  return (
    <section aria-label="Tasks" className={`${LAYOUT_STYLES.viewport} ${STYLES.table}`} data-kr-id="tasks-ledger">
      <div className={LAYOUT_STYLES.table} role="table">
        {/* Heading row: the same column template as every task row. */}
        <div className={`${TASK_ROW_SHELL} ${STYLES.headRow}`} data-kr-element="tasks-ledger-head" role="row">
          <div className={TASK_COLUMNS}>
            <span aria-label="Done" role="columnheader" />
            {HEADINGS.map((heading) => (
              <span className={`${LAYOUT_STYLES.headCell} ${STYLES.headCell}`} key={heading} role="columnheader">
                {heading}
              </span>
            ))}
          </div>
          <span aria-hidden="true" />
        </div>

        {/* A failure is said above what was already read. */}
        {error ? (
          <div className={LAYOUT_STYLES.status} role="alert">
            <p className={`${LAYOUT_STYLES.text} ${STYLES.error}`}>{error}</p>
            <button className={`${LAYOUT_STYLES.moreButton} ${STYLES.moreButton}`} type="button" onClick={onRetry}>
              Try again
            </button>
          </div>
        ) : null}

        {/* The groups, then the loading or empty line. */}
        {groups.map((group) => (
          <div data-kr-element={`tasks-group-${group.key}`} key={group.key} role="rowgroup">
            <div className={`${LAYOUT_STYLES.group} ${STYLES.group} ${GROUP_TONES[group.key]}`} role="row">
              <span role="cell">{group.label}</span>
              <span className={STYLES.groupCount}>{group.tasks.length}</span>
            </div>
            {group.tasks.map((task) => (
              <TaskRow
                canWrite={canWrite}
                expanded={(presentationOverrides[task.id] ?? presentation) === 'Expanded'}
                key={task.id}
                selected={task.id === selectedId}
                staff={staff}
                task={task}
                today={today}
                onChangeFields={onChangeFields}
                onChangePeople={onChangePeople}
                onOpen={onOpen}
                onSelect={onSelect}
                onStaffWanted={onStaffWanted}
                onToggle={onToggleRow}
              />
            ))}
          </div>
        ))}
        {loading ? (
          <div className={LAYOUT_STYLES.status} role="status">
            <RainbowBusySpinner busy hideWhenIdle={false} label="Loading tasks..." size={16} />
          </div>
        ) : !error && !groups.length ? (
          <p className={`${LAYOUT_STYLES.text} ${LAYOUT_STYLES.status} ${STYLES.empty}`}>{emptyMessage}</p>
        ) : null}
      </div>

      {/* D10: say when the list is not complete, and load the next pages on request. */}
      {!loading && !error && moreLine ? (
        <div className={`${LAYOUT_STYLES.more} ${STYLES.more}`} data-kr-element="tasks-ledger-more">
          <span>{moreLine}</span>
          <button className={`${LAYOUT_STYLES.moreButton} ${STYLES.moreButton}`} type="button" onClick={onLoadMore}>
            Load more tasks
          </button>
        </div>
      ) : null}
    </section>
  )
}
