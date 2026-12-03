// file: apps/web/features/tasks/taskCache.ts
/**
 * Tasks already read in this window (web patch 631, the requester, Dec 2, 2026: "Tasks take a while to load"), in memory
 * only: the open list as it was last read, so the Tasks screen shows at once and is read again behind it; and every task
 * seen, so a card opens filled. Saved tasks are kept current (`taskChanges.ts`). Gone when the page is loaded again.
 */

import type { Task } from '@krhomebase/contracts'
import { onTaskChanged } from './taskChanges'
import { upsertTask } from './taskRows'

export interface CachedTaskList {
  tasks: Task[]
  nextCursor: string | null
  canWrite: boolean
  /** When it was read (`Date.now()`). */
  readAt: number
}

/** A list this young is not read again. */
export const FRESH_MS = 10_000
/** The most single tasks kept. */
const MOST_KNOWN = 2000

let openList: CachedTaskList | null = null
const known = new Map<string, Task>()

/** The open tasks as last read, or null. */
export function cachedOpenTasks(): CachedTaskList | null {
  return openList
}

/** Keeps the open tasks just read. */
export function keepOpenTasks(list: CachedTaskList): void {
  openList = list
}

/** Keeps tasks seen anywhere. */
export function rememberTasks(tasks: readonly Task[]): void {
  if (known.size + tasks.length > MOST_KNOWN) known.clear()
  for (const task of tasks) known.set(task.id, task)
}

/** A task seen before, or null. */
export function knownTask(taskId: string): Task | null {
  return known.get(taskId) ?? null
}

/** Forgets everything (tests). */
export function clearTaskCache(): void {
  openList = null
  known.clear()
}

onTaskChanged((task) => {
  rememberTasks([task])
  if (openList) openList = { ...openList, tasks: upsertTask(openList.tasks, task) }
})
