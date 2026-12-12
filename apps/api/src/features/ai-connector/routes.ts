// file: apps/api/src/features/ai-connector/routes.ts
/**
 * AI connector keys and the calls a person's Claude or ChatGPT makes with one (API patch 135, migration 159; plan
 * `docs/24_AI_Connector_Plan.md`; the requester, Dec 10, 2026; shapes in `packages/contracts/src/aiConnector.ts`, rules
 * in `rules.ts`):
 *
 *   Owner routes (staff roles, `WORKSTREAM_ROLES`; the session):
 *     GET    /v1/ai-keys                    the person's keys; a super admin with all=true: everyone's
 *     POST   /v1/ai-keys                    makes a key and answers it once
 *                                            (`replaces`: Update skill, a new key for one of the person's own)
 *     DELETE /v1/ai-keys/{keyId}            revokes it (its owner, or a super admin); with permanent=true deletes it, when
 *                                            it has no entries
 *     POST   /v1/ai-keys/{keyId}/skill-download  notes the version of the Claude skill its owner just downloaded
 *     GET    /v1/ai-keys/{keyId}/entries    the entries it made, with why a wipe would keep each
 *     POST   /v1/ai-keys/{keyId}/wipe       the report (confirm false), or removes the entries (confirm true): the last 30
 *                                            days only, and a revoked or ended key only for 7 days after it stopped
 *
 *   Connector routes (`access: 'public'`: there is no session; the handler checks `x-kr-gateway: ai-connector`, which
 *   only the connector Worker `krhomebase-ai-connector` sets, and the bearer key, whose owner must be signed in now):
 *     GET    /v1/ai/connector               who the key belongs to, its label and limits
 *     GET    /v1/ai/clients?q=              up to 8 clients by name or number, with their open matters
 *     POST   /v1/ai/workstream-entries      adds one Email, Phone call or Note entry for a client
 *
 * All closed to outside tools. Every write is one batch with its audit row and passes the write gate. Entries are saved
 * by the WorkStream rules, so the change feed shows them on open screens within about 30 seconds.
 */

import {
  AI_APP_HEADER,
  AI_SKILL_VERSION_HEADER,
  AiClientSearchData,
  AiClientSearchQuery,
  AiConnectorWhoData,
  AiEntryBody,
  AiEntryData,
  AiKeyCreatedData,
  AiKeyEntriesData,
  AiKeyParams,
  AiKeyRevokedData,
  AiKeysData,
  AiKeySkillDownloadBody,
  AiKeySkillDownloadData,
  AiKeysQuery,
  AiKeyWipeBody,
  AiKeyWipeData,
  CreateAiKeyBody,
  ErrorEnvelope,
  RevokeAiKeyQuery,
  successEnvelope,
  type WorkstreamCreateBody,
} from '@krhomebase/contracts'
import type { OpenAPIHono } from '@hono/zod-openapi'
import type { Context } from 'hono'
import { defineRoute } from '../../platform/defineRoute.ts'
import { failure } from '../../platform/envelope.ts'
import { logLine } from '../../platform/log.ts'
import type { AppEnv } from '../../platform/types.ts'
import { workstreamQueriesFor, WorkstreamUnavailableError } from '../workstream/queries.ts'
import { createActivity, WORKSTREAM_ROLES, WorkstreamError } from '../workstream/rules.ts'
import { aiConnectorQueriesFor, AiConnectorUnavailableError, type AiConnectorQueries } from './queries.ts'
import { addEntry, AiConnectorError, authenticateKey, createKey, deleteKey, keyEntries, listKeys, recordCall, recordSkillDownload, revokeKey, searchClients, whoAmI, wipeEntries, type CreateEntry, type KeyActor } from './rules.ts'

