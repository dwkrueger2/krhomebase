// file: apps/api/src/features/billing-note/routes.ts
/**
 * The AI billing note (API patch 72; the requester's plan, approved Dec 1, 2026). Shapes and decisions in
 * `packages/contracts/src/billingNote.ts`; the steps of a suggestion in the header of `rules.ts`.
 *
 *   GET  /v1/firm/billing-note-ai                 the firm's settings and GPT instructions (every staff role)
 *   PUT  /v1/firm/billing-note-ai                 change the settings and/or upload the instructions (super admin)
 *   POST /v1/workstream/billing-note-suggestion   ask the firm's AI model for one suggestion (every staff role)
 *   POST /v1/firm/billing-note-ai/test            test the instructions on a chosen model with a sample note (super admin)
 *
 * The instructions file lives in R2 (`platform/aiInstructions.ts`, binding `DOCUMENTS`); the settings in the `lookup`
 * row `lk_kr_billing_note_ai`. The model is reached only through `platform/gptGenerate.ts` (the GPT models Worker).
 * Outside tools: closed. The note text is never logged or audited.
 *
 * Dec 1, 2026: both model calls wait `BILLING_NOTE_TIMEOUT_MS` (90 seconds) for the GPT Worker, and a failure carries
 * the Worker's reason code in `details` (`reason` or `workerError`; codes only, never text), so the screens can say why.
 */

import {
  BillingNoteAiData,
  BillingNoteAiUpdateBody,
  BillingNoteSuggestionBody,
  BillingNoteSuggestionData,
  BillingNoteTestBody,
  BillingNoteTestData,
  ErrorEnvelope,
  successEnvelope,
} from '@krhomebase/contracts'
import type { OpenAPIHono } from '@hono/zod-openapi'
import type { Context } from 'hono'
import { aiInstructionKey, aiInstructionStorageFor, AiInstructionStorageError } from '../../platform/aiInstructions.ts'
import { defineRoute } from '../../platform/defineRoute.ts'
import { failure } from '../../platform/envelope.ts'
import { diagnoseGptFailure, type GptAttempt } from '../gpt/diagnosis.ts'
import { generateGptText, reportGptRefusal } from '../../platform/gptGenerate.ts'
import { gptWorkerConfigFrom, GptWorkerCommandError, GptWorkerUnavailableError } from '../../platform/gptWorkerClient.ts'
import { logLine } from '../../platform/log.ts'
import type { AppEnv } from '../../platform/types.ts'
import { gptQueriesFor } from '../gpt/queries.ts'
import { loadConnectionByCode, loadModelChoices, type GptActor } from '../gpt/rules.ts'
import { preferenceQueriesFor } from '../preferences/queries.ts'
import { loadPreferences } from '../preferences/rules.ts'
import { WORKSTREAM_ROLES } from '../workstream/rules.ts'
import { BILLING_NOTE_AI_LOOKUP_ID, billingNoteQueriesFor, BillingNoteUnavailableError } from './queries.ts'
import { BILLING_NOTE_TIMEOUT_MS, BillingNoteError, readBillingNoteSettings, settingsJson, suggestBillingNote, testBillingNote } from './rules.ts'

const json = <T,>(schema: T) => ({ 'application/json': { schema } })
const STAFF = { roles: [...WORKSTREAM_ROLES] }
const SUPER_ADMIN = { roles: ['super_admin'] } as const
const unavailable503 = { description: 'The settings, the instructions or the AI model cannot be reached right now (BILLING_NOTE_UNAVAILABLE, BILLING_NOTE_MODEL_UNAVAILABLE).', content: json(ErrorEnvelope) }

export const billingNoteAiRoute = defineRoute({
  method: 'get',
  path: '/v1/firm/billing-note-ai',
  feature: 'billing-note',
  summary: "The AI billing note's firm settings and the firm's GPT instructions file (Markdown).",
  access: STAFF,
  errors: ['BILLING_NOTE_UNAVAILABLE'],
  sideEffects: ['None'],
  responses: { 200: { description: 'The settings (defaults until saved) and the instructions.', content: json(successEnvelope(BillingNoteAiData)) }, 503: unavailable503 },
})

export const saveBillingNoteAiRoute = defineRoute({
  method: 'put',
  path: '/v1/firm/billing-note-ai',
  feature: 'billing-note',
  summary: "Changes the AI billing note's settings and/or uploads the firm's GPT instructions file (the earlier file is kept in the history folder).",
  access: SUPER_ADMIN,
  errors: ['BILLING_NOTE_UNAVAILABLE'],
  sideEffects: ['Writes lookup (row lk_kr_billing_note_ai)', 'Writes R2 DOCUMENTS (firm-settings/ai-instructions/billing-note.md and its history)', 'Writes audit_log'],
  request: { body: { content: json(BillingNoteAiUpdateBody), required: true } },
  responses: { 200: { description: 'The settings and instructions after the change.', content: json(successEnvelope(BillingNoteAiData)) }, 503: unavailable503 },
})

