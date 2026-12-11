// file: apps/api/src/features/contact-reading/routes.ts
/**
 * Read with AI (API patch 87; the requester's plan, approved Dec 2, 2026). Shapes and decisions in
 * `packages/contracts/src/contactReading.ts`; the steps in the header of `rules.ts`.
 *
 *   GET  /v1/firm/contact-reading        the settings (every staff role)
 *   PUT  /v1/firm/contact-reading        change them (super admin)
 *   POST /v1/contacts/read-text          read one pasted text (the roles and permission of Add contact)
 *   POST /v1/firm/contact-reading/test   try it with a sample on a chosen model (super admin)
 *
 * The model is reached only through `platform/gptGenerate.ts`. Outside tools: closed. The pasted text and the answer are
 * never logged, audited or stored.
 */

import { ContactReadingBody, ContactReadingData, ContactReadingSettingsData, ContactReadingTestBody, ContactReadingTestData, ContactReadingUpdateBody, ErrorEnvelope, successEnvelope } from '@krhomebase/contracts'
import type { OpenAPIHono } from '@hono/zod-openapi'
import type { Context } from 'hono'
import { defineRoute } from '../../platform/defineRoute.ts'
import { failure } from '../../platform/envelope.ts'
import { generateGptText, reportGptRefusal } from '../../platform/gptGenerate.ts'
import { gptWorkerConfigFrom, GptWorkerCommandError, GptWorkerUnavailableError } from '../../platform/gptWorkerClient.ts'
import { logLine } from '../../platform/log.ts'
import type { AppEnv } from '../../platform/types.ts'
import { OFFICE_WRITE_ROLES } from '../contact-edits/routes.ts'
import { diagnoseGptFailure, type GptAttempt } from '../gpt/diagnosis.ts'
import { gptQueriesFor } from '../gpt/queries.ts'
import { loadConnectionByCode, loadModelChoices } from '../gpt/rules.ts'
import { preferenceQueriesFor } from '../preferences/queries.ts'
import { loadPreferences } from '../preferences/rules.ts'
import { WORKSTREAM_ROLES } from '../workstream/rules.ts'
import { CONTACT_READING_LOOKUP_ID, contactReadingQueriesFor, ContactReadingUnavailableError } from './queries.ts'
import { CONTACT_READING_TIMEOUT_MS, ContactReadingError, contactReadingSettingsJson, readContactReadingSettings, readContactTextWithAi, testContactReading, type ContactReadingActor } from './rules.ts'

const json = <T,>(schema: T) => ({ 'application/json': { schema } })
const errorBody = (description: string) => ({ description, content: json(ErrorEnvelope) })
const STAFF = { roles: [...WORKSTREAM_ROLES] }
const SUPER_ADMIN = { roles: ['super_admin'] } as const
const unavailable503 = errorBody('The settings or the AI model cannot be reached right now (CONTACT_READING_UNAVAILABLE, CONTACT_READING_MODEL_UNAVAILABLE).')

export const contactReadingSettingsRoute = defineRoute({
  method: 'get',
  path: '/v1/firm/contact-reading',
  feature: 'contact-reading',
  summary: "Read with AI's firm settings.",
  access: STAFF,
  errors: ['CONTACT_READING_UNAVAILABLE'],
  sideEffects: ['None'],
  responses: { 200: { description: 'The settings (defaults until saved).', content: json(successEnvelope(ContactReadingSettingsData)) }, 503: unavailable503 },
})

export const saveContactReadingSettingsRoute = defineRoute({
  method: 'put',
  path: '/v1/firm/contact-reading',
  feature: 'contact-reading',
  summary: "Changes Read with AI's firm settings.",
  access: SUPER_ADMIN,
  errors: ['CONTACT_READING_UNAVAILABLE'],
  sideEffects: ['Writes lookup (row lk_kr_contact_reading)', 'Writes audit_log'],
  request: { body: { content: json(ContactReadingUpdateBody), required: true } },
  responses: { 200: { description: 'The settings after the change.', content: json(successEnvelope(ContactReadingSettingsData)) }, 503: unavailable503 },
})