const json = <T,>(schema: T) => ({ 'application/json': { schema } })
const STAFF = { roles: [...WORKSTREAM_ROLES] }
const UNAVAILABLE = 'AI_CONNECTOR_UNAVAILABLE'
const unavailableBody = { description: 'The AI connector tables cannot be read or written (AI_CONNECTOR_UNAVAILABLE; migration 159 or 162 not applied).', content: json(ErrorEnvelope) }
const notFoundBody = { description: 'No key of yours has that id (AI_KEY_NOT_FOUND).', content: json(ErrorEnvelope) }
/** What every connector call writes about the key itself. */
const USE_EFFECT = 'Writes ai_connector_key (last_used_at, last_app and last_skill_version, and revokes the keys it replaces, with their audit_log rows; on a refusal refusal_count, revoked at the runaway stop)'
/** The refusals every connector call can answer. */
const KEY_ERRORS = ['AI_CONNECTOR_ONLY', 'AI_KEY_INVALID', 'AI_KEY_OWNER_NOT_STAFF', 'AI_KEY_OWNER_SIGNED_OUT']
const keyRefusals = {
  401: { description: 'No key, or the key is unknown, revoked, stopped or ended (AI_KEY_INVALID).', content: json(ErrorEnvelope) },
  403: { description: 'Not through the AI connector (AI_CONNECTOR_ONLY); the owner is not active staff (AI_KEY_OWNER_NOT_STAFF) or not signed in now (AI_KEY_OWNER_SIGNED_OUT).', content: json(ErrorEnvelope) },
}

// ---------------------------------------------------------------------------------------------------------------------
// Owner routes
// ---------------------------------------------------------------------------------------------------------------------

export const listAiKeysRoute = defineRoute({
  method: 'get',
  path: '/v1/ai-keys',
  feature: 'ai-connector',
  summary: "The signed-in person's AI connector keys (never the keys themselves); a super admin with all=true lists everyone's.",
  access: STAFF,
  errors: [UNAVAILABLE],
  sideEffects: ['None'],
  request: { query: AiKeysQuery },
  responses: {
    200: { description: 'The keys, the limits and the connector address.', content: json(successEnvelope(AiKeysData)) },
    503: unavailableBody,
  },
})

export const createAiKeyRoute = defineRoute({
  method: 'post',
  path: '/v1/ai-keys',
  feature: 'ai-connector',
  summary: "Makes an AI connector key for the signed-in person and answers it once; only its SHA-256 is kept. With replaces (Update skill), it replaces one of the person's own active keys, which works until the new one is first used, at most 7 days. A person's labels are all different (a replacement keeps the older key's).",
  access: STAFF,
  errors: [UNAVAILABLE, 'AI_KEY_TOO_MANY', 'AI_KEY_LABEL_TAKEN', 'AI_KEY_NOT_FOUND', 'AI_KEY_NOT_ACTIVE', 'AI_KEY_REPLACED'],
  sideEffects: ['Writes ai_connector_key (insert; with replaces, the older key\'s expires_at)', 'Writes audit_log (resource ai-connector, CREATE; the label, never the key)'],
  request: { body: { content: json(CreateAiKeyBody), required: true } },
  responses: {
    200: { description: 'The key, with the key itself in token.', content: json(successEnvelope(AiKeyCreatedData)) },
    404: notFoundBody,
    409: { description: 'The person already has the most open keys (AI_KEY_TOO_MANY) or a key of that label (AI_KEY_LABEL_TAKEN); or the key to replace no longer works (AI_KEY_NOT_ACTIVE) or is already being replaced (AI_KEY_REPLACED).', content: json(ErrorEnvelope) },
    503: unavailableBody,
  },
})

export const revokeAiKeyRoute = defineRoute({
  method: 'delete',
  path: '/v1/ai-keys/{keyId}',
  feature: 'ai-connector',
  summary: 'Revokes an AI connector key: its owner, or a super admin for anyone. Its entries stay. With permanent=true it is deleted instead, only when it has no entries.',
  access: STAFF,
  errors: [UNAVAILABLE, 'AI_KEY_NOT_FOUND', 'AI_KEY_HAS_ENTRIES'],
  sideEffects: ['Writes ai_connector_key (revoked_at, revoked_reason; with permanent, the row is deleted)', 'Writes audit_log (resource ai-connector, REVOKE or DELETE)'],
  request: { params: AiKeyParams, query: RevokeAiKeyQuery },
  responses: {
    200: { description: 'The key after the change, or as it was before it was deleted.', content: json(successEnvelope(AiKeyRevokedData)) },
    404: notFoundBody,
    409: { description: 'With permanent: the key has entries (AI_KEY_HAS_ENTRIES).', content: json(ErrorEnvelope) },
    503: unavailableBody,
  },
})