export const billingNoteSuggestionRoute = defineRoute({
  method: 'post',
  path: '/v1/workstream/billing-note-suggestion',
  feature: 'billing-note',
  summary: "Asks the person's AI model (else the firm default) for a billing description, hours and category from a WorkStream note, with the client's past entries that sound similar. Writes no time entry.",
  access: STAFF,
  errors: ['BILLING_NOTE_AI_OFF', 'BILLING_NOTE_LIMIT', 'BILLING_NOTE_CLIENT_NOT_FOUND', 'BILLING_NOTE_MATTER_NOT_FOR_CLIENT', 'BILLING_NOTE_NO_MODEL', 'BILLING_NOTE_REPLY_UNREADABLE', 'BILLING_NOTE_MODEL_FAILED', 'BILLING_NOTE_MODEL_UNAVAILABLE', 'BILLING_NOTE_UNAVAILABLE'],
  sideEffects: ['Calls the GPT models Worker (service binding GPT_WORKER; writes its usage row)', 'Reads R2 DOCUMENTS (the instructions file)', 'Writes audit_log'],
  request: { body: { content: json(BillingNoteSuggestionBody), required: true } },
  responses: {
    200: { description: 'The suggestion, the model used and what was sent.', content: json(successEnvelope(BillingNoteSuggestionData)) },
    404: { description: 'No such client account (BILLING_NOTE_CLIENT_NOT_FOUND).', content: json(ErrorEnvelope) },
    409: { description: 'The feature is off, or no AI model is set up (BILLING_NOTE_AI_OFF, BILLING_NOTE_NO_MODEL).', content: json(ErrorEnvelope) },
    422: { description: 'The matter is not the client\'s (BILLING_NOTE_MATTER_NOT_FOR_CLIENT).', content: json(ErrorEnvelope) },
    429: { description: 'The person reached the firm\'s hourly limit (BILLING_NOTE_LIMIT).', content: json(ErrorEnvelope) },
    502: { description: 'The model failed or answered in another form (BILLING_NOTE_MODEL_FAILED, BILLING_NOTE_REPLY_UNREADABLE).', content: json(ErrorEnvelope) },
    503: unavailable503,
  },
})

export const billingNoteTestRoute = defineRoute({
  method: 'post',
  path: '/v1/firm/billing-note-ai/test',
  feature: 'billing-note',
  summary: "Tests the billing note on a chosen model (or the firm default): an editable sample note with the firm's GPT instructions and, if asked, made-up past entries; no client's records. Answers the reply as written, the messages sent and the times.",
  access: SUPER_ADMIN,
  errors: ['BILLING_NOTE_NO_MODEL', 'BILLING_NOTE_MODEL_FAILED', 'BILLING_NOTE_MODEL_UNAVAILABLE', 'BILLING_NOTE_UNAVAILABLE'],
  sideEffects: ['Calls the GPT models Worker (service binding GPT_WORKER; writes its usage row)', 'Reads R2 DOCUMENTS (the instructions file)', 'Writes audit_log'],
  request: { body: { content: json(BillingNoteTestBody), required: true } },
  responses: {
    200: { description: 'The reply (read as a suggestion when it can be), the messages sent, tokens, cost and times.', content: json(successEnvelope(BillingNoteTestData)) },
    409: { description: 'The model was not found or cannot be called (BILLING_NOTE_NO_MODEL).', content: json(ErrorEnvelope) },
    502: { description: 'The model failed (BILLING_NOTE_MODEL_FAILED).', content: json(ErrorEnvelope) },
    503: unavailable503,
  },
})

const UNAVAILABLE = 'The AI billing note is not available right now.'

/**
 * Maps a refusal to its reply; anything else is thrown on. `attempt` (the test, super admin only) adds the diagnosis with
 * the provider's own words; a suggestion never carries it.
 */