export const readContactTextRoute = defineRoute({
  method: 'post',
  path: '/v1/contacts/read-text',
  feature: 'contact-reading',
  summary: "Asks the person's AI model (else the firm default) to read pasted text into contact fields; values not in the text are left out. Creates nothing; the text is not kept.",
  access: { roles: OFFICE_WRITE_ROLES },
  permission: { resource: 'contacts', action: 'create' },
  errors: ['CONTACT_READING_OFF', 'CONTACT_READING_LIMIT', 'CONTACT_READING_NO_MODEL', 'CONTACT_READING_REPLY_UNREADABLE', 'CONTACT_READING_MODEL_FAILED', 'CONTACT_READING_MODEL_UNAVAILABLE', 'CONTACT_READING_UNAVAILABLE'],
  sideEffects: ['Calls the GPT models Worker (service binding GPT_WORKER; writes its usage row)', 'Writes audit_log'],
  request: { body: { content: json(ContactReadingBody), required: true } },
  responses: {
    200: { description: 'The fields found in the text, the model used and its cost.', content: json(successEnvelope(ContactReadingData)) },
    409: errorBody('It is switched off, or no AI model is set up (CONTACT_READING_OFF, CONTACT_READING_NO_MODEL).'),
    429: errorBody("The person reached the firm's hourly limit (CONTACT_READING_LIMIT)."),
    502: errorBody('The model failed or answered in another form (CONTACT_READING_MODEL_FAILED, CONTACT_READING_REPLY_UNREADABLE).'),
    503: unavailable503,
  },
})

export const contactReadingTestRoute = defineRoute({
  method: 'post',
  path: '/v1/firm/contact-reading/test',
  feature: 'contact-reading',
  summary: 'Tries Read with AI on a chosen model (or the firm default) with an editable made-up sample. Answers the reply as written, the messages sent and the times.',
  access: SUPER_ADMIN,
  errors: ['CONTACT_READING_NO_MODEL', 'CONTACT_READING_MODEL_FAILED', 'CONTACT_READING_MODEL_UNAVAILABLE', 'CONTACT_READING_UNAVAILABLE'],
  sideEffects: ['Calls the GPT models Worker (service binding GPT_WORKER; writes its usage row)', 'Writes audit_log'],
  request: { body: { content: json(ContactReadingTestBody), required: true } },
  responses: {
    200: { description: 'The reading, the reply, the messages sent, tokens, cost and times.', content: json(successEnvelope(ContactReadingTestData)) },
    409: errorBody('The model was not found or cannot be called (CONTACT_READING_NO_MODEL).'),
    502: errorBody('The model failed (CONTACT_READING_MODEL_FAILED).'),
    503: unavailable503,
  },
})

/** Maps a refusal to its reply; anything else is thrown on. `attempt` (the test) adds the diagnosis with the provider's words. */
function contactReadingFailure(c: Context<AppEnv>, error: unknown, attempt: GptAttempt | null = null) {
  const requestId = c.get('requestId')
  const diagnosis = attempt ? diagnoseGptFailure(error, attempt) : null
  if (error instanceof ContactReadingError) return failure(c, error.status, error.code, error.message)
  if (error instanceof GptWorkerUnavailableError) {
    logLine('CONTACT_READING:model_unavailable', requestId, { reason: error.reason })
    const message = error.reason === 'GPT_WORKER_TIMEOUT'
      ? `The AI model took more than ${CONTACT_READING_TIMEOUT_MS / 1000} seconds to answer. Try again, or choose a faster model.`
      : `The AI model cannot be reached right now (${error.reason}).`
    return failure(c, 503, 'CONTACT_READING_MODEL_UNAVAILABLE', message, { reason: error.reason, ...(diagnosis ? { diagnosis } : {}) })
  }
  if (error instanceof GptWorkerCommandError) {
    logLine('CONTACT_READING:model_failed', requestId, { workerError: error.code })
    // The live GPT Worker is shared with local development, so it can be older than this code.
    const message = error.code === 'VALIDATION_PURPOSE_NOT_ALLOWED'
      ? 'Read with AI is waiting for a new version of the GPT Worker. Nothing was sent to the AI model.'
      : `The AI model did not answer (${error.code}). Try again, or choose another model.`
    return failure(c, 502, 'CONTACT_READING_MODEL_FAILED', message, { workerError: error.code, ...(diagnosis ? { diagnosis } : {}) })
  }
  if (error instanceof ContactReadingUnavailableError) {
    logLine('CONTACT_READING:unavailable', requestId, { error: error.message })
    return failure(c, 503, 'CONTACT_READING_UNAVAILABLE', 'Read with AI is not available right now.')
  }
  throw error
}

function actorOf(c: Context<AppEnv>): ContactReadingActor {
  const session = c.get('session')
  return { userId: session?.userId ?? '', email: session?.email ?? null, role: session?.role ?? null, requestId: c.get('requestId') }
}

function queriesOf(c: Context<AppEnv>) {
  const queries = contactReadingQueriesFor(c.env)
  if (!queries) throw new ContactReadingUnavailableError('krhomebase binding missing')
  return queries
}

