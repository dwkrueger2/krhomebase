'use client'
// file: apps/web/features/tasks/useTaskList.client.ts
/**
 * The Tasks screen's data (web patch 626, the requester, Dec 2, 2026): every open task is read once, a hundred at a time,
 * and the screen filters them in the browser; finished tasks are read when Done is chosen. A change made in a row shows at
 * once, is saved behind it, and is put back with the reason when the API refuses it. Changes to one task are saved one
 * after another, so a later one is never overtaken. A finished (or reopened) task's row stays for a few seconds, for Undo.
 *
 * Saves go to the live database, also under `pnpm dev`.
 */

import { TASK_OPEN_STATUSES, type Task, type TasksData, type TaskStatus, type TaskUpdateBody } from '@krhomebase/contracts'
import { useCallback, useEffect, useRef, useState } from 'react'
import { newsTouches, subscribeChanges } from '@/features/changes/changeFeed.client'
import { L } from '@/lib/KRUtilities'
import { fetchTasks, replaceTaskAssignees, updateTask, type TasksRequest } from './api.client'
import { withSiblingChange } from './entryTasks'
import { cachedOpenTasks, FRESH_MS, keepOpenTasks } from './taskCache'
import { onTaskChanged } from './taskChanges'
import { crossesDone } from './taskGroups'
import { appendTasks, isTaskClosed, upsertTask, type TaskView } from './taskRows'

const PAGE = 100
/** Pages read by themselves; more are read when asked for. */
const OPEN_PAGES = 20
const DONE_PAGES = 3
/** How long a finished task's row stays, with Undo. */
export const UNDO_MS = 8000

/** Which statuses each view reads. */
export const VIEW_STATUSES: Record<TaskView, readonly TaskStatus[]> = { open: TASK_OPEN_STATUSES, done: ['completed', 'cancelled'] }

let prefetching: Promise<void> | null = null

/** Reads the open tasks into the cache, once (web patch 631); a failure is left for the screen to say. */
export function prefetchOpenTasks(): Promise<void> {
  if (cachedOpenTasks()) return Promise.resolve()
  prefetching ??= (async () => {
    const tasks: Task[] = []
    let cursor: string | null = null
    let canWrite = false
    for (let page = 0; page < OPEN_PAGES; page += 1) {
      const data: TasksData = await fetchTasks({ limit: PAGE, cursor })
      tasks.push(...data.tasks)
      canWrite = data.viewer.canWrite
      cursor = data.nextCursor
      if (!cursor) break
    }
    if (!cachedOpenTasks()) keepOpenTasks({ tasks, nextCursor: cursor, canWrite, readAt: Date.now() })
    L(`[TASK_LIST:52] prefetched tasks=${tasks.length}`)
  })()
    .catch(() => undefined)
    .finally(() => {
      prefetching = null
    })
  return prefetching
}

/** A change made in a row: the fields, or the people. */
export type TaskRowChange = Pick<TaskUpdateBody, 'status' | 'priority' | 'dueDate'>

/** A task just finished or reopened: what Undo puts back. */
export interface TaskUndo {
  taskId: string
  title: string
  from: TaskStatus
  to: TaskStatus
}

export interface UseTaskListOptions {
  view: TaskView
  /** Narrow what Done reads (open tasks are read whole). */
  assigneeUserId: string | null
  clientId: string | null
  /** A first page given instead of reading one (tests). */
  initialData?: TasksData
}

