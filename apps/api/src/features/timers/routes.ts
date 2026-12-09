// file: apps/api/src/features/timers/routes.ts
/**
 * The top bar's timers, saved for each person with their notes (API patch 126; plan `docs/22_Top_Bar_Timer_Plan.md`;
 * the requester, Dec 9, 2026; shapes in `packages/contracts/src/timers.ts`, rules in `rules.ts`):
 *
 *   GET /v1/me/timers   the signed-in person's open timers, each with its note
 *   PUT /v1/me/timers   saves the timers that changed and deletes the ones discarded
 *
 * Who: staff roles (`WORKSTREAM_ROLES`), each for their own timers only; there is no route to another person's. Closed
 * to outside tools. The PUT is a write: one batch with its `audit_log` row, through the write gate. Other devices of
 * the same person learn of a save through `GET /v1/changes` (area `timers`, the person's own rows only).
 */

import { ErrorEnvelope, SaveTimersBody, successEnvelope, TimersData } from '@krhomebase/contracts'
import type { OpenAPIHono } from '@hono/zod-openapi'
import type { Context } from 'hono'
import { defineRoute } from '../../platform/defineRoute.ts'
import { failure } from '../../platform/envelope.ts'
import { logLine } from '../../platform/log.ts'
import type { AppEnv } from '../../platform/types.ts'
import { WORKSTREAM_ROLES } from '../workstream/rules.ts'
import { timerQueriesFor, TimersUnavailableError } from './queries.ts'
import { saveTimers, TimerError } from './rules.ts'

const json = <T,>(schema: T) => ({ 'application/json': { schema } })
const STAFF = { roles: [...WORKSTREAM_ROLES] }
const UNAVAILABLE = 'TIMERS_UNAVAILABLE'
const unavailableBody = { description: 'The timers cannot be read or saved right now (TIMERS_UNAVAILABLE).', content: json(ErrorEnvelope) }

export const listTimersRoute = defineRoute({
  method: 'get',
  path: '/v1/me/timers',
  feature: 'timers',
  summary: "The signed-in person's own open timers, each with its note, the one touched last first.",
  access: STAFF,
  errors: [UNAVAILABLE],
  sideEffects: ['None'],
  responses: {
    200: { description: 'The open timers.', content: json(successEnvelope(TimersData)) },
    503: unavailableBody,
  },
})

export const saveTimersRoute = defineRoute({
  method: 'put',
  path: '/v1/me/timers',
  feature: 'timers',
  summary: "Saves the signed-in person's changed timers (each whole, its note cleaned) and deletes the ones discarded, in one batch; answers the open timers.",
  access: STAFF,
  errors: [UNAVAILABLE, 'TIMERS_LIMIT', 'TIMERS_ID_TAKEN'],
  sideEffects: ['Writes user_timer (insert, update, delete of the person\'s own rows)', 'Writes audit_log (one row per save, counts only)'],
  request: { body: { content: json(SaveTimersBody), required: true } },
  responses: {
    200: { description: 'The open timers after the save.', content: json(successEnvelope(TimersData)) },
    409: { description: 'More than 20 open timers (TIMERS_LIMIT), or a timer id that is another person\'s (TIMERS_ID_TAKEN).', content: json(ErrorEnvelope) },
    503: unavailableBody,
  },
})

/** 503 for a missing binding or table. */
function unavailable(c: Context<AppEnv>, error?: unknown) {
  if (error) logLine('TIMERS:62 unavailable', c.get('requestId'), { reason: (error instanceof Error ? error.message : String(error)).slice(0, 80) })
  return failure(c, 503, UNAVAILABLE, 'Your timers cannot be read or saved right now.')
}

/** Registers the two routes. */
export function registerTimers(app: OpenAPIHono<AppEnv>) {
  app.openapi(listTimersRoute, async (c) => {
    const queries = timerQueriesFor(c.env)
    const userId = c.get('session')?.userId
    if (!queries || !userId) return unavailable(c)
    try {
      const timers = await queries.list(userId)
      return c.json({ ok: true as const, data: { timers }, requestId: c.get('requestId') }, 200)
    } catch (error) {
      if (error instanceof TimersUnavailableError) return unavailable(c, error)
      throw error
    }
  })

  app.openapi(saveTimersRoute, async (c) => {
    const queries = timerQueriesFor(c.env)
    const session = c.get('session')
    if (!queries || !session?.userId) return unavailable(c)
    try {
      const actor = { userId: session.userId, email: session.email ?? null, role: session.role ?? null, requestId: c.get('requestId') }
      const body = c.req.valid('json')
      const { timers, written } = await saveTimers(queries, actor, body, new Date().toISOString())
      logLine('TIMERS:88 save', c.get('requestId'), { saved: body.timers.length, removed: body.removedIds.length, written })
      return c.json({ ok: true as const, data: { timers }, requestId: c.get('requestId') }, 200)
    } catch (error) {
      if (error instanceof TimersUnavailableError) return unavailable(c, error)
      if (error instanceof TimerError) return failure(c, error.status, error.code, error.message)
      throw error
    }
  })
}