/** The model list and the call, for a reading or a test. */
function modelsOf(c: Context<AppEnv>, actor: ContactReadingActor) {
  const gpt = gptQueriesFor(c.env as any)
  const config = gptWorkerConfigFrom(c.env as any)
  if (!gpt || !config) throw new GptWorkerUnavailableError('GPT_WORKER binding or KR_GPT_WORKER_SECRET missing')
  return {
    listModels: () => loadModelChoices(gpt, actor),
    connectionByCode: (code: string) => loadConnectionByCode(gpt, actor, code),
    generate: (request: Parameters<typeof generateGptText>[1]) => generateGptText({ ...config, timeoutMs: CONTACT_READING_TIMEOUT_MS }, request),
    // API patch 134: a reply the GPT Worker read as usable but this feature could not, reported in the background.
    reportRefusal: async (refusal: Omit<Parameters<typeof reportGptRefusal>[1], 'requestId' | 'purpose' | 'moduleName'>) => {
      const report = reportGptRefusal(config, { requestId: actor.requestId, purpose: 'contact-text-reading', moduleName: 'krhomebase/contacts/read-text', ...refusal })
      try {
        c.executionCtx.waitUntil(report)
      } catch {
        await report
      }
    },
  }
}

async function currentSettings(c: Context<AppEnv>): Promise<ContactReadingSettingsData> {
  return { settings: readContactReadingSettings(await queriesOf(c).settingsRow()), canEdit: c.get('session')?.role === 'super_admin' }
}

export function registerContactReading(app: OpenAPIHono<AppEnv>) {
  app.openapi(contactReadingSettingsRoute, (async (c: Context<AppEnv>) => {
    try {
      return c.json({ ok: true as const, data: await currentSettings(c), requestId: c.get('requestId') }, 200)
    } catch (error) {
      return contactReadingFailure(c, error)
    }
  }) as any)

  app.openapi(saveContactReadingSettingsRoute, (async (c: Context<AppEnv>) => {
    const actor = actorOf(c)
    try {
      const { settings } = (c.req as any).valid('json') as ContactReadingUpdateBody
      await queriesOf(c).saveSettings(contactReadingSettingsJson(settings), new Date().toISOString(), {
        requestId: actor.requestId,
        actorUserId: actor.userId || null,
        actorEmail: actor.email,
        actorRole: actor.role,
        resource: 'firm_details',
        action: 'UPDATE',
        targetTable: 'lookup',
        targetId: CONTACT_READING_LOOKUP_ID,
        newJson: settings,
      })
      logLine('CONTACT_READING:settings_saved', actor.requestId, { enabled: settings.enabled })
      return c.json({ ok: true as const, data: await currentSettings(c), requestId: actor.requestId }, 200)
    } catch (error) {
      return contactReadingFailure(c, error)
    }
  }) as any)

  app.openapi(readContactTextRoute, (async (c: Context<AppEnv>) => {
    const actor = actorOf(c)
    try {
      const { text } = (c.req as any).valid('json') as ContactReadingBody
      const queries = queriesOf(c)
      const models = modelsOf(c, actor)
      // The person's own model (User Settings → Preferences); unreadable preferences mean the firm default.
      let personalModelCode: string | null = null
      const preferences = preferenceQueriesFor(c.env)
      if (preferences && actor.userId) {
        try {
          personalModelCode = (await loadPreferences(preferences, actor.userId)).preferences.aiModelCode
        } catch (error) {
          logLine('CONTACT_READING:preferences_unavailable', actor.requestId, { error: error instanceof Error ? error.message : String(error) })
        }
      }
      logLine('CONTACT_READING:read:start', actor.requestId, { characters: text.length })
      const data = await readContactTextWithAi({ ...models, queries, personalModelCode, now: new Date() }, actor, text)
      logLine('CONTACT_READING:read:done', actor.requestId, { gptCode: data.model.gptCode, totalTokens: data.totalTokens, fields: Object.keys(data.fields).length, dropped: data.dropped.length })
      return c.json({ ok: true as const, data, requestId: actor.requestId }, 200)
    } catch (error) {
      return contactReadingFailure(c, error)
    }
  }) as any)

  app.openapi(contactReadingTestRoute, (async (c: Context<AppEnv>) => {
    const actor = actorOf(c)
    let attempt: GptAttempt | null = null
    try {
      const body = (c.req as any).valid('json') as ContactReadingTestBody
      const queries = queriesOf(c)
      logLine('CONTACT_READING:test:start', actor.requestId, { gptCode: body.gptCode ?? 'default' })
      const data = await testContactReading(
        {
          ...modelsOf(c, actor),
          audit: (entry) => queries.audit(entry),
          clock: () => Date.now(),
          onAttempt: (tried) => {
            attempt = { ...tried, sent: null }
          },
        },
        actor,
        body,
      )
      logLine('CONTACT_READING:test:done', actor.requestId, { gptCode: data.model.gptCode, totalTokens: data.totalTokens, readable: data.reading !== null, elapsedMs: data.elapsedMs })
      return c.json({ ok: true as const, data, requestId: actor.requestId }, 200)
    } catch (error) {
      return contactReadingFailure(c, error, attempt)
    }
  }) as any)
}