export const aiKeySkillDownloadRoute = defineRoute({
  method: 'post',
  path: '/v1/ai-keys/{keyId}/skill-download',
  feature: 'ai-connector',
  summary: "Notes the version of the Claude skill the key's owner just downloaded with it (the browser builds the file; the key is not sent).",
  access: STAFF,
  errors: [UNAVAILABLE, 'AI_KEY_NOT_FOUND'],
  sideEffects: ['Writes ai_connector_key (skill_downloaded)', 'Writes audit_log (resource ai-connector, SKILL_DOWNLOAD)'],
  request: { params: AiKeyParams, body: { content: json(AiKeySkillDownloadBody), required: true } },
  responses: {
    200: { description: 'The key after the change.', content: json(successEnvelope(AiKeySkillDownloadData)) },
    404: notFoundBody,
    503: unavailableBody,
  },
})

export const aiKeyEntriesRoute = defineRoute({
  method: 'get',
  path: '/v1/ai-keys/{keyId}/entries',
  feature: 'ai-connector',
  summary: 'The WorkStream entries an AI connector key made (newest first, at most 500), each with why a wipe would keep it.',
  access: STAFF,
  errors: [UNAVAILABLE, 'AI_KEY_NOT_FOUND'],
  sideEffects: ['None'],
  request: { params: AiKeyParams },
  responses: {
    200: { description: 'The key and its entries.', content: json(successEnvelope(AiKeyEntriesData)) },
    404: notFoundBody,
    503: unavailableBody,
  },
})

export const wipeAiKeyEntriesRoute = defineRoute({
  method: 'post',
  path: '/v1/ai-keys/{keyId}/wipe',
  feature: 'ai-connector',
  summary: 'The wipe report of an AI connector key (confirm false), or removes its entries no person has changed (confirm true); changed entries are kept. Only entries of the last 30 days, and a revoked or ended key only for 7 days after it stopped.',
  access: STAFF,
  errors: [UNAVAILABLE, 'AI_KEY_NOT_FOUND', 'AI_KEY_WIPE_CLOSED'],
  sideEffects: ['Writes workstream_activity (delete of the key\'s unchanged entries, with confirm)', 'Writes audit_log (resource workstream: DELETE per entry and AI_WIPE)'],
  request: { params: AiKeyParams, body: { content: json(AiKeyWipeBody), required: true } },
  responses: {
    200: { description: 'The entries removed (or that would be) and kept.', content: json(successEnvelope(AiKeyWipeData)) },
    404: notFoundBody,
    409: { description: 'The key stopped more than 7 days ago (AI_KEY_WIPE_CLOSED).', content: json(ErrorEnvelope) },
    503: unavailableBody,
  },
})

// ---------------------------------------------------------------------------------------------------------------------
// Connector routes
// ---------------------------------------------------------------------------------------------------------------------

export const aiConnectorWhoRoute = defineRoute({
  method: 'get',
  path: '/v1/ai/connector',
  feature: 'ai-connector',
  summary: 'For the AI connector Worker only (x-kr-gateway: ai-connector, Authorization: Bearer <AI key>): whose key it is, its label, limits and the skill version.',
  access: 'public',
  errors: [UNAVAILABLE, ...KEY_ERRORS],
  sideEffects: [USE_EFFECT],
  responses: {
    200: { description: 'The key\'s owner and limits.', content: json(successEnvelope(AiConnectorWhoData)) },
    ...keyRefusals,
    503: unavailableBody,
  },
})

export const aiClientSearchRoute = defineRoute({
  method: 'get',
  path: '/v1/ai/clients',
  feature: 'ai-connector',
  summary: 'For the AI connector Worker only: up to 8 active clients by name or number, each with its open matters (numbers and titles only).',
  access: 'public',
  errors: [UNAVAILABLE, ...KEY_ERRORS],
  sideEffects: [USE_EFFECT],
  request: { query: AiClientSearchQuery },
  responses: {
    200: { description: 'The clients found.', content: json(successEnvelope(AiClientSearchData)) },
    ...keyRefusals,
    503: unavailableBody,
  },
})

