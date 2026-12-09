// file: apps/api/src/features/changes/routes.ts
/**
 * What other people changed (API patch 119; the requester, Dec 7, 2026; shapes in `packages/contracts/src/changes.ts`,
 * the rules in `rules.ts`):
 *
 *   GET /v1/changes?since=   the areas (contacts, leads, one client's billing) changed since the last answer
 *
 * The browser asks about twice a minute while a tab is shown and reloads, quietly, what is open. Staff roles (as
 * WorkStream). Reads only; one indexed query on `audit_log`. Closed to outside tools.
 */

import { ChangesData, ChangesQuery, ErrorEnvelope, successEnvelope } from '@krhomebase/contracts'
import type { OpenAPIHono } from '@hono/zod-openapi'
import { defineRoute } from '../../platform/defineRoute.ts'
import { failure } from '../../platform/envelope.ts'
import { logLine } from '../../platform/log.ts'
import type { AppEnv } from '../../platform/types.ts'
import { WORKSTREAM_ROLES } from '../workstream/rules.ts'
import { changeQueriesFor } from './queries.ts'
import { readChanges } from './rules.ts'

const json = <T,>(schema: T) => ({ 'application/json': { schema } })
const STAFF = { roles: [...WORKSTREAM_ROLES] }
const UNAVAILABLE_TEXT = 'Changes cannot be read right now.'

export const changesRoute = defineRoute({
  method: 'get',
  path: '/v1/changes',
  feature: 'changes',
  summary: "Which areas (the contact list, the leads, a client's billing) were changed since the last answer, so open screens reload quietly.",
  access: STAFF,
  errors: ['CHANGES_UNAVAILABLE'],
  sideEffects: ['None'],
  request: { query: ChangesQuery },
  responses: {
    200: { description: 'The changes since `since`, and the `now` to send next.', content: json(successEnvelope(ChangesData)) },
    503: { description: 'The audit log cannot be read (CHANGES_UNAVAILABLE).', content: json(ErrorEnvelope) },
  },
})

/** Registers `GET /v1/changes`. */
export function registerChanges(app: OpenAPIHono<AppEnv>) {
  app.openapi(changesRoute, async (c) => {
    const queries = changeQueriesFor(c.env)
    if (!queries) return failure(c, 503, 'CHANGES_UNAVAILABLE', UNAVAILABLE_TEXT)
    try {
      const data = await readChanges(queries, c.req.valid('query').since, new Date(), c.get('session')?.userId ?? null)
      return c.json({ ok: true as const, data, requestId: c.get('requestId') }, 200)
    } catch (error) {
      logLine('CHANGES:45 read_failed', c.get('requestId'), { reason: (error instanceof Error ? error.message : String(error)).slice(0, 80) })
      return failure(c, 503, 'CHANGES_UNAVAILABLE', UNAVAILABLE_TEXT)
    }
  })
}
