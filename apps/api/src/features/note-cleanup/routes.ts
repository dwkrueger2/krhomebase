// file: apps/api/src/features/note-cleanup/routes.ts
/**
 * Tidy with AI (API patch 122; voice notes stage V3). Shapes and decisions in `packages/contracts/src/noteCleanup.ts`;
 * the steps in the header of `rules.ts`. The pattern is Read with AI's (`features/contact-reading/routes.ts`).
 *
 *   GET  /v1/firm/note-cleanup        the settings (every staff role)
 *   PUT  /v1/firm/note-cleanup        change them (super admin)
 *   POST /v1/workstream/note-cleanup  tidy one note (every staff role)
 *
 * The model is reached only through `platform/gptGenerate.ts`. Outside tools: closed. The note and the answer are never
 * logged, audited or stored.
 */

import { ErrorEnvelope, NoteCleanupBody, NoteCleanupData, NoteCleanupSettingsData, NoteCleanupUpdateBody, successEnvelope } from '@krhomebase/contracts'
import type { OpenAPIHono } from '@hono/zod-openapi'
import type { Context } from 'hono'
import { defineRoute } from '../../platform/defineRoute.ts'
import { failure } from '../../platform/envelope.ts'
import { generateGptText } from '../../platform/gptGenerate.ts'
import { gptWorkerConfigFrom, GptWorkerCommandError, GptWorkerUnavailableError } from '../../platform/gptWorkerClient.ts'
import { logLine } from '../../platform/log.ts'
import type { AppEnv } from '../../platform/types.ts'
import { gptQueriesFor } from '../gpt/queries.ts'
import { loadConnectionByCode, loadModelChoices } from '../gpt/rules.ts'
import { preferenceQueriesFor } from '../preferences/queries.ts'
import { loadPreferences } from '../preferences/rules.ts'
import { WORKSTREAM_ROLES } from '../workstream/rules.ts'
import { NOTE_CLEANUP_LOOKUP_ID, noteCleanupQueriesFor, NoteCleanupUnavailableError } from './queries.ts'
import { NOTE_CLEANUP_TIMEOUT_MS, NoteCleanupError, noteCleanupSettingsJson, readNoteCleanupSettings, tidyNoteWithAi, type NoteCleanupActor } from './rules.ts'

const json = <T,>(schema: T) => ({ 'application/json': { schema } })
const errorBody = (description: string) => ({ description, content: json(ErrorEnvelope) })
const STAFF = { roles: [...WORKSTREAM_ROLES] }
const SUPER_ADMIN = { roles: ['super_admin'] } as const
const unavailable503 = errorBody('The settings or the AI model cannot be reached right now (NOTE_CLEANUP_UNAVAILABLE, NOTE_CLEANUP_MODEL_UNAVAILABLE).')

export const noteCleanupSettingsRoute = defineRoute({
  method: 'get',
  path: '/v1/firm/note-cleanup',
  feature: 'note-cleanup',
  summary: "Tidy with AI's firm settings.",
  access: STAFF,
  errors: ['NOTE_CLEANUP_UNAVAILABLE'],
  sideEffects: ['None'],
  responses: { 200: { description: 'The settings (defaults until saved).', content: json(successEnvelope(NoteCleanupSettingsData)) }, 503: unavailable503 },
})

export const saveNoteCleanupSettingsRoute = defineRoute({
  method: 'put',
  path: '/v1/firm/note-cleanup',
  feature: 'note-cleanup',
  summary: "Changes Tidy with AI's firm settings.",
  access: SUPER_ADMIN,
  errors: ['NOTE_CLEANUP_UNAVAILABLE'],
  sideEffects: ['Writes lookup (row lk_kr_note_cleanup)', 'Writes audit_log'],
  request: { body: { content: json(NoteCleanupUpdateBody), required: true } },
  responses: { 200: { description: 'The settings after the change.', content: json(successEnvelope(NoteCleanupSettingsData)) }, 503: unavailable503 },
})

