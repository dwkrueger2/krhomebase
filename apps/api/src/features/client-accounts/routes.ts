// file: apps/api/src/features/client-accounts/routes.ts
/**
 * Client accounts and their people (the joint-account plan, approved by the requester Dec 7, 2026; API patch 116).
 *
 *   GET  /v1/clients/{clientId}/account   the account and its open members                  contacts.read
 *   PUT  /v1/clients/{clientId}/account   save its people, its name, or make it a joint account   office write roles, contacts.update
 *   POST /v1/clients/joint                a new joint account with its General Matter and members  office write roles, contacts.create
 *
 * The fixed path `/v1/clients/joint` cannot clash with `/v1/clients/{clientId}/account` (a different length). Closed
 * to outside tools. Rules: the header of `rules.ts`.
 */

import { ClientAccountBody, ClientAccountData, ClientAccountParams, ErrorEnvelope, JointAccountCreateBody, successEnvelope } from '@krhomebase/contracts'
import type { OpenAPIHono } from '@hono/zod-openapi'
import type { Context } from 'hono'
import { defineRoute } from '../../platform/defineRoute.ts'
import { failure } from '../../platform/envelope.ts'
import { logLine } from '../../platform/log.ts'
import type { AppEnv } from '../../platform/types.ts'
import { contactEditQueriesFor } from '../contact-edits/queries.ts'
import { OFFICE_WRITE_ROLES } from '../contact-edits/routes.ts'
import type { Actor } from '../contact-edits/rules.ts'
import { clientAccountQueriesFor } from './queries.ts'
import { ClientAccountError, createJointAccount, readAccount, saveAccount } from './rules.ts'

const json = <T,>(schema: T) => ({ 'application/json': { schema } })
const errorBody = (description: string) => ({ description, content: json(ErrorEnvelope) })

export const readClientAccountRoute = defineRoute({
  method: 'get',
  path: '/v1/clients/{clientId}/account',
  feature: 'contacts',
  summary: 'Read a client account and its people: each open member with their role, Primary, receives bills and signs the engagement.',
  access: 'signed-in',
  permission: { resource: 'contacts', action: 'read' },
  errors: ['CLIENT_ACCOUNT_NOT_FOUND', 'CONTACTS_UNAVAILABLE'],
  sideEffects: ['None'],
  request: { params: ClientAccountParams },
  responses: {
    200: { description: 'The account.', content: json(successEnvelope(ClientAccountData)) },
    404: errorBody('No such account (CLIENT_ACCOUNT_NOT_FOUND).'),
    503: errorBody('The database cannot be reached (CONTACTS_UNAVAILABLE).'),
  },
})

export const saveClientAccountRoute = defineRoute({
  method: 'put',
  path: '/v1/clients/{clientId}/account',
  feature: 'contacts',
  summary:
    "Save a client account's people (the whole list: a member left out is ended), its name, or make a person's account a joint account (makeJoint). The number, matters and billing stay on the account. One batch.",
  access: { roles: OFFICE_WRITE_ROLES },
  permission: { resource: 'contacts', action: 'update' },
  errors: ['CLIENT_ACCOUNT_NOT_FOUND', 'CLIENT_ACCOUNT_CONFLICT', 'CLIENT_ACCOUNT_NOT_A_PERSON', 'CLIENT_ACCOUNT_OWNER_MISSING', 'VALIDATION_CLIENT_MEMBERS', 'CLIENT_MEMBER_NOT_FOUND', 'CLIENT_MEMBER_DECEASED', 'CONTACTS_UNAVAILABLE'],
  sideEffects: ['Writes client', 'Writes client_member', 'Writes audit_log'],
  request: { params: ClientAccountParams, body: { required: true, content: json(ClientAccountBody) } },
  responses: {
    200: { description: 'The account as saved.', content: json(successEnvelope(ClientAccountData)) },
    404: errorBody('No such account (CLIENT_ACCOUNT_NOT_FOUND).'),
    409: errorBody('Someone else saved the account since it was opened (CLIENT_ACCOUNT_CONFLICT).'),
    422: errorBody('The list cannot be saved (the sentence and details.problems), a person does not exist or has died and was marked to receive bills, or makeJoint was asked for an account that is not a person\'s or without its person.'),
    503: errorBody('The database cannot be reached (CONTACTS_UNAVAILABLE).'),
  },
})

