// file: apps/api/src/features/note-cleanup/routes.ts
/**
 * Tidy with AI (API patch 122; voice notes stage V3). Shapes and decisions in `packages/contracts/src/noteCleanup.ts`;
 * the steps in the header of `rules.ts`. The pattern is Read with AI's (`features/contact-reading/routes.ts`).
 *
 *   GET  /v1/firm/note-cleanup        the settings (every staff role)
 *   PUT  /v1/firm/note-cleanup        change them (super admin)
 *   POST /v1/workstream/note-cleanup  tidy one note (every staff role)
 *   POST /v1/firm/note-cleanup/test   test a model on a sample note (super admin; API patch 134)
 *
 * The model is reached only through `platform/gptGenerate.ts`. Outside tools: closed. The note and the answer are never
 * logged, audited or stored.
 *
 * API patch 123 (stage V3b): the GET and PUT also carry the firm's own instructions file (part 2, Markdown in R2 through
 * `platform/aiInstructions.ts`, name `workstream-note`), as the AI billing note's settings do; the tidy adds it after
 * the built-in instructions.
 *
 * API patch 134 (plan `docs/23_GPT_Failure_Tracking_Plan.md`): a reply the GPT Worker read as usable but Tidy's own
 * check refused is reported back to the Worker (`reportGptRefusal`, in the background), and the super admin's test.
 */

import { ErrorEnvelope, NoteCleanupBody, NoteCleanupData, NoteCleanupSettingsData, NoteCleanupTestBody, NoteCleanupTestData, NoteCleanupUpdateBody, successEnvelope } from '@krhomebase/contracts'
import type { OpenAPIHono } from '@hono/zod-openapi'
import type { Context } from 'hono'
import { aiInstructionKey, aiInstructionStorageFor, AiInstructionStorageError } from '../../platform/aiInstructions.ts'
import { defineRoute } from '../../platform/defineRoute.ts'
import { failure } from '../../platform/envelope.ts'
import { generateGptText, reportGptRefusal } from '../../platform/gptGenerate.ts'
import { gptWorkerConfigFrom, GptWorkerCommandError, GptWorkerUnavailableError } from '../../platform/gptWorkerClient.ts'
import { logLine } from '../../platform/log.ts'
import type { AppEnv } from '../../platform/types.ts'
import { gptQueriesFor } from '../gpt/queries.ts'
import { loadConnectionByCode, loadModelChoices } from '../gpt/rules.ts'
import { preferenceQueriesFor } from '../preferences/queries.ts'
import { loadPreferences } from '../preferences/rules.ts'
import { WORKSTREAM_ROLES } from '../workstream/rules.ts'
import { NOTE_CLEANUP_LOOKUP_ID, noteCleanupQueriesFor, NoteCleanupUnavailableError } from './queries.ts'
import { NOTE_CLEANUP_TIMEOUT_MS, NoteCleanupError, noteCleanupSettingsJson, readNoteCleanupSettings, testNoteCleanup, tidyNoteWithAi, type NoteCleanupActor } from './rules.ts'

const json = <T,>(schema: T) => ({ 'application/json': { schema } })
const errorBody = (description: string) => ({ description, content: json(ErrorEnvelope) })
const STAFF = { roles: [...WORKSTREAM_ROLES] }
const SUPER_ADMIN = { roles: ['super_admin'] } as const
const unavailable503 = errorBody('The settings or the AI model cannot be reached right now (NOTE_CLEANUP_UNAVAILABLE, NOTE_CLEANUP_MODEL_UNAVAILABLE).')

export const noteCleanupSettingsRoute = defineRoute({
  method: 'get',
  path: '/v1/firm/note-cleanup',
  feature: 'note-cleanup',
  summary: "Tidy with AI's firm settings and the firm's own instructions file (Markdown).",
  access: STAFF,
  errors: ['NOTE_CLEANUP_UNAVAILABLE'],
  sideEffects: ['None'],
  responses: { 200: { description: 'The settings (defaults until saved) and the instructions.', content: json(successEnvelope(NoteCleanupSettingsData)) }, 503: unavailable503 },
})

export const saveNoteCleanupSettingsRoute = defineRoute({
  method: 'put',
  path: '/v1/firm/note-cleanup',
  feature: 'note-cleanup',
  summary: "Changes Tidy with AI's firm settings and/or uploads the firm's own instructions file (the earlier file is kept in the history folder).",
  access: SUPER_ADMIN,
  errors: ['NOTE_CLEANUP_UNAVAILABLE'],
  sideEffects: ['Writes lookup (row lk_kr_note_cleanup)', 'Writes R2 DOCUMENTS (firm-settings/ai-instructions/workstream-note.md and its history)', 'Writes audit_log'],
  request: { body: { content: json(NoteCleanupUpdateBody), required: true } },
  responses: { 200: { description: 'The settings and instructions after the change.', content: json(successEnvelope(NoteCleanupSettingsData)) }, 503: unavailable503 },
})

