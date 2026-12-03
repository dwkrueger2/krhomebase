'use client'
// file: apps/web/features/tasks/useTaskCard.client.ts
/**
 * Changing a task on its card (web patch 629, the requester, Dec 2, 2026; it replaces the Edit dialog).
 *
 *  - A choice (status, priority, due date, people, supervisor, billing status) shows at once and is saved behind it, one
 *    after another; a refused one is put back with the reason.
 *  - Typed text (title, description, billing value and note) and the client with its matter are kept until Save Changes.
 *    Only what differs from the saved task is sent, in one request. Text changed back is no longer a change.
 *
 * Saves go to the live database, also under `pnpm dev`. The saved task comes back through `taskChanges.ts`.
 */

import type { Task, TaskUpdateBody } from '@krhomebase/contracts'
import { useCallback, useRef, useState } from 'react'
import { L } from '@/lib/KRUtilities'
import { replaceTaskAssignees, updateTask } from './api.client'
import { draftFromTask, formatBillingValue, parseBillingValue, taskDraftProblem, taskUpdateBody, type TaskDraft } from './taskRows'

/** The fields kept until Save Changes. */
export type TaskTyped = Pick<TaskDraft, 'title' | 'description' | 'descriptionHtml' | 'billingValue' | 'billingDescription' | 'clientId' | 'clientLabel' | 'matterId'>

/** The client and its matter change together. */
export const CLIENT_FIELDS = ['clientId', 'clientLabel', 'matterId'] as const

/** What Save Changes would send, whether anything differs, and why it cannot be saved ("" when it can). Pure. */
export function typedChanges(saved: Task, edits: Partial<TaskTyped>): { draft: TaskDraft; body: Partial<TaskUpdateBody>; dirty: boolean; problem: string } {
  const draft: TaskDraft = { ...draftFromTask(saved), ...edits }
  const body = taskUpdateBody(saved, draft)
  // Words in the billing value are a change too, though they cannot be sent.
  const dirty = Object.keys(body).length > 0 || Number.isNaN(parseBillingValue(draft.billingValue))
  return { draft, body, dirty, problem: dirty ? taskDraftProblem(draft) : '' }
}

/** The card's choices and typed text for one task. */
export function useTaskCard(saved: Task) {
  const [waiting, setWaiting] = useState<ReadonlyArray<{ key: number; fields: Partial<Task> }>>([])
  const [edits, setEdits] = useState<Partial<TaskTyped>>({})
  const [saving, setSaving] = useState(false)
  const [problem, setProblem] = useState('')
  const queue = useRef<Promise<unknown>>(Promise.resolve())
  const nextKey = useRef(1)

  /** Sends one save after the earlier ones; answers whether it was saved. */
  const send = useCallback(
    (save: () => Promise<unknown>): Promise<boolean> => {
      setProblem('')
      const run = queue.current.then(save).then(
        () => true,
        (caught: unknown) => {
          L(`[TASK_CARD:53] change not saved taskId=${saved.id}`)
          setProblem(caught instanceof Error && caught.message ? caught.message : 'The change was not saved.')
          return false
        },
      )
      queue.current = run
      return run
    },
    [saved.id],
  )

  /** Shows a choice at once, then saves it. */
  const choose = useCallback(
    (fields: Partial<Task>, save: () => Promise<unknown>): void => {
      const key = nextKey.current
      nextKey.current += 1
      setWaiting((current) => [...current, { key, fields }])
      void send(save).then(() => setWaiting((current) => current.filter((change) => change.key !== key)))
    },
    [send],
  )

  const typed = typedChanges(saved, edits)

  return {
    /** The task with the choices on their way. */
    task: waiting.reduce<Task>((shown, change) => ({ ...shown, ...change.fields }), saved),
    chooseFields: (body: Partial<TaskUpdateBody>, shown: Partial<Task> = body as Partial<Task>) => choose(shown, () => updateTask(saved.id, body)),
    choosePeople: (people: Task['assignees']) => choose({ assignees: people }, () => replaceTaskAssignees(saved.id, people.map((person) => person.userId))),
    draft: typed.draft,
    /** The billing value as it is typed, or the saved amount. */
    billingValue: edits.billingValue ?? (saved.billingValue === null ? '' : formatBillingValue(saved.billingValue)),
    dirty: typed.dirty,
    saving,
    problem,
    type: (fields: Partial<TaskTyped>) => setEdits((current) => ({ ...current, ...fields })),
    /** Puts typed fields back as saved; all of them when none are named. */
    putBack: (...names: ReadonlyArray<keyof TaskTyped>): void => {
      setProblem('')
      setEdits((current) => (names.length ? (Object.fromEntries(Object.entries(current).filter(([name]) => !names.includes(name as keyof TaskTyped))) as Partial<TaskTyped>) : {}))
    },
    /** Save Changes; answers whether it was saved. */
    save: async (): Promise<boolean> => {
      if (saving || !typed.dirty) return false
      if (typed.problem) {
        setProblem(typed.problem)
        return false
      }
      setSaving(true)
      const done = await send(() => updateTask(saved.id, typed.body))
      if (done) setEdits({})
      setSaving(false)
      return done
    },
  }
}

export type TaskCardState = ReturnType<typeof useTaskCard>