export const createJointAccountRoute = defineRoute({
  method: 'post',
  path: '/v1/clients/joint',
  feature: 'contacts',
  summary: 'Create a joint client account (two or more people together, exactly one Primary) with its General Matter and its members, in one batch.',
  access: { roles: OFFICE_WRITE_ROLES },
  permission: { resource: 'contacts', action: 'create' },
  errors: ['VALIDATION_CLIENT_MEMBERS', 'CLIENT_MEMBER_NOT_FOUND', 'CLIENT_MEMBER_DECEASED', 'VALIDATION_INVALID_CLIENT_NUMBER', 'VALIDATION_CLIENT_NUMBER_ALREADY_ASSIGNED', 'CONTACTS_UNAVAILABLE'],
  sideEffects: ['Writes client', 'Writes matter and matter_party (the General Matter)', 'Writes client_member', 'Writes audit_log'],
  request: { body: { required: true, content: json(JointAccountCreateBody) } },
  responses: {
    201: { description: 'The new account.', content: json(successEnvelope(ClientAccountData)) },
    422: errorBody('The list cannot be saved, a person does not exist or has died and was marked to receive bills, or the client number is invalid or taken.'),
    503: errorBody('The database cannot be reached (CONTACTS_UNAVAILABLE).'),
  },
})

const unavailable = (c: Context<AppEnv>) => failure(c, 503, 'CONTACTS_UNAVAILABLE', 'Contacts are not available right now.')

function actorOf(c: Context<AppEnv>): Actor {
  const session = c.get('session')
  return { userId: session?.userId ?? '', email: session?.email ?? '', role: session?.role ?? '', requestId: c.get('requestId') }
}

/** Answers a refusal with its code when the route declares that status; anything else is rethrown (a 500). */
function refused<S extends ClientAccountError['status']>(c: Context<AppEnv>, error: unknown, statuses: readonly S[]) {
  if (error instanceof ClientAccountError && (statuses as readonly number[]).includes(error.status)) {
    logLine('CLIENT_ACCOUNTS:refused', c.get('requestId'), { code: error.code })
    return failure(c, error.status as S, error.code, error.message, error.details)
  }
  throw error
}

export function registerClientAccounts(app: OpenAPIHono<AppEnv>) {
  app.openapi(createJointAccountRoute, async (c) => {
    const q = clientAccountQueriesFor(c.env)
    const edits = contactEditQueriesFor(c.env)
    if (!q || !edits) return unavailable(c)
    const actor = actorOf(c)
    try {
      const data = await createJointAccount(q, edits, c.req.valid('json'), actor, new Date().toISOString())
      logLine('CLIENT_ACCOUNTS:joint-created', actor.requestId, { client: data.clientNumber, members: data.members.length })
      return c.json({ ok: true as const, data, requestId: actor.requestId }, 201)
    } catch (error) {
      return refused(c, error, [422] as const)
    }
  })

  app.openapi(readClientAccountRoute, async (c) => {
    const q = clientAccountQueriesFor(c.env)
    if (!q) return unavailable(c)
    try {
      const data = await readAccount(q, c.req.valid('param').clientId)
      return c.json({ ok: true as const, data, requestId: c.get('requestId') }, 200)
    } catch (error) {
      return refused(c, error, [404] as const)
    }
  })

  app.openapi(saveClientAccountRoute, async (c) => {
    const q = clientAccountQueriesFor(c.env)
    if (!q) return unavailable(c)
    const actor = actorOf(c)
    try {
      const data = await saveAccount(q, c.req.valid('param').clientId, c.req.valid('json'), actor, new Date().toISOString())
      logLine('CLIENT_ACCOUNTS:saved', actor.requestId, { client: data.clientNumber, type: data.clientType, members: data.members.length })
      return c.json({ ok: true as const, data, requestId: actor.requestId }, 200)
    } catch (error) {
      return refused(c, error, [404, 409, 422] as const)
    }
  })
}