export const tidyNoteRoute = defineRoute({
  method: 'post',
  path: '/v1/workstream/note-cleanup',
  feature: 'note-cleanup',
  summary: "Asks the person's AI model (else the firm default) to tidy one note whose chips and links are tokens, and to name what could be tagged and the tasks it implies; the answer is checked against the note and changes nothing. The note is not kept.",
  access: STAFF,
  errors: ['NOTE_CLEANUP_OFF', 'NOTE_CLEANUP_LIMIT', 'NOTE_CLEANUP_NUMBER_NOT_COVERED', 'NOTE_CLEANUP_NO_MODEL', 'NOTE_CLEANUP_REPLY_UNREADABLE', 'NOTE_CLEANUP_REPLY_REFUSED', 'NOTE_CLEANUP_MODEL_FAILED', 'NOTE_CLEANUP_MODEL_UNAVAILABLE', 'NOTE_CLEANUP_UNAVAILABLE'],
  sideEffects: ['Calls the GPT models Worker (service binding GPT_WORKER; writes its usage row)', "Reads R2 DOCUMENTS (the firm's instructions file)", 'Writes audit_log'],
  request: { body: { content: json(NoteCleanupBody), required: true } },
  responses: {
    200: { description: 'The tidied note, the names that could be tagged, the tasks it implies, the model used and its cost.', content: json(successEnvelope(NoteCleanupData)) },
    409: errorBody('It is switched off, or no AI model is set up (NOTE_CLEANUP_OFF, NOTE_CLEANUP_NO_MODEL).'),
    422: errorBody('The note holds a number written like a Social Security number that is not a token (NOTE_CLEANUP_NUMBER_NOT_COVERED).'),
    429: errorBody("The person reached the firm's hourly limit (NOTE_CLEANUP_LIMIT)."),
    502: errorBody('The model failed, or its answer could not be read or did not match the note (NOTE_CLEANUP_MODEL_FAILED, NOTE_CLEANUP_REPLY_UNREADABLE, NOTE_CLEANUP_REPLY_REFUSED).'),
    503: unavailable503,
  },
})

