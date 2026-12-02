// file: apps/web/features/tasks/taskChanges.ts
/**
 * Says when a task was saved (web patch 626), so the Tasks list and the open record panel show the same task without loading
 * again. The calls in `api.client.ts` announce; `useTaskList` and `TaskCodeView` listen. In this window only.
 */

import type { Task } from '@krhomebase/contracts'

type TaskListener = (task: Task) => void

const listeners = new Set<TaskListener>()

/** Tells every listener the task as the API answered it. */
export function announceTaskChange(task: Task): void {
  for (const listener of listeners) listener(task)
}

/** Listens; returns the function that ends it. */
export function onTaskChanged(listener: TaskListener): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
