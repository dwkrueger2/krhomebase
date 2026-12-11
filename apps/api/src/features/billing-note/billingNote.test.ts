// file: apps/api/src/features/billing-note/billingNote.test.ts
/**
 * The AI billing note (API patch 72) end to end, with the REAL GPT models Worker code behind a fake service binding
 * (as `gpt.test.ts`), its database built from the schema file and every migration, a stand-in Gemini `fetch`, a
 * stand-in R2 bucket, and the firm's tables in memory. Made-up names, keys and notes only.
 *
 * Checks: each model keeps its own approved settings (migration GPT005); the model list for staff; the person's own
 * model over the firm default; the settings and instructions file (super admin uploads, history kept, everyone reads);
 * the suggestion: what is sent (frame, instructions, past entries by anyone, WorkStream notes by months), the answer
 * read from JSON, the audit row and usage metadata without text, and the refusals (off, limit, client, matter, no
 * model, unreadable answer); the test on Billing Rates (a chosen model, the sample note and entries, the reply as
 * written, the 4,096-token output limit, its own audit row, the refusals and the Worker's reason code); the pure rules.
 *
 * Run: pnpm --dir apps/api exec vitest run src/features/billing-note/billingNote.test.ts
 */

import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { DatabaseSync } from 'node:sqlite'
import { BILLING_NOTE_TEST_SAMPLE_NOTE, BillingNoteAiData, BillingNoteSuggestionData, BillingNoteTestData, ErrorEnvelope, GptConnectionSavedData, GptGatewayData, GptModelChoicesData, parseBillingNoteReply } from '@krhomebase/contracts'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp } from '../../app.ts'
import { toBase64 } from '../../platform/crypto.ts'
import { clearSessionCache } from '../../platform/sessionClient.ts'
import { createTestD1, SIGNED_IN_HEADERS, signedInEnv } from '../../../test/fakes.ts'
import { BILLING_NOTE_FRAME, buildBillingNoteMessages, plainNoteText, readBillingNoteSettings, workstreamSince } from './rules.ts'

const SECRET = 'test-gpt-shared-secret-0123456789'
const HERE = dirname(fileURLToPath(import.meta.url))
const GPT_SCHEMA = join(HERE, '..', '..', '..', '..', '..', 'docs', 'Schema_GPT_Usage_1.1', 'Schema_GPT_Usage_1.1.sql')
const GPT_MIGRATIONS = join(dirname(GPT_SCHEMA), 'migrations')
const OLD = '2026-01-01T00:00:00.000Z'

type WorkerModule = { default: { fetch(request: Request, env: Record<string, unknown>): Promise<Response> } }
let worker: WorkerModule
let api: { db: D1Database; sqlite: DatabaseSync }
let gptDb: { db: D1Database; sqlite: DatabaseSync }
let workerEnv: Record<string, unknown>
let providerBodies: string[]
let providerText: string
let bucket: Map<string, { text: string; customMetadata: Record<string, string> }>

const app = createApp()

/** A stand-in R2 bucket with the two calls the instructions file uses. */
const fakeBucket = () =>
  ({
    async get(key: string) {
      const found = bucket.get(key)
      return found ? { text: async () => found.text, customMetadata: found.customMetadata, uploaded: new Date(OLD) } : null
    },
    async put(key: string, value: string, options?: { customMetadata?: Record<string, string> }) {
      bucket.set(key, { text: value, customMetadata: options?.customMetadata ?? {} })
    },
  }) as unknown as R2Bucket

