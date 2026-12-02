'use client'
// file: apps/web/features/billing-note/api.client.ts
/**
 * The AI billing note's calls to the API from the browser (web patch 609; shapes and decisions in
 * `packages/contracts/src/billingNote.ts`):
 *
 *   GET  /api/v1/firm/billing-note-ai                 the firm's settings and GPT instructions (every staff role)
 *   PUT  /api/v1/firm/billing-note-ai                 change them (super admin)
 *   POST /api/v1/workstream/billing-note-suggestion   ask the AI model for one suggestion (every staff role)
 *   POST /api/v1/firm/billing-note-ai/test            test the instructions on a chosen model (super admin)
 *
 * Replies are checked against the shared contract; a failure throws `BillingNoteApiError` with a plain sentence, the
 * API's reason code (`detail`: the GPT Worker's code, for example `GPT_WORKER_TIMEOUT`) and the request id, so the test
 * dialog can show why. The note text sent is never logged here.
 */

import {
  BillingNoteAiData,
  BillingNoteSuggestionData,
  BillingNoteTestData,
  ErrorEnvelope,
  successEnvelope,
  type BillingNoteAiUpdateBody,
  type BillingNoteSuggestionBody,
  type BillingNoteTestBody,
  type GptDiagnosis,
} from '@krhomebase/contracts'
import type { z } from 'zod'
import { readDiagnosis } from '@/features/gpt/gptDiagnosis'
import { L } from '@/lib/KRUtilities'

/** A refused or failed billing note call. */
export class BillingNoteApiError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly status: number,
    /** The reason code the API gave in `details` (the GPT Worker's code), when it gave one. */
    readonly detail: string | null = null,
    readonly requestId: string | null = null,
    /** What went wrong, for the test only (web patch 612; super admin). */
    readonly diagnosis: GptDiagnosis | null = null,
  ) {
    super(message)
    this.name = 'BillingNoteApiError'
  }
}

/**
 * Sentences for the codes a person can act on; the API's own message is used for the billing note's own codes (the
 * model failures included: their message says why, for example that the model took more than 90 seconds).
 */
const ERROR_SENTENCES: Record<string, string> = {
  BILLING_NOTE_UNAVAILABLE: 'The AI billing note is not available right now.',
  MAINTENANCE_LOCKED: 'Changes are paused for maintenance. Try again later.',
  UNAUTHENTICATED: 'Your session has ended. Sign in again.',
  FORBIDDEN: 'You may not do this.',
  VALIDATION_FAILED: 'One of the values was not accepted.',
}

async function send<T extends z.ZodTypeAny>(schema: T, method: 'GET' | 'PUT' | 'POST', path: string, body?: unknown): Promise<z.infer<T>> {
  let response: Response
  try {
    response = await fetch(path, {
      method,
      credentials: 'same-origin',
      cache: 'no-store',
      headers: body === undefined ? undefined : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch (error) {
    L(`[BILLING_NOTE_API:58] network failure method=${method} path=${path} error=${error instanceof Error ? error.message.slice(0, 80) : 'unknown'}`)
    throw new BillingNoteApiError('NETWORK_ERROR', 'KR Homebase could not be reached. Check the connection and try again.', 0)
  }
  const reply: unknown = await response.json().catch(() => null)
  const parsed = successEnvelope(schema).safeParse(reply)
  if (response.ok && parsed.success) return (parsed.data as { data: z.infer<T> }).data
  const refusal = ErrorEnvelope.safeParse(reply)
  const code = refusal.success ? refusal.data.error.code : 'UNEXPECTED_REPLY'
  const requestId = refusal.success ? (refusal.data.requestId ?? '-') : '-'
  L(`[BILLING_NOTE_API:67] refused method=${method} path=${path} status=${response.status} code=${code} requestId=${requestId}`)
  const own = refusal.success && code.startsWith('BILLING_NOTE_') && !ERROR_SENTENCES[code] ? refusal.data.error.message : null
  const details = refusal.success ? (refusal.data.error.details as { reason?: unknown; workerError?: unknown } | undefined) : undefined
  const detail = typeof details?.reason === 'string' ? details.reason : typeof details?.workerError === 'string' ? details.workerError : null
  throw new BillingNoteApiError(code, own ?? ERROR_SENTENCES[code] ?? 'The AI billing note request did not complete.', response.status, detail, requestId === '-' ? null : requestId, readDiagnosis(refusal.success ? refusal.data.error.details : null))
}

/** The firm's settings and instructions file. */
export const fetchBillingNoteAi = () => send(BillingNoteAiData, 'GET', '/api/v1/firm/billing-note-ai')
/** Changes the settings and/or uploads the instructions (super admin). */
export const saveBillingNoteAi = (body: BillingNoteAiUpdateBody) => send(BillingNoteAiData, 'PUT', '/api/v1/firm/billing-note-ai', body)
/** Asks the AI model for one suggestion. Writes no time entry. */
export const suggestBillingNote = (body: BillingNoteSuggestionBody) => send(BillingNoteSuggestionData, 'POST', '/api/v1/workstream/billing-note-suggestion', body)
/** Tests the billing note on a chosen model with a sample note (super admin). Writes no time entry. */
export const testBillingNote = (body: BillingNoteTestBody) => send(BillingNoteTestData, 'POST', '/api/v1/firm/billing-note-ai/test', body)