export const aiWorkstreamEntryRoute = defineRoute({
  method: 'post',
  path: '/v1/ai/workstream-entries',
  feature: 'ai-connector',
  summary: "For the AI connector Worker only: adds one Email, Phone call or Note entry for a client as the key's owner, with the key's label; a repeated request key answers the entry already saved.",
  access: 'public',
  errors: [UNAVAILABLE, ...KEY_ERRORS, 'AI_KEY_LIMIT', 'AI_ENTRY_TIME_INVALID', 'AI_LINK_NOT_ALLOWED', 'AI_CLIENT_NOT_FOUND', 'AI_MATTER_NOT_FOUND', 'WORKSTREAM_GENERAL_MATTER_MISSING', 'WORKSTREAM_UNAVAILABLE'],
  sideEffects: ['Writes workstream_activity and ai_connector_entry (insert, one batch)', 'Writes audit_log (resource workstream, CREATE, naming the key)', USE_EFFECT],
  request: { body: { content: json(AiEntryBody), required: true } },
  responses: {
    200: { description: 'The entry saved (or saved before with the same request key).', content: json(successEnvelope(AiEntryData)) },
    ...keyRefusals,
    404: { description: 'No such client (AI_CLIENT_NOT_FOUND) or matter (AI_MATTER_NOT_FOUND).', content: json(ErrorEnvelope) },
    422: { description: 'The time is in the future or too far back (AI_ENTRY_TIME_INVALID), a link cannot be used (AI_LINK_NOT_ALLOWED), or the client has no .0 matter.', content: json(ErrorEnvelope) },
    429: { description: 'The key reached its hourly or daily limit (AI_KEY_LIMIT).', content: json(ErrorEnvelope) },
    503: unavailableBody,
  },
})

/** A refusal or an outage as the envelope; anything else is thrown on. */
function aiFailure(c: Context<AppEnv>, caught: unknown) {
  if (caught instanceof AiConnectorError) {
    logLine('AI_CONNECTOR:refused', c.get('requestId'), { code: caught.code })
    return failure(c, caught.status, caught.code, caught.message, caught.details)
  }
  if (caught instanceof WorkstreamError) return failure(c, caught.status, caught.code, caught.message, caught.details)
  if (caught instanceof AiConnectorUnavailableError || caught instanceof WorkstreamUnavailableError) {
    logLine('AI_CONNECTOR:unavailable', c.get('requestId'), { reason: caught.message.slice(0, 80) })
    return failure(c, 503, UNAVAILABLE, 'The AI connector is not available right now.')
  }
  throw caught
}

const valid = <T,>(c: Context<AppEnv>, part: 'param' | 'query' | 'json') => (c.req as any).valid(part) as T

/** Registers one owner route: the session's person, the queries, the envelope. */
function owner(app: OpenAPIHono<AppEnv>, route: ReturnType<typeof defineRoute>, tag: string, work: (q: AiConnectorQueries, actor: KeyActor, c: Context<AppEnv>) => Promise<unknown>) {
  app.openapi(route, (async (c: Context<AppEnv>) => {
    const queries = aiConnectorQueriesFor(c.env)
    const session = c.get('session')
    if (!queries || !session?.userId) return failure(c, 503, UNAVAILABLE, 'The AI connector is not available right now.')
    try {
      const actor: KeyActor = { userId: session.userId, email: session.email ?? null, role: session.role ?? null, requestId: c.get('requestId') }
      const data = await work(queries, actor, c)
      logLine(`AI_CONNECTOR:${tag}`, c.get('requestId'), { route: route.path })
      return c.json({ ok: true as const, data, requestId: c.get('requestId') }, 200)
    } catch (caught) {
      return aiFailure(c, caught)
    }
  }) as any)
}

/** The version of the downloaded skill that called, as the connector Worker sends it; null for anything that is not one. */
function skillVersionOf(c: Context<AppEnv>): string | null {
  const sent = c.req.header(AI_SKILL_VERSION_HEADER) ?? ''
  return /^\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(sent) ? sent : null
}