function seed(sqlite: DatabaseSync) {
  const run = (sql: string, ...values: Array<string | number | null>) => sqlite.prepare(sql).run(...values)
  for (const id of ['lk_practice_area_miscellaneous', 'lk_matter_status_open', 'lk_party_role_primary_client']) run("INSERT INTO lookup (id, category, value, label) VALUES (?1, 'test', ?1, ?1)", id)
  run(`INSERT INTO individual (id, first_name, last_name, created_at, updated_at) VALUES ('ind-pat', 'Pat', 'Sample', ?1, ?1)`, OLD)
  run(`INSERT INTO individual (id, first_name, last_name, created_at, updated_at) VALUES ('ind-lee', 'Lee', 'Other', ?1, ?1)`, OLD)
  run(`INSERT INTO user (id, email, password_hash, role) VALUES ('user-test-1', 'test.person@example.com', 'x', 'staff')`)
  run(`INSERT INTO user (id, email, password_hash, role) VALUES ('user-other', 'other@example.com', 'x', 'staff')`)
  run(`INSERT INTO client (id, client_number, client_type, individual_id, display_name, status, created_at, updated_at) VALUES ('cl-pat', '501', 'individual', 'ind-pat', 'Pat Sample', 'active', ?1, ?1)`, OLD)
  run(`INSERT INTO client (id, client_number, client_type, individual_id, display_name, status, created_at, updated_at) VALUES ('cl-lee', '502', 'individual', 'ind-lee', 'Lee Other', 'active', ?1, ?1)`, OLD)
  const matter = (id: string, number: string, title: string) =>
    run(`INSERT INTO matter (id, matter_number, title, practice_area_lookup_id, status_lookup_id, created_by_user_id, created_at) VALUES (?1, ?2, ?3, 'lk_practice_area_miscellaneous', 'lk_matter_status_open', 'user-other', ?4)`, id, number, title, OLD)
  matter('m-pat-0', '501.0', 'Client General Matters')
  matter('m-pat-1', '501.1', 'Estate plan') // no matter_party row: found by its number, as Billing finds it
  matter('m-lee-0', '502.0', 'Client General Matters')
  run(`INSERT INTO matter_party (id, matter_id, client_id, party_role_lookup_id, is_primary_client) VALUES ('mp-pat', 'm-pat-0', 'cl-pat', 'lk_party_role_primary_client', 1)`)
  run(`INSERT INTO matter_party (id, matter_id, client_id, party_role_lookup_id, is_primary_client) VALUES ('mp-lee', 'm-lee-0', 'cl-lee', 'lk_party_role_primary_client', 1)`)
  // Past entries by two people on the client's two matters, and one on another client (never sent).
  run(`INSERT INTO time_entry (id, matter_id, user_id, entry_date, hours, activity_code, description) VALUES ('te-1', 'm-pat-0', 'user-other', '2026-11-20', 0.5, 'Review', 'Reviewed the trust draft and called the client.')`)
  run(`INSERT INTO time_entry (id, matter_id, user_id, entry_date, hours, activity_code, description) VALUES ('te-2', 'm-pat-1', 'user-test-1', '2026-11-25', 1.2, 'Drafting', 'Drafted the pour-over will.')`)
  run(`INSERT INTO time_entry (id, matter_id, user_id, entry_date, hours, description) VALUES ('te-lee', 'm-lee-0', 'user-other', '2026-11-26', 3, 'Other client secret work.')`)
  const note = (id: string, wsid: string, at: string, subject: string, body: string) =>
    run(`INSERT INTO workstream_activity (id, wsid, client_id, matter_id, subgroup, activity_at, subject, note_body, note_format) VALUES (?1, ?2, 'cl-pat', 'm-pat-0', 'PhoneCalls', ?3, ?4, ?5, 'html')`, id, wsid, at, subject, body)
  note('wa-1', 'WSA1111', '2026-11-28T15:00:00.000Z', 'Call with Pat', '<p>Talked about the <b>trust</b> funding.</p>')
  note('wa-2', 'WSA2222', '2025-01-10T15:00:00.000Z', 'Old call', '<p>Long ago.</p>')
}

beforeAll(async () => {
  worker = (await import(/* @vite-ignore */ new URL('../../../../../workers/gpt-workers/gpt-models-worker.ts', import.meta.url).href)) as WorkerModule
})

