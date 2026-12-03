// file: apps/web/features/tasks/entryTasks.ts
/**
 * Tasks on their WorkStream entry (web patch 630, stage 3 of the Tasks revamp, the requester, Dec 2, 2026), pure: how a
 * saved task changes the entry on show and the entry's other tasks, so no screen asks the API again; and the new tasks
 * written with an entry (the rows under the editor).
 */

import type { Task, WorkstreamActivity, WorkstreamTaskInput } from '@krhomebase/contracts'

type TaskOwner = Pick<Task, 'clientId' | 'clientNumber' | 'clientDisplayName' | 'matterId' | 'matterNumber' | 'matterTitle'>

function ownerOf(task: Task): TaskOwner {
  return { clientId: task.clientId, clientNumber: task.clientNumber, clientDisplayName: task.clientDisplayName, matterId: task.matterId, matterNumber: task.matterNumber, matterTitle: task.matterTitle }
}

/** The entry after one task was saved: its task added, changed or taken off. The same entry when it is not touched. */
export function withTaskChange(activity: WorkstreamActivity, task: Task): WorkstreamActivity {
  // An older server sends no tasks: nothing to keep up.
  if (!activity.tasks) return activity
  const before = activity.tasks.find((known) => known.id === task.id)
  const here = task.entry?.wsid === activity.wsid
  if (!here && !before) return activity
  const list = here ? (before ? activity.tasks.map((known) => (known.id === task.id ? task : known)) : [...activity.tasks, task]) : activity.tasks.filter((known) => known.id !== task.id)
  // An entry goes to another client with its tasks; a lead's entry stays where it is.
  const moved = here && !activity.leadId && task.clientId !== null && (task.clientId !== activity.clientId || task.matterId !== activity.matterId)
  const owner = moved ? ownerOf(task) : null
  const tasks = list.map((known) => ({ ...known, ...(owner ?? {}), entry: known.entry ? { ...known.entry, taskCount: list.length } : known.entry }))
  return {
    ...activity,
    ...(owner ?? {}),
    // An entry and its only task with the same title are renamed together.
    title: before && activity.tasks.length === 1 && here && activity.title === before.title ? task.title : activity.title,
    subgroups: here && !activity.subgroups.includes('Tasks') ? [...activity.subgroups, 'Tasks'] : activity.subgroups,
    taskId: tasks[0]?.id ?? null,
    tasks,
  }
}

/** Another task of the same entry after one was saved: its client and matter, and how many tasks the entry has. */
export function withSiblingChange(task: Task, saved: Task): Task {
  if (task.id === saved.id || !task.entry || task.entry.wsid !== saved.entry?.wsid) return task
  if (task.entry.taskCount === saved.entry.taskCount && task.clientId === saved.clientId && task.matterId === saved.matterId) return task
  return { ...task, ...ownerOf(saved), entry: saved.entry }
}

/** One new task, as it is typed under the editor. */
export interface NewTaskRow {
  key: number
  title: string
  /** `YYYY-MM-DD`, or null. */
  dueDate: string | null
  priority: Task['priority']
  assigneeUserIds: string[]
}

/** What a kept draft holds of one row. */
export type NewTaskDraft = Omit<NewTaskRow, 'key'>

let nextKey = 1

/** A blank row for these people, or a kept one. */
export function newTaskRow(start: Partial<NewTaskDraft> = {}): NewTaskRow {
  const key = nextKey
  nextKey += 1
  return { key, title: '', dueDate: null, priority: 'normal', assigneeUserIds: [], ...start }
}

/** The rows as the API takes them; a blank title is the entry's. */
export function newTaskInputs(rows: readonly NewTaskRow[]): WorkstreamTaskInput[] {
  return rows.map((row) => ({
    ...(row.title.trim() ? { title: row.title.trim() } : {}),
    ...(row.dueDate ? { dueDate: row.dueDate } : {}),
    priority: row.priority,
    assigneeUserIds: [...row.assigneeUserIds],
  }))
}

/** What makes rows different from each other, without their keys. */
export function newTaskRowsKey(rows: readonly NewTaskRow[]): string {
  return JSON.stringify(rows.map((row) => [row.title.trim(), row.dueDate, row.priority, row.assigneeUserIds]))
}

/** "1/3": how many of an entry's tasks are done. */
export function taskCountLabel(tasks: readonly Task[]): string {
  return `${tasks.filter((task) => task.status === 'completed' || task.status === 'cancelled').length}/${tasks.length}`
}