/** Registers one connector route: the key checked first (`authenticateKey`), its use noted (`recordCall`), then the work. */
function connector(app: OpenAPIHono<AppEnv>, route: ReturnType<typeof defineRoute>, tag: string, work: (q: AiConnectorQueries, caller: Awaited<ReturnType<typeof authenticateKey>>, c: Context<AppEnv>, now: Date) => Promise<unknown>) {
  app.openapi(route, (async (c: Context<AppEnv>) => {
    const queries = aiConnectorQueriesFor(c.env)
    if (!queries) return failure(c, 503, UNAVAILABLE, 'The AI connector is not available right now.')
    const now = new Date()
    try {
      const caller = await authenticateKey(queries, c.req.header('x-kr-gateway'), c.req.header('authorization'), now, c.get('requestId'))
      await recordCall(queries, caller, c.req.header(AI_APP_HEADER) ?? null, skillVersionOf(c), now)
      const data = await work(queries, caller, c, now)
      // The key's id only: never the key, a subject or a note.
      logLine(`AI_CONNECTOR:${tag}`, c.get('requestId'), { keyId: caller.key.id })
      return c.json({ ok: true as const, data, requestId: c.get('requestId') }, 200)
    } catch (caught) {
      return aiFailure(c, caught)
    }
  }) as any)
}

/** The WorkStream save for an AI entry: `createActivity` with the WorkStream's queries and no task port (no Task type). */
function entryCreatorFor(c: Context<AppEnv>): CreateEntry {
  return async (actor, body, link) => {
    const queries = workstreamQueriesFor(c.env)
    if (!queries) throw new WorkstreamUnavailableError(new Error('no database binding'))
    const createBody: WorkstreamCreateBody = { subgroup: body.subgroup, clientId: body.clientId, ...(body.matterId ? { matterId: body.matterId } : {}), title: body.title, note: body.note, ...(body.noteHtml ? { noteHtml: body.noteHtml } : {}), activityAt: body.activityAt }
    return createActivity(queries, actor, createBody, new Date().toISOString(), undefined, link)
  }
}

/** The web app's address (`KR_APP_BASE_URL`; `http://localhost:3011` under `pnpm dev`), for the address that opens an entry. */
function appBaseUrlOf(c: Context<AppEnv>): string {
  const set = c.env?.KR_APP_BASE_URL
  return typeof set === 'string' && set.trim() ? set.trim() : 'https://krhomebase.com'
}

/** Registers the nine routes. */
export function registerAiConnector(app: OpenAPIHono<AppEnv>) {
  owner(app, listAiKeysRoute, 'list', (q, actor, c) => listKeys(q, actor, valid<{ all?: string }>(c, 'query').all === 'true', new Date()))
  owner(app, createAiKeyRoute, 'create', (q, actor, c) => createKey(q, actor, valid(c, 'json'), new Date()))
  owner(app, revokeAiKeyRoute, 'revoke', (q, actor, c) =>
    (valid<{ permanent?: string }>(c, 'query').permanent === 'true' ? deleteKey : revokeKey)(q, actor, valid<{ keyId: string }>(c, 'param').keyId, new Date()),
  )
  owner(app, aiKeySkillDownloadRoute, 'skill-download', (q, actor, c) => recordSkillDownload(q, actor, valid<{ keyId: string }>(c, 'param').keyId, valid<{ skillVersion: string }>(c, 'json').skillVersion, new Date()))
  owner(app, aiKeyEntriesRoute, 'entries', (q, actor, c) => keyEntries(q, actor, valid<{ keyId: string }>(c, 'param').keyId, new Date()))
  owner(app, wipeAiKeyEntriesRoute, 'wipe', (q, actor, c) => wipeEntries(q, actor, valid<{ keyId: string }>(c, 'param').keyId, valid(c, 'json'), new Date()))

  connector(app, aiConnectorWhoRoute, 'who', async (_q, caller, c) => whoAmI(caller, skillVersionOf(c)))
  connector(app, aiClientSearchRoute, 'clients', (q, caller, c) => searchClients(q, caller, valid<{ q: string }>(c, 'query').q))
  connector(app, aiWorkstreamEntryRoute, 'entry', (q, caller, c, now) => addEntry(q, caller, valid(c, 'json'), now, entryCreatorFor(c), { appBaseUrl: appBaseUrlOf(c), skillVersion: skillVersionOf(c) }))
}
