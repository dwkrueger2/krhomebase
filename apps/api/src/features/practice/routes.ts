// file: apps/api/src/features/practice/routes.ts
/**
 * Practice accounts (plan `docs/19_Practice_Accounts_Plan.md`; migration 155 first; the requester, Dec 9, 2026).
 *
 *   PUT  /v1/clients/{clientId}/practice       set or clear the practice mark and its owner   super admin
 *   POST /v1/users/{userId}/practice-account   make a user's practice account (901 to 999)    super admin
 *
 * Closed to outside tools. The rules are in the header of `rules.ts`; the other practice rules (staff-only email,
 * sandbox-only money, P invoice numbers, the feed filter) live in the areas they change.
 */

import { ClientPracticeBody, ClientPracticeData, ClientPracticeParams, ErrorEnvelope, successEnvelope, UserPracticeAccountBody, UserPracticeAccountData, UserPracticeAccountParams } from '@krhomebase/contracts'
import type { OpenAPIHono } from '@hono/zod-openapi'
import type { Context } from 'hono'
import { defineRoute } from '../../platform/defineRoute.ts'
import { failure } from '../../platform/envelope.ts'
import { logLine } from '../../platform/log.ts'
import type { AppEnv } from '../../platform/types.ts'
import { contactEditQueriesFor } from '../contact-edits/queries.ts'
import type { Actor } from '../contact-edits/rules.ts'
import { practiceQueriesFor } from './queries.ts'
import { createPracticeAccount, PracticeError, setClientPractice } from './rules.ts'

const json = <T,>(schema: T) => ({ 'application/json': { schema } })
const errorBody = (description: string) => ({ description, content: json(ErrorEnvelope) })
const SUPER_ADMIN = { roles: ['super_admin'] } as const

export const setClientPracticeRoute = defineRoute({
  method: 'put',
  path: '/v1/clients/{clientId}/practice',
  feature: 'contacts',
  summary: 'Mark a client account as a practice account (staff-only email, Stripe sandbox only, left out of reports) or clear the mark, and set its owner. Refused while the account has billing history.',
  access: SUPER_ADMIN,
  errors: ['PRACTICE_CLIENT_NOT_FOUND', 'PRACTICE_HAS_HISTORY', 'PRACTICE_OWNER_NOT_FOUND', 'PRACTICE_ACCOUNT_EXISTS', 'PRACTICE_UNAVAILABLE'],
  sideEffects: ['Writes client (is_practice, practice_owner_user_id)', 'Writes audit_log'],
  request: { params: ClientPracticeParams, body: { required: true, content: json(ClientPracticeBody) } },
  responses: {
    200: { description: 'The mark as saved.', content: json(successEnvelope(ClientPracticeData)) },
    404: errorBody('No such client account (PRACTICE_CLIENT_NOT_FOUND).'),
    409: errorBody('The account has billing history (PRACTICE_HAS_HISTORY, the counts in details), or the owner already has a practice account (PRACTICE_ACCOUNT_EXISTS).'),
    422: errorBody('The owner is not an active user (PRACTICE_OWNER_NOT_FOUND).'),
    503: errorBody('The database cannot be reached (PRACTICE_UNAVAILABLE).'),
  },
})

export const createPracticeAccountRoute = defineRoute({
  method: 'post',
  path: '/v1/users/{userId}/practice-account',
  feature: 'users',
  summary: "Make a user's practice account: a person named with a reindeer first name, the user's first name and Clause, a client account numbered 901 to 999 marked practice, and its General Matter, in one batch.",
  access: SUPER_ADMIN,
  errors: ['PRACTICE_OWNER_NOT_FOUND', 'PRACTICE_ACCOUNT_EXISTS', 'PRACTICE_NUMBERS_FULL', 'PRACTICE_UNAVAILABLE'],
  sideEffects: ['Writes individual', 'Writes client', 'Writes matter and matter_party (the General Matter)', 'Writes audit_log'],
  request: { params: UserPracticeAccountParams, body: { required: true, content: json(UserPracticeAccountBody) } },
  responses: {
    201: { description: 'The practice account made.', content: json(successEnvelope(UserPracticeAccountData)) },
    409: errorBody('The user already has a practice account (PRACTICE_ACCOUNT_EXISTS), or 901 to 999 are all taken (PRACTICE_NUMBERS_FULL).'),
    422: errorBody('The user is not an active user (PRACTICE_OWNER_NOT_FOUND).'),
    503: errorBody('The database cannot be reached (PRACTICE_UNAVAILABLE).'),
  },
})

const unavailable = (c: Context<AppEnv>) => failure(c, 503, 'PRACTICE_UNAVAILABLE', 'Practice accounts are not available right now.')

function actorOf(c: Context<AppEnv>): Actor {
  const session = c.get('session')
  return { userId: session?.userId ?? '', email: session?.email ?? '', role: session?.role ?? '', requestId: c.get('requestId') }
}

/** Answers a refusal with its code when the route declares that status; anything else is rethrown (a 500). */
function refused<S extends PracticeError['status']>(c: Context<AppEnv>, error: unknown, statuses: readonly S[]) {
  if (error instanceof PracticeError && (statuses as readonly number[]).includes(error.status)) {
    logLine('PRACTICE:refused', c.get('requestId'), { code: error.code })
    return failure(c, error.status as S, error.code, error.message, error.details)
  }
  throw error
}

export function registerPractice(app: OpenAPIHono<AppEnv>) {
  app.openapi(setClientPracticeRoute, async (c) => {
    const q = practiceQueriesFor(c.env)
    if (!q) return unavailable(c)
    const actor = actorOf(c)
    try {
      const data = await setClientPractice(q, c.req.valid('param').clientId, c.req.valid('json'), actor, new Date().toISOString())
      logLine('PRACTICE:mark', actor.requestId, { client: data.clientNumber, isPractice: data.isPractice })
      return c.json({ ok: true as const, data, requestId: actor.requestId }, 200)
    } catch (error) {
      return refused(c, error, [404, 409, 422] as const)
    }
  })

  app.openapi(createPracticeAccountRoute, async (c) => {
    const q = practiceQueriesFor(c.env)
    const edits = contactEditQueriesFor(c.env)
    if (!q || !edits) return unavailable(c)
    const actor = actorOf(c)
    try {
      const data = await createPracticeAccount(q, edits, c.req.valid('param').userId, c.req.valid('json'), actor, new Date().toISOString())
      logLine('PRACTICE:created', actor.requestId, { client: data.clientNumber })
      return c.json({ ok: true as const, data, requestId: actor.requestId }, 201)
    } catch (error) {
      return refused(c, error, [409, 422] as const)
    }
  })
}