beforeEach(() => {
  clearSessionCache()
  api = createTestD1({ fullSchema: true })
  seed(api.sqlite)
  gptDb = createTestD1()
  gptDb.sqlite.exec(readFileSync(GPT_SCHEMA, 'utf8'))
  for (const name of readdirSync(GPT_MIGRATIONS).filter((file) => file.endsWith('.sql')).sort().slice(1)) gptDb.sqlite.exec(readFileSync(join(GPT_MIGRATIONS, name), 'utf8'))
  workerEnv = { GPT_USAGE_DB: gptDb.db, GPT_WORKER_SHARED_SECRET: SECRET, GPT_CREDENTIAL_ENCRYPTION_KEY: toBase64(crypto.getRandomValues(new Uint8Array(32))), GPT_APPLICATION_ID: 'krhomebase' }
  providerBodies = []
  bucket = new Map()
  providerText = JSON.stringify({ description: 'Telephone conference with client regarding trust funding.', hours: 0.34, activityCategory: 'client communication', similarEntries: [{ date: '2026-11-20', matterNumber: '501.0', reason: 'Also a call about the trust.' }] })
  // The AI provider: answers like Gemini's generateContent.
  vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
    providerBodies.push(String(init.body))
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: providerText }] } }], usageMetadata: { promptTokenCount: 900, candidatesTokenCount: 60, totalTokenCount: 960 } }))
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const realWorker = (): Fetcher => ({ fetch: (url: string, init: RequestInit) => worker.default.fetch(new Request(url, init), workerEnv) }) as unknown as Fetcher

async function call(method: 'GET' | 'PUT' | 'POST' | 'DELETE', path: string, body?: unknown, role = 'super_admin') {
  clearSessionCache()
  const init: RequestInit = { method, headers: { ...SIGNED_IN_HEADERS, 'content-type': 'application/json' } }
  if (body !== undefined) init.body = JSON.stringify(body)
  return app.request(path, init, signedInEnv(role, { krhomebase: api.db, KR_GPT_WORKER_SECRET: SECRET, GPT_WORKER: realWorker(), DOCUMENTS: fakeBucket() }))
}

async function data<T>(res: Response, schema: { parse: (value: unknown) => T }) {
  const body = (await res.json()) as { data: unknown }
  expect(res.status, JSON.stringify(body)).toBe(200)
  return schema.parse(body.data)
}

async function refusal(res: Response, status: number) {
  const body = await res.json()
  expect(res.status, JSON.stringify(body)).toBe(status)
  return ErrorEnvelope.parse(body).error
}

/** Two Gemini models with saved keys; the first is the firm default. */
async function twoModels() {
  const add = async (model: string) => (await data(await call('POST', '/v1/gpt/connections', { connection: 'gemini', provider: 'Gemini', model }), GptConnectionSavedData)).connection
  const first = await add('gemini-3.7-flash')
  const second = await add('gemini-3.7-pro')
  for (const connection of [first, second]) {
    await call('PUT', '/v1/gpt/credentials', { model: { provider: 'gemini', model: connection.model }, credentialName: 'api-key', key: 'AIza-made-up-key-1234' })
  }
  await call('PUT', '/v1/gpt/default', { model: { provider: 'gemini', model: first.model, krGptConnectionId: first.krGptConnectionId }, isDefault: true })
  return { first, second }
}

const body = (overrides: Record<string, unknown> = {}) => ({
  clientId: 'cl-pat',
  matterId: 'm-pat-0',
  noteText: 'Called Pat about funding the trust; explained the deed transfer.',
  workDate: '2026-12-01',
  types: ['PhoneCalls', 'Notes'],
  context: { pastBilling: true, workstreamMonths: '3' },
  ...overrides,
})

describe('each model keeps its own settings (migration GPT005)', () => {
  it('saves settings on the connection, so a second model does not overwrite the first', async () => {
    const { first, second } = await twoModels()
    const save = (connection: typeof first, rate: number, instruction: string) =>
      call('PUT', '/v1/gpt/settings', { model: { provider: 'gemini', model: connection.model, krGptConnectionId: connection.krGptConnectionId }, settings: { inputRatePerMillion: rate, systemInstruction: instruction } })
    expect((await save(first, 1, 'first')).status).toBe(200)
    expect((await save(second, 2, 'second')).status).toBe(200)
    const gateway = await data(await call('GET', '/v1/gpt/gateway'), GptGatewayData)
    const byId = new Map(gateway.connections.map((item) => [item.id, item]))
    expect(byId.get(first.id)?.savedSettings?.settings).toMatchObject({ inputRatePerMillion: 1, systemInstruction: 'first' })
    expect(byId.get(second.id)?.savedSettings?.settings).toMatchObject({ inputRatePerMillion: 2, systemInstruction: 'second' })
  })
})