function billingNoteFailure(c: Context<AppEnv>, error: unknown, attempt: GptAttempt | null = null) {
  const requestId = c.get('requestId')
  const diagnosis = attempt ? diagnoseGptFailure(error, attempt) : null
  if (error instanceof BillingNoteError) return failure(c, error.status, error.code, error.message)
  if (error instanceof GptWorkerUnavailableError) {
    logLine('BILLING_NOTE:model_unavailable', requestId, { reason: error.reason })
    const message = error.reason === 'GPT_WORKER_TIMEOUT'
      ? `The AI model took more than ${BILLING_NOTE_TIMEOUT_MS / 1000} seconds to answer. Try again, or choose a faster model or a lower thinking level.`
      : `The AI model cannot be reached right now (${error.reason}).`
    return failure(c, 503, 'BILLING_NOTE_MODEL_UNAVAILABLE', message, { reason: error.reason, ...(diagnosis ? { diagnosis } : {}) })
  }
  if (error instanceof GptWorkerCommandError) {
    logLine('BILLING_NOTE:model_failed', requestId, { workerError: error.code })
    return failure(c, 502, 'BILLING_NOTE_MODEL_FAILED', `The AI model did not answer (${error.code}). Try again, or choose another model.`, { workerError: error.code, ...(diagnosis ? { diagnosis } : {}) })
  }
  if (error instanceof BillingNoteUnavailableError || error instanceof AiInstructionStorageError) {
    logLine('BILLING_NOTE:unavailable', requestId, { error: error.message })
    return failure(c, 503, 'BILLING_NOTE_UNAVAILABLE', UNAVAILABLE)
  }
  throw error
}

/** The settings and the instructions file, as the GET and PUT answer them. */
async function currentData(c: Context<AppEnv>): Promise<BillingNoteAiData> {
  const queries = billingNoteQueriesFor(c.env)
  if (!queries) throw new BillingNoteUnavailableError('krhomebase binding missing')
  const storage = aiInstructionStorageFor(c.env as { DOCUMENTS?: R2Bucket })
  const [row, file] = await Promise.all([queries.settingsRow(), storage ? storage.read('billing-note') : Promise.resolve(null)])
  return {
    settings: readBillingNoteSettings(row?.description),
    instructions: file ? { exists: true, markdown: file.markdown, updatedAt: file.updatedAt, updatedByName: file.updatedByName } : { exists: false, markdown: '', updatedAt: null, updatedByName: null },
    canEdit: c.get('session')?.role === 'super_admin',
  }
}