/** See the file comment. */
export function useTaskList({ assigneeUserId, clientId, initialData, view }: UseTaskListOptions) {
  // The open list as it was last read shows at once, and is read again behind it (web patch 631).
  const [kept] = useState(() => (initialData || view !== 'open' ? null : cachedOpenTasks()))
  const [tasks, setTasks] = useState<Task[]>(initialData?.tasks ?? kept?.tasks ?? [])
  const [nextCursor, setNextCursor] = useState<string | null>(initialData?.nextCursor ?? kept?.nextCursor ?? null)
  const [canWrite, setCanWrite] = useState(initialData?.viewer.canWrite ?? kept?.canWrite ?? false)
  const [loading, setLoading] = useState(!initialData && !kept)
  const [error, setError] = useState('')
  const [problem, setProblem] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  // Rows that no longer belong to the view but stay a moment, and the latest one's Undo.
  const [staying, setStaying] = useState<ReadonlySet<string>>(new Set())
  const [undo, setUndo] = useState<TaskUndo | null>(null)
  const requestRef = useRef(0)
  const skipFirst = useRef(Boolean(initialData) || Boolean(kept && Date.now() - kept.readAt < FRESH_MS))
  // True while what is on show came from the cache.
  const showingKept = useRef(Boolean(kept))
  const tasksRef = useRef(tasks)
  tasksRef.current = tasks
  // Each task as the API last answered it, how many of its changes are on their way, and the last of them.
  const confirmed = useRef(new Map<string, Task>())
  const pending = useRef(new Map<string, number>())
  const queue = useRef(new Map<string, Promise<void>>())
  const timers = useRef(new Map<string, number>())

  // Open tasks are read once whatever the filter; Done is read again for another person or client.
  const readFor = view === 'open' ? '' : `${assigneeUserId ?? ''}|${clientId ?? ''}`

  /** Reads pages from a cursor until the last one or the limit; each page shows as it comes. */
  const readPages = useCallback(
    async (request: number, from: string | null, limit: number): Promise<void> => {
      const asked: TasksRequest = view === 'open' ? {} : { assigneeUserId, clientId, status: VIEW_STATUSES.done }
      let cursor = from
      // Behind a list already on show, the pages are put in together, so it never shrinks meanwhile.
      const behind = showingKept.current && from === null
      let together: Task[] = []
      let lastCanWrite = false
      for (let page = 0; page < limit; page += 1) {
        const data = await fetchTasks({ ...asked, limit: PAGE, cursor })
        if (request !== requestRef.current) return
        // A change made while this page was on its way is newer than the page.
        const fresh = data.tasks.map((task) => (pending.current.get(task.id) ? (tasksRef.current.find((known) => known.id === task.id) ?? task) : task))
        for (const task of data.tasks) if (!pending.current.get(task.id)) confirmed.current.set(task.id, task)
        const first = page === 0 && from === null
        together = appendTasks(together, fresh)
        if (!behind) setTasks((current) => (first ? fresh : appendTasks(current, fresh)))
        lastCanWrite = data.viewer.canWrite
        setCanWrite(data.viewer.canWrite)
        setNextCursor(data.nextCursor)
        setLoading(false)
        cursor = data.nextCursor
        if (!cursor) break
      }
      if (behind) {
        showingKept.current = false
        setTasks(together)
      }
      if (view === 'open' && from === null) keepOpenTasks({ tasks: together, nextCursor: cursor, canWrite: lastCanWrite, readAt: Date.now() })
    },
    // `readFor` stands for the person and client, which open tasks do not depend on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [readFor, view],
  )

  const read = useCallback(
    (from: string | null): void => {
      const request = ++requestRef.current
      if (!showingKept.current) setLoading(true)
      setError('')
      readPages(request, from, view === 'open' ? OPEN_PAGES : DONE_PAGES)
        .catch((caught: unknown) => {
          if (request !== requestRef.current) return
          L(`[TASK_LIST:103] load failed view=${view} error=${caught instanceof Error ? caught.message.slice(0, 80) : 'unknown'}`)
          setError(caught instanceof Error && caught.message ? caught.message : 'The tasks could not be read.')
        })
        .finally(() => {
          if (request === requestRef.current) setLoading(false)
        })
    },
    [readPages, view],
  )

  useEffect(() => {
    if (skipFirst.current) {
      skipFirst.current = false
      return
    }
    const again = view === 'open' ? cachedOpenTasks() : null
    showingKept.current = Boolean(again)
    setTasks(again?.tasks ?? [])
    setNextCursor(again?.nextCursor ?? null)
    setStaying(new Set())
    setUndo(null)
    read(null)
  }, [read, reloadKey])

  // Web patch 692 (the requester, Dec 9, 2026: "make sure users are getting up to date data"): another person's task
  // change reads the list again quietly, behind the list on show (as a kept list is), so it never empties or flickers.
  // Not while this list is loading, has a change of its own on the way, or holds a finished task with Undo.
  const quietRef = useRef({ loading, busy: false })
  quietRef.current = { loading, busy: staying.size > 0 || [...pending.current.values()].some((count) => count > 0) }
  useEffect(
    () =>
      subscribeChanges((news) => {
        if (!newsTouches(news, 'tasks') || quietRef.current.loading || quietRef.current.busy) return
        L(`[TASK_LIST:quiet] reading again view=${view}`)
        showingKept.current = true
        read(null)
      }),
    [read, view],
  )

  // A reply that arrives after the screen is left is dropped.
  useEffect(
    () => () => {
      requestRef.current += 1
      for (const timer of timers.current.values()) window.clearTimeout(timer)
    },
    [],
  )

  // Any task saved in this window, here or in the record panel. While a later change of it is on its way, the reply is kept
  // for a refusal but not shown.
  useEffect(
    () =>
      onTaskChanged((task) => {
        confirmed.current.set(task.id, task)
        if ((pending.current.get(task.id) ?? 0) > 1) return
        // The other tasks of its entry go to another client with it (web patch 630).
        setTasks((current) => upsertTask(current, task).map((other) => withSiblingChange(other, task)))
      }),
    [],
  )

  /** Shows a change at once and saves it after the task's earlier ones; puts it back when it is refused. */
  const change = useCallback((task: Task, shown: Task, save: () => Promise<unknown>): Promise<void> => {
    if (!confirmed.current.has(task.id)) confirmed.current.set(task.id, task)
    pending.current.set(task.id, (pending.current.get(task.id) ?? 0) + 1)
    setProblem('')
    setTasks((current) => upsertTask(current, shown))
    const run = async (): Promise<void> => {
      try {
        await save()
      } catch (caught) {
        L(`[TASK_LIST:153] change not saved taskId=${task.id}`)
        setProblem(`${task.title}: ${caught instanceof Error && caught.message ? caught.message : 'the change was not saved.'}`)
        const saved = confirmed.current.get(task.id)
        if (saved) setTasks((current) => upsertTask(current, saved))
        setUndo((current) => (current?.taskId === task.id ? null : current))
      } finally {
        pending.current.set(task.id, (pending.current.get(task.id) ?? 1) - 1)
      }
    }
    const next = (queue.current.get(task.id) ?? Promise.resolve()).then(run)
    queue.current.set(task.id, next)
    return next
  }, [])

  /** Keeps a row in the list for a few seconds after it stops belonging there. */
  const stay = useCallback((taskId: string): void => {
    setStaying((current) => new Set(current).add(taskId))
    window.clearTimeout(timers.current.get(taskId))
    timers.current.set(
      taskId,
      window.setTimeout(() => {
        setStaying((current) => new Set([...current].filter((id) => id !== taskId)))
        setUndo((current) => (current?.taskId === taskId ? null : current))
      }, UNDO_MS),
    )
  }, [])

  /** Status, priority or due date, from a row. */
  const changeFields = useCallback(
    (task: Task, fields: TaskRowChange): void => {
      const now = tasksRef.current.find((known) => known.id === task.id) ?? task
      const shown: Task = { ...now, ...(fields as Partial<Task>) }
      if (fields.status && crossesDone(now.status, fields.status)) {
        stay(task.id)
        setUndo({ taskId: task.id, title: task.title, from: now.status, to: fields.status })
      } else if (fields.status) {
        setUndo((current) => (current?.taskId === task.id ? null : current))
      }
      void change(now, shown, () => updateTask(task.id, fields))
    },
    [change, stay],
  )

  /** The people, from a row; the first is the main one. */
  const changePeople = useCallback(
    (task: Task, people: Task['assignees']): void => {
      const now = tasksRef.current.find((known) => known.id === task.id) ?? task
      void change(now, { ...now, assignees: people }, () => replaceTaskAssignees(task.id, people.map((person) => person.userId)))
    },
    [change],
  )

  /** Puts the last finished or reopened task back as it was. */
  const undoLast = useCallback((): void => {
    if (!undo) return
    const task = tasksRef.current.find((known) => known.id === undo.taskId)
    setUndo(null)
    if (!task) return
    void change(task, { ...task, status: undo.from }, () => updateTask(task.id, { status: undo.from }))
  }, [change, undo])

  return {
    /** The view's tasks, with the rows that stay a moment. */
    tasks: tasks.filter((task) => isTaskClosed(task.status) === (view === 'done') || staying.has(task.id)),
    canWrite,
    loading,
    error,
    /** Why the last row change was put back, or "". */
    problem,
    hasMore: Boolean(nextCursor) && !loading,
    undo,
    changeFields,
    changePeople,
    undoLast,
    loadMore: () => read(nextCursor),
    retry: () => setReloadKey((key) => key + 1),
  }
}

export type TaskListData = ReturnType<typeof useTaskList>