describe('GET /v1/gpt/models', () => {
  it('lists the models for every staff role, the firm default first, without keys or settings', async () => {
    const { first, second } = await twoModels()
    const models = await data(await call('GET', '/v1/gpt/models', undefined, 'staff'), GptModelChoicesData)
    expect(models.firmDefaultCode).toBe(first.gptCode)
    expect(models.models.map((model) => model.gptCode)).toEqual([first.gptCode, second.gptCode])
    expect(models.models[0]).toMatchObject({ name: 'Gemini · gemini-3.7-flash', isDefault: true, usable: true })
    expect(JSON.stringify(models)).not.toContain('AIza')
    expect((await refusal(await call('GET', '/v1/gpt/models', undefined, 'client'), 403)).code).toBe('FORBIDDEN')
  })
})

describe('firm settings and the instructions file', () => {
  it('reads the defaults before anything is saved', async () => {
    const read = await data(await call('GET', '/v1/firm/billing-note-ai', undefined, 'staff'), BillingNoteAiData)
    expect(read).toEqual({ settings: { enabled: true, pastEntries: 20, hourlyLimit: 300 }, instructions: { exists: false, markdown: '', updatedAt: null, updatedByName: null }, canEdit: false })
  })

  it('lets a super admin change the settings and upload the instructions, keeping the earlier file', async () => {
    await data(await call('PUT', '/v1/firm/billing-note-ai', { instructionsMarkdown: '# One' }), BillingNoteAiData)
    const saved = await data(await call('PUT', '/v1/firm/billing-note-ai', { settings: { enabled: true, pastEntries: 5, hourlyLimit: 2 }, instructionsMarkdown: '# Two' }), BillingNoteAiData)
    expect(saved.settings).toEqual({ enabled: true, pastEntries: 5, hourlyLimit: 2 })
    expect(saved.instructions).toMatchObject({ exists: true, markdown: '# Two' })
    expect(saved.instructions.updatedAt).toMatch(/^\d{4}-/)
    const history = [...bucket.keys()].filter((key) => key.startsWith('firm-settings/ai-instructions/history/billing-note/'))
    expect(history).toHaveLength(1)
    expect(bucket.get(history[0]!)?.text).toBe('# One')
    const audit = api.sqlite.prepare("SELECT action, target_table FROM audit_log WHERE resource = 'firm_details' ORDER BY rowid").all()
    expect(audit).toEqual([{ action: 'AI_INSTRUCTIONS', target_table: 'r2' }, { action: 'UPDATE', target_table: 'lookup' }, { action: 'AI_INSTRUCTIONS', target_table: 'r2' }])
    expect((await refusal(await call('PUT', '/v1/firm/billing-note-ai', { instructionsMarkdown: '# Three' }, 'staff'), 403)).code).toBe('FORBIDDEN')
  })
})