export function registerBillingNote(app: OpenAPIHono<AppEnv>) {
  app.openapi(billingNoteAiRoute, (async (c: Context<AppEnv>) => {
    try {
      return c.json({ ok: true as const, data: await currentData(c), requestId: c.get('requestId') }, 200)
    } catch (error) {
      return billingNoteFailure(c, error)
    }
  }) as any)

  app.openapi(saveBillingNoteAiRoute, (async (c: Context<AppEnv>) => {
    const requestId = c.get('requestId')
    const session = c.get('session')
    try {
      const body = (c.req as any).valid('json') as BillingNoteAiUpdateBody
      const queries = billingNoteQueriesFor(c.env)
      if (!queries) throw new BillingNoteUnavailableError('krhomebase binding missing')
      const now = new Date().toISOString()
      const actor = { requestId, actorUserId: session?.userId ?? null, actorEmail: session?.email ?? null, actorRole: session?.role ?? null, resource: 'firm_details' }
      if (body.settings) {
        await queries.saveSettings(settingsJson(body.settings), now, { ...actor, action: 'UPDATE', targetTable: 'lookup', targetId: BILLING_NOTE_AI_LOOKUP_ID, newJson: body.settings })
        logLine('BILLING_NOTE:settings_saved', requestId, { enabled: body.settings.enabled })
      }
      if (body.instructionsMarkdown !== undefined) {
        const storage = aiInstructionStorageFor(c.env as { DOCUMENTS?: R2Bucket })
        if (!storage) throw new BillingNoteUnavailableError('DOCUMENTS binding missing')
        const { historyKey } = await storage.write('billing-note', body.instructionsMarkdown, { userId: session?.userId ?? '', name: session?.displayName ?? session?.email ?? '' }, now)
        await queries.audit({ ...actor, action: 'AI_INSTRUCTIONS', targetTable: 'r2', targetId: aiInstructionKey('billing-note'), newJson: { characters: body.instructionsMarkdown.length, historyKey } })
        logLine('BILLING_NOTE:instructions_saved', requestId, { characters: body.instructionsMarkdown.length })
      }
      return c.json({ ok: true as const, data: await currentData(c), requestId }, 200)
    } catch (error) {
      return billingNoteFailure(c, error)
    }
  }) as any)

  app.openapi(billingNoteSuggestionRoute, (async (c: Context<AppEnv>) => {
    const requestId = c.get('requestId')
    const session = c.get('session')
    try {
      const body = (c.req as any).valid('json') as BillingNoteSuggestionBody
      const queries = billingNoteQueriesFor(c.env)
      const gpt = gptQueriesFor(c.env as any)
      const config = gptWorkerConfigFrom(c.env as any)
      if (!queries) throw new BillingNoteUnavailableError('krhomebase binding missing')
      if (!gpt || !config) throw new GptWorkerUnavailableError('GPT_WORKER binding or KR_GPT_WORKER_SECRET missing')
      const actor = { userId: session?.userId ?? '', email: session?.email ?? null, role: session?.role ?? null, requestId }
      const gptActor: GptActor = actor
      // The person's own model (User Settings → Preferences); unreadable preferences mean the firm default.
      let personalModelCode: string | null = null
      const preferences = preferenceQueriesFor(c.env)
      if (preferences && actor.userId) {
        try {
          personalModelCode = (await loadPreferences(preferences, actor.userId)).preferences.aiModelCode
        } catch (error) {
          logLine('BILLING_NOTE:preferences_unavailable', requestId, { error: error instanceof Error ? error.message : String(error) })
        }
      }
      const storage = aiInstructionStorageFor(c.env as { DOCUMENTS?: R2Bucket })
      logLine('BILLING_NOTE:suggest:start', requestId, { clientId: body.clientId, pastBilling: body.context.pastBilling, workstreamMonths: body.context.workstreamMonths })
      const data = await suggestBillingNote(
        {
          queries,
          readInstructions: () => (storage ? storage.read('billing-note') : Promise.resolve(null)),
          listModels: () => loadModelChoices(gpt, gptActor),
          connectionByCode: (code) => loadConnectionByCode(gpt, gptActor, code),
          generate: (request) => generateGptText({ ...config, timeoutMs: BILLING_NOTE_TIMEOUT_MS }, request),
          // API patch 134: a reply the GPT Worker read as usable but this feature could not, reported in the background.
          reportRefusal: async (refusal) => {
            const report = reportGptRefusal(config, { requestId, purpose: 'billing-note-suggestion', moduleName: 'krhomebase/workstream/billing-note', ...refusal })
            try {
              c.executionCtx.waitUntil(report)
            } catch {
              await report
            }
          },
          personalModelCode,
          now: new Date(),
        },
        actor,
        body,
      )
      logLine('BILLING_NOTE:suggest:done', requestId, { gptCode: data.model.gptCode, totalTokens: data.totalTokens, similar: data.similarEntries.length })
      return c.json({ ok: true as const, data, requestId }, 200)
    } catch (error) {
      return billingNoteFailure(c, error)
    }
  }) as any)

  app.openapi(billingNoteTestRoute, (async (c: Context<AppEnv>) => {
    const requestId = c.get('requestId')
    const session = c.get('session')
    let attempt: GptAttempt | null = null
    try {
      const body = (c.req as any).valid('json') as BillingNoteTestBody
      const queries = billingNoteQueriesFor(c.env)
      const gpt = gptQueriesFor(c.env as any)
      const config = gptWorkerConfigFrom(c.env as any)
      if (!queries) throw new BillingNoteUnavailableError('krhomebase binding missing')
      if (!gpt || !config) throw new GptWorkerUnavailableError('GPT_WORKER binding or KR_GPT_WORKER_SECRET missing')
      const actor = { userId: session?.userId ?? '', email: session?.email ?? null, role: session?.role ?? null, requestId }
      const gptActor: GptActor = actor
      const storage = aiInstructionStorageFor(c.env as { DOCUMENTS?: R2Bucket })
      logLine('BILLING_NOTE:test:start', requestId, { gptCode: body.gptCode ?? 'default', samplePastEntries: body.samplePastEntries })
      const data = await testBillingNote(
        {
          readInstructions: () => (storage ? storage.read('billing-note') : Promise.resolve(null)),
          listModels: () => loadModelChoices(gpt, gptActor),
          connectionByCode: (code) => loadConnectionByCode(gpt, gptActor, code),
          generate: (request) => generateGptText({ ...config, timeoutMs: BILLING_NOTE_TIMEOUT_MS }, request),
          audit: (entry) => queries.audit(entry),
          clock: () => Date.now(),
          onAttempt: (tried) => {
            attempt = { ...tried, sent: null }
          },
        },
        actor,
        body,
      )
      logLine('BILLING_NOTE:test:done', requestId, { gptCode: data.model.gptCode, totalTokens: data.totalTokens, readable: data.suggestion !== null, elapsedMs: data.elapsedMs })
      return c.json({ ok: true as const, data, requestId }, 200)
    } catch (error) {
      return billingNoteFailure(c, error, attempt)
    }
  }) as any)
}