export const tidyNoteRoute = defineRoute({
  method: 'post',
  path: '/v1/workstream/note-cleanup',
  feature: 'note-cleanup',
  summary: "Asks the person's AI model (else the firm default) to tidy one note whose chips and links are tokens; the answer is checked against the note and changes nothing. The note is not kept.",
  access: STAFF,
  errors: ['NOTE_CLEANUP_OFF', 'NOTE_CLEANUP_LIMIT', 'NOTE_CLEANUP_NUMBER_NOT_COVERED', 'NOTE_CLEANUP_NO_MODEL', 'NOTE_CLEANUP_REPLY_UNREADABLE', 'NOTE_CLEANUP_REPLY_REFUSED', 'NOTE_CLEANUP_MODEL_FAILED', 'NOTE_CLEANUP_MODEL_UNAVAILABLE', 'NOTE_CLEANUP_UNAVAILABLE'],
  sideEffects: ['Calls the GPT models Worker (service binding GPT_WORKER; writes its usage row)', 'Writes audit_log'],
  request: { body: { content: json(NoteCleanupBody), required: true } },
  responses: {
    200: { description: 'The tidied note, the names that could be tagged, the model used and its cost.', content: json(successEnvelope(NoteCleanupData)) },
    409: errorBody('It is switched off, or no AI model is set up (NOTE_CLEANUP_OFF, NOTE_CLEANUP_NO_MODEL).'),
    422: errorBody('The note holds a number written like a Social Security number that is not a token (NOTE_CLEANUP_NUMBER_NOT_COVERED).'),
    429: errorBody("The person reached the firm's hourly limit (NOTE_CLEANUP_LIMIT)."),
    502: errorBody('The model failed, or its answer could not be read or did not match the note (NOTE_CLEANUP_MODEL_FAILED, NOTE_CLEANUP_REPLY_UNREADABLE, NOTE_CLEANUP_REPLY_REFUSED).'),
    503: unavailable503,
  },
})

/** Maps a refusal to its reply; anything else is thrown on. */
function noteCleanupFailure(c: Context<AppEnv>, error: unknown) {
  const requestId = c.get('requestId')
  if (error instanceof NoteCleanupError) {
    if (error.code === 'NOTE_CLEANUP_REPLY_REFUSED') logLine('NOTE_CLEANUP:reply_refused', requestId, { reason: error.reason })
    return failure(c, error.status, error.code, error.message, error.reason ? { reason: error.reason } : undefined)
  }
  if (error instanceof GptWorkerUnavailableError) {
    logLine('NOTE_CLEANUP:model_unavailable', requestId, { reason: error.reason })
    const message = error.reason === 'GPT_WORKER_TIMEOUT'
      ? `The AI model took more than ${NOTE_CLEANUP_TIMEOUT_MS / 1000} seconds to answer. Try again, or choose a faster model.`
      : `The AI model cannot be reached right now (${error.reason}).`
    return failure(c, 503, 'NOTE_CLEANUP_MODEL_UNAVAILABLE', message, { reason: error.reason })
  }
  if (error instanceof GptWorkerCommandError) {
    logLine('NOTE_CLEANUP:model_failed', requestId, { workerError: error.code })
    // The live GPT Worker is shared with local development, so it can be older than this code.
    const message = error.code === 'VALIDATION_PURPOSE_NOT_ALLOWED'
      ? 'Tidy with AI is waiting for a new version of the GPT Worker. Nothing was sent to the AI model.'
      : `The AI model did not answer (${error.code}). Try again, or choose another model.`
    return failure(c, 502, 'NOTE_CLEANUP_MODEL_FAILED', message, { workerError: error.code })
  }
  if (error instanceof NoteCleanupUnavailableError) {
    logLine('NOTE_CLEANUP:unavailable', requestId, { error: error.message })
    return failure(c, 503, 'NOTE_CLEANUP_UNAVAILABLE', 'Tidy with AI is not available right now.')
  }
  throw error
}