describe('POST /v1/workstream/billing-note-suggestion', () => {
  it('sends the frame, the instructions, past entries by anyone and recent notes, and reads the answer', async () => {
    await twoModels()
    await call('PUT', '/v1/firm/billing-note-ai', { instructionsMarkdown: '# Firm style\nEstimate a phone call at 0.3 hours.' })
    const suggestion = await data(await call('POST', '/v1/workstream/billing-note-suggestion', body(), 'staff'), BillingNoteSuggestionData)
    expect(suggestion).toMatchObject({
      description: 'Telephone conference with client regarding trust funding.',
      hours: 0.3,
      activityCategory: 'Client communication',
      similarEntries: [{ date: '2026-11-20', matterNumber: '501.0' }],
      sent: { pastEntries: 2, workstreamNotes: 1, instructions: true },
      totalTokens: 960,
    })
    expect(suggestion.model.name).toBe('Gemini · gemini-3.7-flash')

    const sent = providerBodies.at(-1)!
    expect(sent).toContain('Firm style')
    expect(sent).toContain('Drafted the pour-over will.') // the person's own entry
    expect(sent).toContain('Reviewed the trust draft') // another person's entry on the client
    expect(sent).not.toContain('Other client secret work.')
    expect(sent).toContain('Talked about the trust funding.')
    expect(sent).not.toContain('Long ago.') // older than three months
    expect(sent).toContain('deed transfer')

    const audit = api.sqlite.prepare("SELECT action, target_id, client_id, new_json FROM audit_log WHERE resource = 'workstream'").get() as { action: string; target_id: string; client_id: string; new_json: string }
    expect(audit).toMatchObject({ action: 'BILLING_NOTE_SUGGEST', target_id: 'cl-pat', client_id: 'cl-pat' })
    expect(audit.new_json).not.toContain('deed')
    const usage = gptDb.sqlite.prepare('SELECT request_kind, request_metadata FROM gpt_usage ORDER BY rowid DESC LIMIT 1').get() as { request_kind: string; request_metadata: string }
    expect(usage.request_kind).toBe('billing-note-suggestion')
    expect(JSON.parse(usage.request_metadata)).toMatchObject({ clientNumber: '501', matterNumber: '501.0', pastEntries: 2, workstreamNotes: 1, workstreamMonths: '3' })
    expect(usage.request_metadata).not.toContain('deed')
  })

  it("uses the person's own model over the firm default", async () => {
    const { second } = await twoModels()
    await call('PUT', '/v1/me/preferences', { aiModelCode: second.gptCode }, 'staff')
    const suggestion = await data(await call('POST', '/v1/workstream/billing-note-suggestion', body({ context: { pastBilling: false, workstreamMonths: 'none' } }), 'staff'), BillingNoteSuggestionData)
    expect(suggestion.model.gptCode).toBe(second.gptCode)
    expect(suggestion.sent).toEqual({ pastEntries: 0, workstreamNotes: 0, instructions: false })
    expect(providerBodies.at(-1)).not.toContain('pour-over')
  })

  it('refuses when switched off, over the limit, for a stranger matter, an unknown client, no model, or an unreadable answer', async () => {
    expect((await refusal(await call('POST', '/v1/workstream/billing-note-suggestion', body(), 'staff'), 409)).code).toBe('BILLING_NOTE_NO_MODEL')
    await twoModels()
    expect((await refusal(await call('POST', '/v1/workstream/billing-note-suggestion', body({ clientId: 'cl-none' }), 'staff'), 404)).code).toBe('BILLING_NOTE_CLIENT_NOT_FOUND')
    expect((await refusal(await call('POST', '/v1/workstream/billing-note-suggestion', body({ matterId: 'm-lee-0' }), 'staff'), 422)).code).toBe('BILLING_NOTE_MATTER_NOT_FOR_CLIENT')
    providerText = 'I cannot help with that.'
    expect((await refusal(await call('POST', '/v1/workstream/billing-note-suggestion', body(), 'staff'), 502)).code).toBe('BILLING_NOTE_REPLY_UNREADABLE')
    // API patch 134: the unreadable reply above is marked failed and does not count, so one more suggestion is allowed.
    await call('PUT', '/v1/firm/billing-note-ai', { settings: { enabled: true, pastEntries: 20, hourlyLimit: 1 } })
    providerText = JSON.stringify({ description: 'Call.', hours: null })
    expect((await call('POST', '/v1/workstream/billing-note-suggestion', body(), 'staff')).status).toBe(200)
    expect((await refusal(await call('POST', '/v1/workstream/billing-note-suggestion', body(), 'staff'), 429)).code).toBe('BILLING_NOTE_LIMIT')
    await call('PUT', '/v1/firm/billing-note-ai', { settings: { enabled: false, pastEntries: 20, hourlyLimit: 30 } })
    expect((await refusal(await call('POST', '/v1/workstream/billing-note-suggestion', body(), 'staff'), 409)).code).toBe('BILLING_NOTE_AI_OFF')
    expect((await refusal(await call('POST', '/v1/workstream/billing-note-suggestion', body(), 'client'), 403)).code).toBe('FORBIDDEN')
  })
})

