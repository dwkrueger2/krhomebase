// file: apps/web/features/tasks/taskGroups.ts
/**
 * Pure helpers of the Tasks list (web patch 626, the requester, Dec 2, 2026): the date groups, the order inside a group,
 * the search and filters (worked out in the browser, so they are instant), and the quick due dates. Dates are
 * `YYYY-MM-DD` text in local time; a week is Sunday to Saturday.
 */

import type { Task, TaskPriority } from '@krhomebase/contracts'
import { isTaskClosed, taskOwnerKind, taskPriorityLabel, taskStatusLabel, type TaskOwnerKind } from './taskRows'

/** The groups, in order. `done` is the one group of the Done view. */
export type TaskGroupKey = 'overdue' | 'today' | 'week' | 'later' | 'none' | 'done'

const GROUP_LABELS: Record<TaskGroupKey, string> = { overdue: 'Overdue', today: 'Today', week: 'This week', later: 'Later', none: 'No date', done: 'Done' }
const GROUP_ORDER: readonly TaskGroupKey[] = ['overdue', 'today', 'week', 'later', 'none', 'done']
const PRIORITY_ORDER: Record<TaskPriority, number> = { urgent: 0, high: 1, normal: 2, low: 3 }

export interface TaskGroup {
  key: TaskGroupKey
  label: string
  tasks: Task[]
}

/** A date some days after another. */
export function addDays(day: string, count: number): string {
  const [year, month, date] = day.split('-').map(Number) as [number, number, number]
  return new Date(Date.UTC(year, month - 1, date + count)).toISOString().slice(0, 10)
}

/** The day of the week, 0 for Sunday. */
function weekday(day: string): number {
  const [year, month, date] = day.split('-').map(Number) as [number, number, number]
  return new Date(Date.UTC(year, month - 1, date)).getUTCDay()
}

/** Which group a due date belongs to. */
export function dueGroup(dueDate: string | null, today: string): Exclude<TaskGroupKey, 'done'> {
  if (!dueDate) return 'none'
  if (dueDate < today) return 'overdue'
  if (dueDate === today) return 'today'
  return dueDate <= addDays(today, 6 - weekday(today)) ? 'week' : 'later'
}

/** Earliest due first, then the most urgent, then the newest. */
function byDue(left: Task, right: Task): number {
  return (left.dueDate ?? '9999').localeCompare(right.dueDate ?? '9999') || PRIORITY_ORDER[left.priority] - PRIORITY_ORDER[right.priority] || right.createdAt.localeCompare(left.createdAt)
}

/** Latest finished first. */
function byFinished(left: Task, right: Task): number {
  return (right.completedAt ?? right.updatedAt ?? right.createdAt).localeCompare(left.completedAt ?? left.updatedAt ?? left.createdAt)
}

/** The tasks in their groups; an empty group is left out. `done` puts them all in one, the latest finished first. */
export function groupTasks(tasks: readonly Task[], today: string, done = false): TaskGroup[] {
  if (done) return tasks.length ? [{ key: 'done', label: GROUP_LABELS.done, tasks: [...tasks].sort(byFinished) }] : []
  return GROUP_ORDER.map((key) => ({ key, label: GROUP_LABELS[key], tasks: tasks.filter((task) => dueGroup(task.dueDate, today) === key).sort(byDue) })).filter((group) => group.tasks.length)
}

/** What the list is narrowed to. */
export interface TaskListFilter {
  assigneeUserId: string | null
  clientId: string | null
  /** Only clients' tasks, leads' tasks or firm tasks (web patch 634); all by default. */
  owner?: TaskOwnerKind | null
  /** Words typed in the search; a task must have every one. */
  text: string
}

/** The words of a task the search looks in. */
function searchedWords(task: Task): string {
  return [task.id, task.title, task.description, task.clientNumber, task.clientDisplayName, task.matterNumber, task.matterTitle, task.entry?.lcid, task.entry?.leadName, taskStatusLabel(task.status), taskPriorityLabel(task.priority), task.supervisorLabel, ...task.assignees.flatMap((person) => [person.label, person.staffCode])]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()
}

/** The tasks that fit the filter. */
export function filterTasks(tasks: readonly Task[], filter: TaskListFilter): Task[] {
  const words = filter.text.toLowerCase().replaceAll('#', ' ').split(/\s+/).filter(Boolean)
  return tasks.filter((task) => {
    if (filter.assigneeUserId && !task.assignees.some((person) => person.userId === filter.assigneeUserId)) return false
    if (filter.clientId && task.clientId !== filter.clientId) return false
    if (filter.owner && taskOwnerKind(task) !== filter.owner) return false
    if (!words.length) return true
    const text = searchedWords(task)
    return words.every((word) => text.includes(word))
  })
}

/** The people on these tasks, for the Person list: by name, without `exceptUserId`. */
export function peopleOn(tasks: readonly Task[], exceptUserId: string | null): Array<{ userId: string; label: string }> {
  const people = new Map<string, string>()
  for (const task of tasks) for (const person of task.assignees) if (person.userId !== exceptUserId) people.set(person.userId, person.label)
  return [...people].map(([userId, label]) => ({ userId, label })).sort((left, right) => left.label.localeCompare(right.label))
}

/** The quick due dates: today, tomorrow, next Monday. */
export function dueChoices(today: string): Array<{ label: string; date: string }> {
  return [
    { label: 'Today', date: today },
    { label: 'Tomorrow', date: addDays(today, 1) },
    { label: 'Next week', date: addDays(today, ((8 - weekday(today)) % 7) || 7) },
  ]
}

/** A whole typed date worth saving (a year being typed, like 0002, is not). */
export function isWholeDate(value: string): boolean {
  return /^[2]\d{3}-\d{2}-\d{2}$/.test(value)
}

/** "Wed 12/2" for a due date of this year, "12/2/2027" for another, "" for none. */
export function shortDue(dueDate: string | null, today: string): string {
  if (!dueDate) return ''
  const [year, month, date] = dueDate.split('-').map(Number) as [number, number, number]
  if (!year || !month || !date) return dueDate
  return dueDate.slice(0, 4) === today.slice(0, 4) ? `${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][weekday(dueDate)]} ${month}/${date}` : `${month}/${date}/${year}`
}

/** Whether a status change finishes or reopens a task, so its row stays a moment for Undo. */
export function crossesDone(from: Task['status'], to: Task['status']): boolean {
  return isTaskClosed(from) !== isTaskClosed(to)
}