export const testNoteCleanupRoute = defineRoute({
  method: 'post',
  path: '/v1/firm/note-cleanup/test',
  feature: 'note-cleanup',
  summary: 'Sends a sample note to a chosen AI model (or the firm default) with the built-in Tidy instructions, with no retry, and answers the reply as written, read and checked, its outcome, what was sent, tokens, cost and times. Reads no client records.',
  access: SUPER_ADMIN,
  errors: ['NOTE_CLEANUP_NUMBER_NOT_COVERED', 'NOTE_CLEANUP_NO_MODEL', 'NOTE_CLEANUP_MODEL_FAILED', 'NOTE_CLEANUP_MODEL_UNAVAILABLE', 'NOTE_CLEANUP_UNAVAILABLE'],
  sideEffects: ['Calls the GPT models Worker (service binding GPT_WORKER; writes its usage row)', 'Writes audit_log'],
  request: { body: { content: json(NoteCleanupTestBody), required: true } },
  responses: {
    200: { description: 'The reply as written and read, the outcome, what was sent, tokens, cost and times.', content: json(successEnvelope(NoteCleanupTestData)) },
    409: errorBody('The model chosen no longer exists, or no firm default is set (NOTE_CLEANUP_NO_MODEL).'),
    422: errorBody('The note holds a number written like a Social Security number (NOTE_CLEANUP_NUMBER_NOT_COVERED).'),
    502: errorBody('The model failed (NOTE_CLEANUP_MODEL_FAILED).'),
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
  if (error instanceof NoteCleanupUnavailableError || error instanceof AiInstructionStorageError) {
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

/** The firm's instructions file storage, or null without the `DOCUMENTS` binding. */
const instructionStorageOf = (c: Context<AppEnv>) => aiInstructionStorageFor(c.env as { DOCUMENTS?: R2Bucket })

/** The settings and the instructions file, as the GET and PUT answer them. */
async function currentSettings(c: Context<AppEnv>): Promise<NoteCleanupSettingsData> {
  const storage = instructionStorageOf(c)
  const [row, file] = await Promise.all([queriesOf(c).settingsRow(), storage ? storage.read('workstream-note') : Promise.resolve(null)])
  return {
    settings: readNoteCleanupSettings(row),
    instructions: file ? { exists: true, markdown: file.markdown, updatedAt: file.updatedAt, updatedByName: file.updatedByName } : { exists: false, markdown: '', updatedAt: null, updatedByName: null },
    canEdit: c.get('session')?.role === 'super_admin',
  }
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
      const { settings, instructionsMarkdown } = (c.req as any).valid('json') as NoteCleanupUpdateBody
      const queries = queriesOf(c)
      const now = new Date().toISOString()
      const who = { requestId: actor.requestId, actorUserId: actor.userId || null, actorEmail: actor.email, actorRole: actor.role, resource: 'firm_details' }
      if (settings) {
        await queries.saveSettings(noteCleanupSettingsJson(settings), now, { ...who, action: 'UPDATE', targetTable: 'lookup', targetId: NOTE_CLEANUP_LOOKUP_ID, newJson: settings })
        logLine('NOTE_CLEANUP:settings_saved', actor.requestId, { enabled: settings.enabled })
      }
      if (instructionsMarkdown !== undefined) {
        const storage = instructionStorageOf(c)
        if (!storage) throw new NoteCleanupUnavailableError('DOCUMENTS binding missing')
        const session = c.get('session')
        const { historyKey } = await storage.write('workstream-note', instructionsMarkdown, { userId: actor.userId, name: session?.displayName ?? session?.email ?? '' }, now)
        await queries.audit({ ...who, action: 'AI_INSTRUCTIONS', targetTable: 'r2', targetId: aiInstructionKey('workstream-note'), newJson: { characters: instructionsMarkdown.length, historyKey } })
        logLine('NOTE_CLEANUP:instructions_saved', actor.requestId, { characters: instructionsMarkdown.length })
      }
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
          // Sent in the background (API patch 134): the person's refusal answer does not wait for it.
          reportRefusal: async (refusal) => {
            const report = reportGptRefusal(config, { requestId: actor.requestId, purpose: 'workstream-note-cleanup', moduleName: 'krhomebase/workstream/note-cleanup', ...refusal })
            try {
              c.executionCtx.waitUntil(report)
            } catch {
              await report
            }
          },
          personalModelCode,
          now: new Date(),
          readInstructions: () => instructionStorageOf(c)?.read('workstream-note') ?? Promise.resolve(null),
          onInstructionsUnreadable: (error) => logLine('NOTE_CLEANUP:instructions_unreadable', actor.requestId, { error: error instanceof Error ? error.message : String(error) }),
        },
        actor,
        text,
      )
      logLine('NOTE_CLEANUP:tidy:done', actor.requestId, { gptCode: data.model.gptCode, totalTokens: data.totalTokens, mentions: data.mentions.length, tasks: data.tasks.length, firmInstructions: data.firmInstructions })
      return c.json({ ok: true as const, data, requestId: actor.requestId }, 200)
    } catch (error) {
      return noteCleanupFailure(c, error)
    }
  }) as any)

  app.openapi(testNoteCleanupRoute, (async (c: Context<AppEnv>) => {
    const actor = actorOf(c)
    try {
      const body = (c.req as any).valid('json') as NoteCleanupTestBody
      const queries = queriesOf(c)
      const gpt = gptQueriesFor(c.env as any)
      const config = gptWorkerConfigFrom(c.env as any)
      if (!gpt || !config) throw new GptWorkerUnavailableError('GPT_WORKER binding or KR_GPT_WORKER_SECRET missing')
      logLine('NOTE_CLEANUP:test:start', actor.requestId, { gptCode: body.gptCode ?? 'default', characters: body.text.length })
      const data = await testNoteCleanup(
        {
          listModels: () => loadModelChoices(gpt, actor),
          connectionByCode: (code) => loadConnectionByCode(gpt, actor, code),
          generate: (request) => generateGptText({ ...config, timeoutMs: NOTE_CLEANUP_TIMEOUT_MS }, request),
          audit: (entry) => queries.audit(entry),
          clock: () => Date.now(),
        },
        actor,
        { gptCode: body.gptCode ?? undefined, text: body.text },
      )
      logLine('NOTE_CLEANUP:test:done', actor.requestId, { gptCode: data.model.gptCode, outcome: data.outcome, totalTokens: data.totalTokens })
      return c.json({ ok: true as const, data, requestId: actor.requestId }, 200)
    } catch (error) {
      return noteCleanupFailure(c, error)
    }
  }) as any)
}