describe('POST /v1/firm/billing-note-ai/test', () => {
  const test = (overrides: Record<string, unknown> = {}, role = 'super_admin') =>
    call('POST', '/v1/firm/billing-note-ai/test', { gptCode: null, noteText: BILLING_NOTE_TEST_SAMPLE_NOTE, workDate: '2026-12-01', samplePastEntries: true, ...overrides }, role)

  it('sends the sample note and entries with the instructions to the firm default, and answers the reply, messages and times', async () => {
    const { first } = await twoModels()
    await call('PUT', '/v1/firm/billing-note-ai', { instructionsMarkdown: '# Firm style' })
    const result = await data(await test(), BillingNoteTestData)
    expect(result.model).toEqual({ gptCode: first.gptCode, name: 'Gemini · gemini-3.7-flash' })
    expect(result.suggestion).toMatchObject({ description: 'Telephone conference with client regarding trust funding.', hours: 0.3 })
    expect(result.replyText).toBe(providerText)
    expect(result.sent).toEqual({ pastEntries: 3, instructions: true })
    expect(result.messages.map((message) => message.role)).toEqual(['system', 'user'])
    expect(result.messages[1]!.content).toContain('999 Sample Client (test)')
    expect(result).toMatchObject({ inputTokens: 900, outputTokens: 60, totalTokens: 960, route: 'direct' })
    expect(result.elapsedMs).toBeGreaterThanOrEqual(0)

    const sent = JSON.parse(providerBodies.at(-1)!) as { generationConfig: { maxOutputTokens: number } }
    expect(sent.generationConfig.maxOutputTokens).toBe(4096) // room for a thinking model's answer
    expect(providerBodies.at(-1)).toContain('review of beneficiary designations') // a sample past entry
    expect(providerBodies.at(-1)).not.toContain('Drafted the pour-over will.') // never a client's records
    expect(providerBodies.at(-1)).not.toContain('Reviewed the trust draft')

    const audit = api.sqlite.prepare("SELECT action, target_id, new_json FROM audit_log WHERE action = 'BILLING_NOTE_TEST'").get() as { action: string; target_id: string; new_json: string }
    expect(audit.target_id).toBe(first.gptCode)
    expect(audit.new_json).not.toContain('beneficiary')
  })

  it('uses the key under the name its connection names, not only "api-key" (API patch 74)', async () => {
    const { first } = await twoModels()
    const model = { provider: 'gemini', model: first.model }
    await call('DELETE', '/v1/gpt/credentials', { model, credentialName: 'api-key' })
    await call('PUT', '/v1/gpt/credentials', { model, credentialName: 'krhomebase-api-key', key: 'AIza-made-up-key-5678' })
    await call('PUT', '/v1/gpt/settings', { model: { ...model, krGptConnectionId: first.krGptConnectionId }, settings: {}, credential: { credentialName: 'krhomebase-api-key' } })
    expect((await data(await test(), BillingNoteTestData)).suggestion).not.toBeNull()
    const suggested = await call('POST', '/v1/workstream/billing-note-suggestion', body())
    expect(suggested.status, await suggested.clone().text()).toBe(200)
    // With no key under any name, the refusal names the missing key.
    await call('DELETE', '/v1/gpt/credentials', { model, credentialName: 'krhomebase-api-key' })
    expect(await refusal(await test(), 502)).toMatchObject({ details: { workerError: 'CONFIG_MISSING_GPT_LLM_CREDENTIAL', diagnosis: { kind: 'configuration', sent: null } } })
    // Only the super admin's test carries the diagnosis; a suggestion does not.
    expect(JSON.stringify(await refusal(await call('POST', '/v1/workstream/billing-note-suggestion', body()), 502))).not.toContain('diagnosis')
  })

  it('uses the model chosen, answers an unreadable reply as written, and does not count toward the hourly limit', async () => {
    const { second } = await twoModels()
    await call('PUT', '/v1/firm/billing-note-ai', { settings: { enabled: true, pastEntries: 20, hourlyLimit: 1 } })
    providerText = 'I cannot help with that.'
    const result = await data(await test({ gptCode: second.gptCode, samplePastEntries: false }), BillingNoteTestData)
    expect(result.model.gptCode).toBe(second.gptCode)
    expect(result.suggestion).toBeNull()
    expect(result.replyText).toBe('I cannot help with that.')
    expect(result.sent).toEqual({ pastEntries: 0, instructions: false })
    providerText = JSON.stringify({ description: 'Call.', hours: null })
    expect((await call('POST', '/v1/workstream/billing-note-suggestion', body(), 'staff')).status).toBe(200)
  })

  it("refuses an unknown model, no default, a staff member, and says the Worker's reason when the model fails", async () => {
    expect((await refusal(await test(), 409)).code).toBe('BILLING_NOTE_NO_MODEL')
    await twoModels()
    expect((await refusal(await test({ gptCode: 'ZZZZ999' }), 409)).code).toBe('BILLING_NOTE_NO_MODEL')
    expect((await refusal(await test({}, 'staff'), 403)).code).toBe('FORBIDDEN')
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ error: { message: 'quota' } }), { status: 429 }))
    const failed = await refusal(await test(), 502)
    expect(failed.code).toBe('BILLING_NOTE_MODEL_FAILED')
    expect((failed.details as { workerError?: string }).workerError).toBeTruthy()
    expect(failed.message).toContain((failed.details as { workerError: string }).workerError)
  })
})