function actorOf(c: Context<AppEnv>): NoteCleanupActor {
  const session = c.get('session')
  return { userId: session?.userId ?? '', email: session?.email ?? null, role: session?.role ?? null, requestId: c.get('requestId') }
}

function queriesOf(c: Context<AppEnv>) {
  const queries = noteCleanupQueriesFor(c.env)
  if (!queries) throw new NoteCleanupUnavailableError('krhomebase binding missing')
  return queries
}

async function currentSettings(c: Context<AppEnv>): Promise<NoteCleanupSettingsData> {
  return { settings: readNoteCleanupSettings(await queriesOf(c).settingsRow()), canEdit: c.get('session')?.role === 'super_admin' }
}

export function registerNoteCleanup(app: OpenAPIHono<AppEnv>) {
  app.openapi(noteCleanupSettingsRoute, (async (c: Context<AppEnv>) => {
    try {
      return c.json({ ok: true as const, data: await currentSettings(c), requestId: c.get('requestId') }, 200)
    } catch (error) {
      return noteCleanupFailure(c, error)
    }
  }) as any)

  app.openapi(saveNoteCleanupSettingsRoute, (async (c: Context<AppEnv>) => {
    const actor = actorOf(c)
    try {
      const { settings } = (c.req as any).valid('json') as NoteCleanupUpdateBody
      await queriesOf(c).saveSettings(noteCleanupSettingsJson(settings), new Date().toISOString(), {
        requestId: actor.requestId,
        actorUserId: actor.userId || null,
        actorEmail: actor.email,
        actorRole: actor.role,
        resource: 'firm_details',
        action: 'UPDATE',
        targetTable: 'lookup',
        targetId: NOTE_CLEANUP_LOOKUP_ID,
        newJson: settings,
      })
      logLine('NOTE_CLEANUP:settings_saved', actor.requestId, { enabled: settings.enabled })
      return c.json({ ok: true as const, data: await currentSettings(c), requestId: actor.requestId }, 200)
    } catch (error) {
      return noteCleanupFailure(c, error)
    }
  }) as any)

  app.openapi(tidyNoteRoute, (async (c: Context<AppEnv>) => {
    const actor = actorOf(c)
    try {
      const { text } = (c.req as any).valid('json') as NoteCleanupBody
      const queries = queriesOf(c)
      const gpt = gptQueriesFor(c.env as any)
      const config = gptWorkerConfigFrom(c.env as any)
      if (!gpt || !config) throw new GptWorkerUnavailableError('GPT_WORKER binding or KR_GPT_WORKER_SECRET missing')
      // The person's own model (User Settings → Preferences); unreadable preferences mean the firm default.
      let personalModelCode: string | null = null
      const preferences = preferenceQueriesFor(c.env)
      if (preferences && actor.userId) {
        try {
          personalModelCode = (await loadPreferences(preferences, actor.userId)).preferences.aiModelCode
        } catch (error) {
          logLine('NOTE_CLEANUP:preferences_unavailable', actor.requestId, { error: error instanceof Error ? error.message : String(error) })
        }
      }
      logLine('NOTE_CLEANUP:tidy:start', actor.requestId, { characters: text.length })
      const data = await tidyNoteWithAi(
        {
          queries,
          listModels: () => loadModelChoices(gpt, actor),
          connectionByCode: (code) => loadConnectionByCode(gpt, actor, code),
          generate: (request) => generateGptText({ ...config, timeoutMs: NOTE_CLEANUP_TIMEOUT_MS }, request),
          personalModelCode,
          now: new Date(),
        },
        actor,
        text,
      )
      logLine('NOTE_CLEANUP:tidy:done', actor.requestId, { gptCode: data.model.gptCode, totalTokens: data.totalTokens, mentions: data.mentions.length })
      return c.json({ ok: true as const, data, requestId: actor.requestId }, 200)
    } catch (error) {
      return noteCleanupFailure(c, error)
    }
  }) as any)
}
