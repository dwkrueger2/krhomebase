'use client'
// file: apps/web/features/ai-connector/api.client.ts
/**
 * AI connector keys' calls to the API (web patch 701, API patch 135; plan `docs/24_AI_Connector_Plan.md`; shapes in
 * `packages/contracts/src/aiConnector.ts`). A new key comes back once from `createAiKey` and is never logged here. The
 * pattern is Tidy with AI's (`features/note-cleanup/api.client.ts`).
 */

import { AiKeyCreatedData, AiKeyEntriesData, AiKeyRevokedData, AiKeysData, AiKeySkillDownloadData, AiKeyWipeData, ErrorEnvelope, successEnvelope, type CreateAiKeyBody } from '@krhomebase/contracts'
import type { z } from 'zod'
import { L } from '@/lib/KRUtilities'

/** A refused or failed call. */
export class AiConnectorApiError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly status: number,
  ) {
    super(message)
    this.name = 'AiConnectorApiError'
  }
}

const ERROR_SENTENCES: Record<string, string> = {
  MAINTENANCE_LOCKED: 'Changes are paused for maintenance. Try again later.',
  UNAUTHENTICATED: 'Your session has ended. Sign in again.',
  FORBIDDEN: 'You may not do this.',
  VALIDATION_FAILED: 'The label must be 2 to 24 characters on one line.',
  AI_CONNECTOR_UNAVAILABLE: 'AI keys are not available yet on this server.',
}

async function send<T extends z.ZodTypeAny>(schema: T, method: 'GET' | 'POST' | 'DELETE', path: string, body?: unknown): Promise<z.infer<T>> {
  let response: Response
  try {
    response = await fetch(path, {
      method,
      credentials: 'same-origin',
      cache: 'no-store',
      headers: body === undefined ? undefined : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    L(`[AI_KEYS_API:42] no reply method=${method} path=${path}`)
    throw new AiConnectorApiError('NETWORK_ERROR', 'KR Homebase could not be reached. Check the connection and try again.', 0)
  }
  const reply: unknown = await response.json().catch(() => null)
  const parsed = successEnvelope(schema).safeParse(reply)
  if (response.ok && parsed.success) return (parsed.data as { data: z.infer<T> }).data
  const refusal = ErrorEnvelope.safeParse(reply)
  const code = refusal.success ? refusal.data.error.code : 'UNEXPECTED_REPLY'
  L(`[AI_KEYS_API:50] refused method=${method} path=${path} status=${response.status} code=${code} requestId=${refusal.success ? (refusal.data.requestId ?? '-') : '-'}`)
  const own = refusal.success && code.startsWith('AI_KEY_') ? refusal.data.error.message : null
  throw new AiConnectorApiError(code, own ?? ERROR_SENTENCES[code] ?? 'The AI keys could not be read or saved.', response.status)
}

/** The person's keys; a super admin with `all` everyone's. */
export const fetchAiKeys = (all = false) => send(AiKeysData, 'GET', `/api/v1/ai-keys${all ? '?all=true' : ''}`)
/** Makes a key (with `replaces`, Update skill: in place of one of the person's own); the answer's `token` is shown once. */
export const createAiKey = (body: CreateAiKeyBody) => send(AiKeyCreatedData, 'POST', '/api/v1/ai-keys', body)
/** Notes the version of the Claude skill just downloaded with a key, for the list's Skill column. */
export const noteAiSkillDownload = (keyId: string, skillVersion: string) => send(AiKeySkillDownloadData, 'POST', `/api/v1/ai-keys/${encodeURIComponent(keyId)}/skill-download`, { skillVersion })
/** Revokes a key. */
export const revokeAiKey = (keyId: string) => send(AiKeyRevokedData, 'DELETE', `/api/v1/ai-keys/${encodeURIComponent(keyId)}`)
/** Deletes a key that has no entries (409 `AI_KEY_HAS_ENTRIES` when it has one). */
export const deleteAiKey = (keyId: string) => send(AiKeyRevokedData, 'DELETE', `/api/v1/ai-keys/${encodeURIComponent(keyId)}?permanent=true`)
/** The entries a key made. */
export const fetchAiKeyEntries = (keyId: string) => send(AiKeyEntriesData, 'GET', `/api/v1/ai-keys/${encodeURIComponent(keyId)}/entries`)
/** The wipe report (`confirm` false), or the wipe itself. */
export const wipeAiKeyEntries = (keyId: string, confirm: boolean) => send(AiKeyWipeData, 'POST', `/api/v1/ai-keys/${encodeURIComponent(keyId)}/wipe`, { confirm })