describe('rules', () => {
  it('reads the settings field by field', () => {
    expect(readBillingNoteSettings(null)).toEqual({ enabled: true, pastEntries: 20, hourlyLimit: 300 })
    expect(readBillingNoteSettings('{"enabled":false,"pastEntries":99,"hourlyLimit":5}')).toEqual({ enabled: false, pastEntries: 20, hourlyLimit: 5 })
    expect(readBillingNoteSettings('not json')).toEqual({ enabled: true, pastEntries: 20, hourlyLimit: 300 })
  })

  it('turns a stored note into plain text', () => {
    expect(plainNoteText('<p>One &amp; <b>two</b></p><p>three</p>', 'html')).toBe('One & two\nthree')
    expect(plainNoteText(null, 'html')).toBe('')
  })

  it('works out the first day of WorkStream notes', () => {
    const now = new Date('2026-12-01T12:00:00.000Z')
    expect(workstreamSince('none', now)).toBeUndefined()
    expect(workstreamSince('all', now)).toBeNull()
    expect(workstreamSince('1', now)).toBe('2026-11-01')
    expect(workstreamSince('6', now)).toBe('2026-06-01')
  })

  it('builds the frame alone without instructions, and keeps the user message under the cap', () => {
    const long = Array.from({ length: 300 }, (_, index) => ({ at: '2026-11-01', type: 'Notes', matterNumber: '501.0', subject: `Note ${index}`, body: 'x'.repeat(2000), format: 'plain' }))
    const prompt = buildBillingNoteMessages({ instructions: null, client: { clientNumber: '501', displayName: 'Pat' }, matter: null, body: { noteText: 'A note', workDate: '2026-12-01' }, pastEntries: null, workstreamNotes: long })
    expect(prompt.messages[0]).toEqual({ role: 'system', content: BILLING_NOTE_FRAME })
    expect(prompt.messages[1]!.content.length).toBeLessThan(60_000)
    expect(prompt.sent.workstreamNotes).toBeGreaterThan(0)
    expect(prompt.sent.workstreamNotes).toBeLessThan(300)
    expect(prompt.messages[1]!.content).toContain('not chosen')
  })

  it('reads the model answer from JSON with words around it', () => {
    expect(parseBillingNoteReply('Here:\n```json\n{"description":"Work.","hours":"1.26","activityCategory":"Pondering","similarEntries":[{"date":"2026-01-01"}, 4]}\n```')).toEqual({
      description: 'Work.',
      hours: 1.3,
      activityCategory: 'Pondering',
      similarEntries: [{ date: '2026-01-01', matterNumber: null, reason: '' }],
    })
    expect(parseBillingNoteReply('{"hours": 1}')).toBeNull()
    expect(parseBillingNoteReply('{"description":"x","hours":0}')?.hours).toBeNull()
  })
})
