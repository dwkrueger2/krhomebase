// file: apps/api/src/features/timers/rules.ts
/**
 * The rules for a person's timers (API patch 126; plan `docs/22_Top_Bar_Timer_Plan.md`; shapes and the auto-pause rule
 * in `packages/contracts/src/timers.ts`).
 *
 *  - **Own rows only.** The person comes from the session; every read and write is limited to their rows. A timer id
 *    the browser made that belongs to someone else (a clash) is refused, 409 `TIMERS_ID_TAKEN`.
 *  - **At most 20 open timers** (`TIMERS_MAX_OPEN`), counted after the save: 409 `TIMERS_LIMIT`.
 *  - **The note** is cleaned with contracts `cleanNoteHtml`, as every WorkStream note is, and never logged or audited.
 *  - **A save** writes only what was sent: each timer whole (insert or update), each removed id deleted with its note,
 *    and one audit row (resource `timers`, action `SAVE`, the counts only). A save of nothing writes nothing.
 *  - **Auto-pause** is worked out by the browser (`autoPauseOf`) and saved as any other change; the API keeps what it
 *    is sent, so every device reads the same pause.
 */

import { cleanNoteHtml, TIMERS_MAX_OPEN, type SaveTimersBody, type TimerInput, type UserTimer } from '@krhomebase/contracts'
import type { TimerQueries } from './queries.ts'

/** A refused save, with its code and status. */
export class TimerError extends Error {
  constructor(
    readonly code: 'TIMERS_LIMIT' | 'TIMERS_ID_TAKEN',
    message: string,
    readonly status: 409,
  ) {
    super(message)
    this.name = 'TimerError'
  }
}

/** Who is saving, for the audit row. */
export interface TimerActor {
  userId: string
  email: string | null
  role: string | null
  requestId: string
}

/** The timer with its note cleaned. */
export function cleanTimer(timer: TimerInput): TimerInput {
  return { ...timer, noteHtml: timer.noteHtml.trim() ? cleanNoteHtml(timer.noteHtml) : '' }
}

/**
 * Saves the timers sent and removes the ones discarded, then answers the whole open list.
 *
 * @throws TimerError when the save would pass the limit or an id is another person's.
 */
export async function saveTimers(queries: TimerQueries, actor: TimerActor, body: SaveTimersBody, now: string): Promise<{ timers: UserTimer[]; written: boolean }> {
  if (!body.timers.length && !body.removedIds.length) return { timers: await queries.list(actor.userId), written: false }
  const taken = await queries.othersIds(actor.userId, body.timers.map((timer) => timer.id))
  if (taken.length) throw new TimerError('TIMERS_ID_TAKEN', 'A timer with that id already exists. Start the timer again.', 409)
  const open = new Set(await queries.ids(actor.userId))
  for (const timer of body.timers) open.add(timer.id)
  for (const id of body.removedIds) open.delete(id)
  if (open.size > TIMERS_MAX_OPEN) throw new TimerError('TIMERS_LIMIT', `You may keep at most ${TIMERS_MAX_OPEN} timers. Make an entry from one, or discard one, first.`, 409)
  await queries.save(
    actor.userId,
    body.timers.map(cleanTimer),
    body.removedIds,
    {
      requestId: actor.requestId,
      actorUserId: actor.userId,
      actorEmail: actor.email,
      actorRole: actor.role,
      resource: 'timers',
      action: 'SAVE',
      targetTable: 'user_timer',
      targetId: actor.userId,
      newJson: { saved: body.timers.length, removed: body.removedIds.length },
    },
    now,
  )
  return { timers: await queries.list(actor.userId), written: true }
}
