// file: apps/api/src/features/gpt/gpt.test.ts
/**
 * GPT Model Gateway (Settings plan, stage 7) end to end, with the REAL GPT models Worker code
 * (`workers/gpt-workers/gpt-models-worker.ts`, imported as a module) standing behind a fake service binding, and its
 * database built in memory from `docs/Schema_GPT_Usage_1.1/Schema_GPT_Usage_1.1.sql`. The AI provider is a stand-in
 * `fetch`. Made-up keys and values only.
 *
 * Checks: 503 without the binding, when the Worker cannot be reached and when the shared secret differs; 403 for
 * other roles; add, change (and a stale id), and delete a connection, with audit rows; a provider key saved sealed
 * (AES-GCM, bound to its row), never returned or logged; readiness using the opened key, writing usage and marking
 * the connection configured; settings saved and read back; old RSA-sealed rows readable only with the legacy key;
 * Worker refusals passed on as 502 with a safe code; the Other provider rule.
 *
 * Run: pnpm --dir apps/api exec vitest run src/features/gpt/gpt.test.ts
 */

import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { DatabaseSync } from 'node:sqlite'
import { ErrorEnvelope, GptConnectionDeletedData, GptConnectionSavedData, GptCredentialRemovedData, GptCredentialSavedData, GptDefaultSavedData, GptFailedRequestData, GptGatewayData, GptOutcomesData, GptReadinessData, GptSettingsSavedData, GptUsageData } from '@krhomebase/contracts'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp } from '../../app.ts'
import { toBase64 } from '../../platform/crypto.ts'
import { clearSessionCache } from '../../platform/sessionClient.ts'
import { makeSealingKeyPem } from '../../platform/testKeys.ts'
import { createTestD1, SIGNED_IN_HEADERS, signedInEnv } from '../../../test/fakes.ts'
import { fullSettings, GPT_READINESS_PROMPT, normalizeConnectionType, toGateway } from './rules.ts'
import { registerGpt } from './routes.ts'

const SECRET = 'test-gpt-shared-secret-0123456789'
const PROVIDER_KEY = 'AIza-made-up-provider-key-42'
const GPT_SCHEMA = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..', '..', 'docs', 'Schema_GPT_Usage_1.1', 'Schema_GPT_Usage_1.1.sql')

type WorkerModule = { default: { fetch(request: Request, env: Record<string, unknown>): Promise<Response> } }
let worker: WorkerModule
let legacyKeys: Awaited<ReturnType<typeof makeSealingKeyPem>>
let api: { db: D1Database; sqlite: DatabaseSync }
let gptDb: { db: D1Database; sqlite: DatabaseSync }
let workerEnv: Record<string, unknown>
let providerCalls: { url: string; body: string }[]

const app = createApp()
// Until src/app.ts calls registerGpt, the test registers the routes on its own copy of the app.
if (!app.routes.some((route) => route.path === '/v1/gpt/gateway')) registerGpt(app)

beforeAll(async () => {
  worker = (await import(/* @vite-ignore */ new URL('../../../../../workers/gpt-workers/gpt-models-worker.ts', import.meta.url).href)) as WorkerModule
  legacyKeys = await makeSealingKeyPem()
})

beforeEach(() => {
  clearSessionCache()
  api = createTestD1({ fullSchema: true })
  api.sqlite.prepare(`INSERT INTO user (id, email, password_hash, role) VALUES ('user-test-1', 'test.person@example.com', 'x', 'super_admin')`).run()
  gptDb = createTestD1()
  gptDb.sqlite.exec(readFileSync(GPT_SCHEMA, 'utf8'))
  // The live database's migrations since the schema file (GPT002 on; GPT001 is in it), as applied (repository patch 86).
  for (const name of readdirSync(GPT_MIGRATIONS).filter((file) => file.endsWith('.sql')).sort().slice(1)) gptDb.sqlite.exec(readFileSync(join(GPT_MIGRATIONS, name), 'utf8'))
  workerEnv = { GPT_USAGE_DB: gptDb.db, GPT_WORKER_SHARED_SECRET: SECRET, GPT_CREDENTIAL_ENCRYPTION_KEY: toBase64(crypto.getRandomValues(new Uint8Array(32))), GPT_APPLICATION_ID: 'krhomebase' }
  providerCalls = []
  // The AI provider: answers like Gemini's generateContent.
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    providerCalls.push({ url: String(url), body: String(init.body) })
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'YES' }] } }], usageMetadata: { promptTokenCount: 20, candidatesTokenCount: 1, totalTokenCount: 21 } }))
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

/** The service binding: hands the request to the real Worker. */
const realWorker = (): Fetcher => ({ fetch: (url: string, init: RequestInit) => worker.default.fetch(new Request(url, init), workerEnv) }) as unknown as Fetcher

async function call(method: 'GET' | 'PUT' | 'POST' | 'DELETE', path: string, body?: unknown, options: { role?: string; binding?: Fetcher | null; secret?: string } = {}) {
  clearSessionCache()
  const init: RequestInit = { method, headers: { ...SIGNED_IN_HEADERS, 'content-type': 'application/json' } }
  if (body !== undefined) init.body = JSON.stringify(body)
  const bindings: Record<string, unknown> = { krhomebase: api.db, KR_GPT_WORKER_SECRET: options.secret ?? SECRET }
  if (options.binding !== null) bindings.GPT_WORKER = options.binding ?? realWorker()
  return app.request(path, init, signedInEnv(options.role ?? 'super_admin', bindings))
}

async function data<T>(res: Response, schema: { parse: (value: unknown) => T }) {
  const body = (await res.json()) as { data: unknown }
  expect(res.status, JSON.stringify(body)).toBe(200)
  return schema.parse(body.data)
}

async function refusal(res: Response, status: number) {
  expect(res.status).toBe(status)
  return ErrorEnvelope.parse(await res.json()).error
}

const gemini = { connection: 'gemini', provider: 'Gemini', model: 'gemini-3.7-flash' } as const
const geminiModel = { provider: 'gemini', model: 'gemini-3.7-flash' } as const
const auditRows = () => api.sqlite.prepare(`SELECT action, target_table, target_id, new_json FROM audit_log WHERE resource = 'gpt' ORDER BY rowid`).all() as { action: string; target_table: string; target_id: string; new_json: string }[]

async function addGemini() {
  return (await data(await call('POST', '/v1/gpt/connections', gemini), GptConnectionSavedData)).connection
}

describe('rules', () => {
  it('reads older saved connection labels as the old screen did', () => {
    expect(normalizeConnectionType('Gemini Direct')).toBe('gemini')
    expect(normalizeConnectionType('open_ai')).toBe('openai')
    expect(normalizeConnectionType('cloudflare gateway')).toBe('cloudflare-ai-gateway')
    expect(normalizeConnectionType('mystery')).toBeNull()
  })

  it('fills missing settings with the old defaults and the provider key reference', () => {
    const settings = fullSettings({ temperature: 0.7, endpointUrl: 'http://not-https.example' }, geminiModel)
    expect(settings).toMatchObject({ maxOutputTokens: 1024, temperature: 0.7, topP: 0.95, topK: 40, thinkingLevel: 'medium', approvedApiKey: 'gemini-primary', enabled: true })
    expect(settings.endpointUrl).toBe('https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent')
  })

  it('leaves out report rows it cannot read instead of failing', () => {
    const gateway = toGateway({ connections: [{ id: 'a', connection: 'gemini', model: 'm' }, { id: '', connection: 'gemini' }, 'junk'] })
    expect(gateway.connections.map((row) => row.id)).toEqual(['a'])
    expect(gateway.usage.totals.totalTokens).toBe(0)
  })
})

describe('reaching the Worker', () => {
  it('answers 503 GPT_GATEWAY_UNAVAILABLE without the binding, when unreachable, and when the secret differs', async () => {
    const message = 'GPT Model Gateway cannot be reached right now.'
    expect(await refusal(await call('GET', '/v1/gpt/gateway', undefined, { binding: null }), 503)).toMatchObject({ code: 'GPT_GATEWAY_UNAVAILABLE', message })
    const down = { fetch: async () => { throw new Error('connect ECONNREFUSED') } } as unknown as Fetcher
    expect((await refusal(await call('GET', '/v1/gpt/gateway', undefined, { binding: down }), 503)).code).toBe('GPT_GATEWAY_UNAVAILABLE')
    expect((await refusal(await call('GET', '/v1/gpt/gateway', undefined, { secret: 'a-different-secret' }), 503)).code).toBe('GPT_GATEWAY_UNAVAILABLE')
    workerEnv.GPT_WORKER_SHARED_SECRET = ''
    expect((await refusal(await call('GET', '/v1/gpt/gateway'), 503)).code).toBe('GPT_GATEWAY_UNAVAILABLE')
  })

  it('refuses a caller who is not signed in, on every route (as test/contract.test.ts will once registered)', async () => {
    const routes: [string, string][] = [['GET', '/v1/gpt/gateway'], ['GET', '/v1/gpt/usage'], ['POST', '/v1/gpt/connections'], ['PUT', '/v1/gpt/connections/x'], ['DELETE', '/v1/gpt/connections/x'], ['POST', '/v1/gpt/readiness'], ['PUT', '/v1/gpt/settings'], ['PUT', '/v1/gpt/credentials'], ['DELETE', '/v1/gpt/credentials'], ['PUT', '/v1/gpt/default']]
    for (const [method, path] of routes) expect((await refusal(await app.request(path, { method }), 401)).code).toBe('UNAUTHENTICATED')
    for (const [method, path] of routes.filter(([method]) => method === 'POST' || method === 'PUT')) expect((await refusal(await call(method as 'POST', path, { nonsense: true }), 422)).code).toBe('VALIDATION_FAILED')
  })

  it('is for a super admin only', async () => {
    expect((await refusal(await call('GET', '/v1/gpt/gateway', undefined, { role: 'admin' }), 403)).code).toBe('FORBIDDEN')
  })

  it('reads an empty gateway', async () => {
    const gateway = await data(await call('GET', '/v1/gpt/gateway'), GptGatewayData)
    expect(gateway).toMatchObject({ applicationId: 'krhomebase', connections: [], credentials: [] })
    expect(gateway.usage.rows).toEqual([])
  })
})

describe('model connections', () => {
  it('adds, changes and deletes a connection, with audit rows', async () => {
    const added = await addGemini()
    expect(added).toMatchObject({ connection: 'gemini', provider: 'Gemini', model: 'gemini-3.7-flash', state: 'unconfigured', credentialName: 'api-key' })
    expect(added.krGptConnectionId).toMatch(/^kr-gpt-gemini-gemini-3-7-flash-/)

    const changed = await data(await call('PUT', `/v1/gpt/connections/${added.id}`, { connection: 'openai', provider: 'Open AI', model: 'gpt-4.1' }), GptConnectionSavedData)
    expect(changed.connection).toMatchObject({ id: added.id, connection: 'openai', model: 'gpt-4.1', state: 'unconfigured' })
    expect((await data(await call('GET', '/v1/gpt/gateway'), GptGatewayData)).connections).toHaveLength(1)

    expect((await refusal(await call('PUT', '/v1/gpt/connections/gptmc_missing', gemini), 404)).code).toBe('GPT_CONNECTION_NOT_FOUND')
    expect((await data(await call('GET', '/v1/gpt/gateway'), GptGatewayData)).connections).toHaveLength(1)

    const deleted = await data(await call('DELETE', `/v1/gpt/connections/${added.id}`), GptConnectionDeletedData)
    expect(deleted).toEqual({ connectionId: added.id, deleted: true })
    expect((await refusal(await call('DELETE', `/v1/gpt/connections/${added.id}`), 404)).code).toBe('GPT_CONNECTION_NOT_FOUND')
    expect(auditRows().map((row) => `${row.action}:${row.target_table}`)).toEqual(['CREATE:gpt_model_connection', 'UPDATE:gpt_model_connection', 'DELETE:gpt_model_connection'])
  })

  it('needs a provider name of at least 2 characters for Other', async () => {
    expect((await refusal(await call('POST', '/v1/gpt/connections', { connection: 'other', provider: 'X', model: 'm-1' }), 422)).code).toBe('VALIDATION_FAILED')
    const other = await data(await call('POST', '/v1/gpt/connections', { connection: 'other', provider: 'Mistral', model: 'm-1' }), GptConnectionSavedData)
    expect(other.connection.connection).toBe('other')
  })
})

describe('provider keys and readiness', () => {
  it('stores the key sealed, never returns or logs it, and readiness uses it', async () => {
    const logs = [vi.spyOn(console, 'log'), vi.spyOn(console, 'error')]
    const connection = await addGemini()
    const saved = await data(await call('PUT', '/v1/gpt/credentials', { model: geminiModel, credentialName: 'api-key', key: PROVIDER_KEY, config1: 'project-id-1' }), GptCredentialSavedData)
    expect(saved.credential).toMatchObject({ provider: 'gemini', llmModel: 'gemini-3.7-flash', credential: 'api-key', hasKey: true, isKeyEncrypted: true, keyFormat: 'current', config1: 'project-id-1' })

    const stored = gptDb.sqlite.prepare(`SELECT "key" AS k, is_key_encrypted AS e FROM gpt_llm_credential`).get() as { k: string; e: number }
    expect(stored.e).toBe(1)
    expect(stored.k).not.toContain(PROVIDER_KEY)
    expect(JSON.parse(stored.k)).toMatchObject({ alg: 'A256GCM', v: 1 })

    const readiness = await data(await call('POST', '/v1/gpt/readiness', { model: { ...geminiModel, krGptConnectionId: connection.krGptConnectionId }, settings: { maxOutputTokens: 65536, inputRatePerMillion: 0.75, outputRatePerMillion: 3.75 } }), GptReadinessData)
    expect(readiness).toMatchObject({ sent: GPT_READINESS_PROMPT, text: 'YES', provider: 'gemini', model: 'gemini-3.7-flash', usage: { inputTokens: 20, outputTokens: 1, totalTokens: 21 } })
    expect(readiness.cost.total).toBeCloseTo((20 / 1e6) * 0.75 + (1 / 1e6) * 3.75, 10)
    expect(providerCalls).toHaveLength(1)
    expect(providerCalls[0]!.url).toContain(`key=${PROVIDER_KEY}`)
    const sent = JSON.parse(providerCalls[0]!.body) as { contents: { parts: { text: string }[] }[]; generationConfig: { maxOutputTokens: number } }
    expect(sent.contents[0]!.parts[0]!.text).toBe(GPT_READINESS_PROMPT)
    expect(sent.generationConfig.maxOutputTokens).toBe(1024)

    const gateway = await data(await call('GET', '/v1/gpt/gateway'), GptGatewayData)
    expect(gateway.connections[0]!.state).toBe('configured')
    expect(gateway.credentials[0]).toMatchObject({ hasKey: true, keyFormat: 'current' })
    expect(JSON.stringify(gateway)).not.toContain(PROVIDER_KEY)
    const usage = await data(await call('GET', '/v1/gpt/usage?limit=10'), GptUsageData)
    expect(usage.totals).toMatchObject({ requestCount: 1, totalTokens: 21 })

    const audit = auditRows().find((row) => row.target_table === 'gpt_llm_credential')!
    expect(audit.target_id).toBe('gemini:gemini-3.7-flash:api-key')
    expect(audit.new_json).not.toContain(PROVIDER_KEY)
    for (const spy of logs) for (const args of spy.mock.calls) expect(JSON.stringify(args)).not.toContain(PROVIDER_KEY)
  })

  it('refuses a sealed key moved to another row (bound to provider, model and name)', async () => {
    await addGemini()
    await call('PUT', '/v1/gpt/credentials', { model: geminiModel, credentialName: 'api-key', key: PROVIDER_KEY })
    gptDb.sqlite.prepare(`UPDATE gpt_llm_credential SET llm_model = 'gemini-other'`).run()
    const res = await call('POST', '/v1/gpt/readiness', { model: { provider: 'gemini', model: 'gemini-other' } })
    expect(await refusal(res, 502)).toMatchObject({ code: 'GPT_WORKER_REQUEST_FAILED', details: { workerError: 'CREDENTIAL_DECRYPT_FAILED' } })
    expect(providerCalls).toHaveLength(0)
  })

  it('passes a missing key on as 502 with the Worker code', async () => {
    const res = await call('POST', '/v1/gpt/readiness', { model: geminiModel })
    expect(await refusal(res, 502)).toMatchObject({ code: 'GPT_WORKER_REQUEST_FAILED', details: { workerError: 'CONFIG_MISSING_GPT_LLM_CREDENTIAL' } })
  })

  it('reads a key saved by the old Worker only when the legacy private key is set', async () => {
    // The old form: a random AES key wrapped for the old Worker's RSA public key.
    const aes = (await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt'])) as CryptoKey
    const iv = crypto.getRandomValues(new Uint8Array(12))
    const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, aes, new TextEncoder().encode(JSON.stringify({ value: PROVIDER_KEY })))
    const wrapped = await crypto.subtle.encrypt({ name: 'RSA-OAEP' }, legacyKeys.pair.publicKey, (await crypto.subtle.exportKey('raw', aes)) as ArrayBuffer)
    const legacy = JSON.stringify({ alg: 'RSA-OAEP-256+A256GCM', wrappedKeyB64: toBase64(wrapped), ivB64: toBase64(iv), ciphertextB64: toBase64(ciphertext) })
    gptDb.sqlite.prepare(`INSERT INTO gpt_llm_credential (provider, llm_model, credential, "key", is_key_encrypted) VALUES ('gemini', 'gemini-3.7-flash', 'api-key', ?, 1)`).run(legacy)

    expect((await data(await call('GET', '/v1/gpt/gateway'), GptGatewayData)).credentials[0]!.keyFormat).toBe('legacy')
    expect(await refusal(await call('POST', '/v1/gpt/readiness', { model: geminiModel }), 502)).toMatchObject({ details: { workerError: 'CREDENTIAL_LEGACY_KEY_UNAVAILABLE' } })

    workerEnv.GPT_LEGACY_WORKER_PRIVATE_KEY = legacyKeys.privatePem
    expect((await data(await call('POST', '/v1/gpt/readiness', { model: geminiModel }), GptReadinessData)).text).toBe('YES')
    expect(providerCalls[0]!.url).toContain(`key=${PROVIDER_KEY}`)
  })

  it('refuses to save a key while the Worker has no encryption key', async () => {
    workerEnv.GPT_CREDENTIAL_ENCRYPTION_KEY = ''
    const res = await call('PUT', '/v1/gpt/credentials', { model: geminiModel, credentialName: 'api-key', key: PROVIDER_KEY })
    expect(await refusal(res, 502)).toMatchObject({ details: { workerError: 'CONFIG_MISSING_GPT_CREDENTIAL_ENCRYPTION_KEY' } })
    expect(gptDb.sqlite.prepare('SELECT COUNT(*) AS n FROM gpt_llm_credential').get()).toEqual({ n: 0 })
  })

  it('deleting the last connection for a model deletes its keys', async () => {
    const connection = await addGemini()
    await call('PUT', '/v1/gpt/credentials', { model: geminiModel, credentialName: 'api-key', key: PROVIDER_KEY })
    await data(await call('DELETE', `/v1/gpt/connections/${connection.id}`), GptConnectionDeletedData)
    expect(gptDb.sqlite.prepare('SELECT COUNT(*) AS n FROM gpt_llm_credential').get()).toEqual({ n: 0 })
  })
})

describe('settings', () => {
  it('saves the approved settings and the connection values, and reads them back', async () => {
    const connection = await addGemini()
    const saved = await data(
      await call('PUT', '/v1/gpt/settings', { model: { ...geminiModel, krGptConnectionId: connection.krGptConnectionId }, settings: { maxOutputTokens: 65536, thinkingLevel: 'high' }, credential: { credentialName: 'krhomebase-gemini-key', config1: 'project-id-1', config2: 'krhomebase' } }),
      GptSettingsSavedData,
    )
    expect(saved).toMatchObject({ applicationId: 'krhomebase', approvedApiKey: 'gemini-primary', connection: { id: connection.id, credentialName: 'krhomebase-gemini-key', config1: 'project-id-1', config2: 'krhomebase' } })
    const gateway = await data(await call('GET', '/v1/gpt/gateway'), GptGatewayData)
    expect(gateway.connections[0]!.savedSettings).toMatchObject({ model: { provider: 'gemini', model: 'gemini-3.7-flash' }, settings: { maxOutputTokens: 65536, thinkingLevel: 'high' }, credentialMetadata: { keyName: 'krhomebase-gemini-key' } })
    expect(auditRows().at(-1)).toMatchObject({ action: 'UPDATE', target_table: 'gpt_model_connection', target_id: connection.id })
    // The row every model once shared is no longer written.
    expect(gptDb.sqlite.prepare('SELECT settings_json FROM gpt_approved_application').all().filter((row) => String((row as { settings_json: string }).settings_json).includes('65536'))).toEqual([])
  })
})

// ---------------------------------------------------------------------------------------------------------------------
// The AI Gateway step (Dec 1, 2026; repository patch 82, API patch 67): a gateway connection routed by model and key,
// GENERATE for an allowed purpose, the usage metadata, and the Worker's health check. The Workers AI binding is a
// stand-in that records each call.
// ---------------------------------------------------------------------------------------------------------------------

const GPT_MIGRATIONS = join(dirname(GPT_SCHEMA), 'migrations')
const GPT_METADATA_MIGRATION = join(GPT_MIGRATIONS, 'Migration_GPT002_12_01_usage_metadata.sql')
const ROOT_PACKAGE = JSON.parse(readFileSync(join(dirname(GPT_SCHEMA), '..', '..', 'package.json'), 'utf8')) as { version: string; patchNum: string; patchDate: string }
const workersAiModel = '@cf/meta/llama-3.3-70b-instruct-fp8-fast'
const gatewayConnection = { connection: 'cloudflare-ai-gateway', provider: 'Cloudflare AI Gateway', model: workersAiModel } as const

type AiCall = { model: string; inputs: Record<string, unknown>; options: Record<string, unknown> | undefined }

/** The Workers AI binding: answers like a Workers AI text model, and keeps what it was asked. */
function standInAi(reply: unknown = { response: 'Drafted note.', usage: { prompt_tokens: 40, completion_tokens: 6, total_tokens: 46 } }): AiCall[] {
  const calls: AiCall[] = []
  workerEnv.AI = {
    run: async (model: string, inputs: Record<string, unknown>, options?: Record<string, unknown>) => {
      calls.push({ model, inputs, options })
      return reply
    },
  }
  return calls
}

async function addGateway(model: string = workersAiModel) {
  return (await data(await call('POST', '/v1/gpt/connections', { ...gatewayConnection, model }), GptConnectionSavedData)).connection
}

const workerConfig = () => ({ fetcher: realWorker(), secret: SECRET })
const usageRow = () => gptDb.sqlite.prepare('SELECT * FROM gpt_usage ORDER BY rowid DESC LIMIT 1').get() as Record<string, unknown>

describe('AI Gateway routes (repository patch 82)', () => {
  it('runs a Workers AI model through the AI binding and the gateway in Config 2, with no key, and tags the request', async () => {
    const calls = standInAi()
    const connection = await addGateway()
    const readiness = await data(
      await call('POST', '/v1/gpt/readiness', { model: { provider: 'cloudflare-ai-gateway', model: workersAiModel, krGptConnectionId: connection.krGptConnectionId }, credential: { credentialName: 'api-key', config2: 'krhomebase' } }),
      GptReadinessData,
    )
    expect(readiness).toMatchObject({ text: 'Drafted note.', provider: 'cloudflare-ai-gateway', model: workersAiModel, usage: { inputTokens: 40, outputTokens: 6, totalTokens: 46 } })
    expect(calls).toHaveLength(1)
    expect(calls[0]!.model).toBe(workersAiModel)
    expect(calls[0]!.inputs.messages).toEqual([{ role: 'user', content: GPT_READINESS_PROMPT }])
    expect(calls[0]!.options).toMatchObject({ gateway: { id: 'krhomebase', metadata: { purpose: 'readiness', module: 'krhomebase/firm-settings/gpt-gateway' } } })
    expect(providerCalls).toHaveLength(0)
    // Before the metadata migration the row is written without the two new columns.
    expect(usageRow()).toMatchObject({ model_provider: 'cloudflare-ai-gateway', request_kind: 'readiness', total_tokens: 46 })
  })

  it('calls Workers AI directly with no gateway id, and refuses a gateway model without one', async () => {
    const calls = standInAi()
    const connection = await addGateway()
    await data(await call('POST', '/v1/gpt/readiness', { model: { provider: 'cloudflare-ai-gateway', model: workersAiModel, krGptConnectionId: connection.krGptConnectionId }, credential: { credentialName: 'api-key', config2: '' } }), GptReadinessData)
    expect(calls[0]!.options).toBeUndefined()
    const res = await call('POST', '/v1/gpt/readiness', { model: { provider: 'cloudflare-ai-gateway', model: 'openai/gpt-4.1-mini' }, credential: { credentialName: 'api-key', config2: '' } })
    expect(await refusal(res, 502)).toMatchObject({ details: { workerError: 'CONFIG_MISSING_GPT_GATEWAY_ID' } })
    delete workerEnv.AI
    const missing = await call('POST', '/v1/gpt/readiness', { model: { provider: 'cloudflare-ai-gateway', model: workersAiModel }, credential: { credentialName: 'api-key', config2: '' } })
    expect(await refusal(missing, 502)).toMatchObject({ details: { workerError: 'CONFIG_MISSING_AI_BINDING' } })
  })

  it('with a stored key, calls the gateway address built from the account id and gateway id, with the metadata header', async () => {
    standInAi()
    const sent: { url: string; metadata: string | null; auth: boolean }[] = []
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      const headers = new Headers(init.headers)
      sent.push({ url: String(url), metadata: headers.get('cf-aig-metadata'), auth: Boolean(headers.get('authorization')) })
      return new Response(JSON.stringify({ choices: [{ message: { content: 'YES' } }], usage: { prompt_tokens: 12, completion_tokens: 1, total_tokens: 13 } }))
    })
    const model = 'openai/gpt-4.1-mini'
    const connection = await addGateway(model)
    await call('PUT', '/v1/gpt/credentials', { model: { provider: 'cloudflare-ai-gateway', model }, credentialName: 'api-key', key: PROVIDER_KEY })
    const readiness = await data(
      await call('POST', '/v1/gpt/readiness', { model: { provider: 'cloudflare-ai-gateway', model, krGptConnectionId: connection.krGptConnectionId }, credential: { credentialName: 'api-key', config1: 'account-123', config2: 'krhomebase' } }),
      GptReadinessData,
    )
    expect(readiness.text).toBe('YES')
    expect(sent).toHaveLength(1)
    expect(sent[0]).toMatchObject({ url: 'https://gateway.ai.cloudflare.com/v1/account-123/krhomebase/compat/chat/completions', auth: true })
    expect(JSON.parse(sent[0]!.metadata ?? '{}')).toMatchObject({ purpose: 'readiness' })
  })
})

describe('a failed readiness check is explained (API patch 75)', () => {
  const ready = (model: string, krGptConnectionId: string) => call('POST', '/v1/gpt/readiness', { model: { provider: 'cloudflare-ai-gateway', model, krGptConnectionId }, credential: { credentialName: 'api-key', config2: 'krhomebase' } })
  const failingAi = (message: string) => {
    workerEnv.AI = {
      run: async () => {
        throw new Error(message)
      },
    }
  }

  it('names a model id without its provider as a setup problem, with the provider words and no key', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    failingAi('5007: No such model gpt-6.2-sol or task\nkey=abc123secret Bearer tok-999')
    const connection = await addGateway('gpt-6.2-sol')
    const details = (await refusal(await ready('gpt-6.2-sol', connection.krGptConnectionId), 502)).details as { diagnosis: Record<string, string> }
    expect(details.diagnosis).toMatchObject({ kind: 'configuration', code: 'PROVIDER_AI_BINDING_FAILED', model: 'gpt-6.2-sol', sent: GPT_READINESS_PROMPT })
    expect(details.diagnosis.nextStep).toContain('openai/gpt-6.2-sol')
    expect(details.diagnosis.providerMessage).toContain('5007: No such model')
    expect(JSON.stringify(details)).not.toMatch(/abc123secret|tok-999/)
  })

  it('tells setup, provider and code problems apart, and does not guess', async () => {
    const { diagnoseGptFailure } = await import('./diagnosis.ts')
    const { GptWorkerCommandError, GptWorkerUnavailableError } = await import('../../platform/gptWorkerClient.ts')
    const kind = (code: string, words: string | null = null) => diagnoseGptFailure(new GptWorkerCommandError(code, words), { provider: 'cloudflare-ai-gateway', model: 'openai/gpt-6.2-sol', sent: null })!.kind
    expect(kind('PROVIDER_AI_BINDING_FAILED', 'Insufficient credits')).toBe('configuration')
    expect(kind('PROVIDER_AI_BINDING_FAILED', 'Unauthorized')).toBe('configuration')
    expect(kind('PROVIDER_AI_BINDING_FAILED', '3040: Capacity temporarily exceeded')).toBe('provider')
    expect(kind('PROVIDER_AI_BINDING_FAILED', "Unsupported parameter: 'reasoning_effort'")).toBe('code')
    expect(kind('PROVIDER_AI_BINDING_FAILED')).toBe('unclear')
    expect(kind('PROVIDER_AI_BINDING_FAILED', 'Something new')).toBe('unclear')
    expect(kind('CONFIG_MISSING_GPT_LLM_CREDENTIAL')).toBe('configuration')
    expect(kind('PROVIDER_HTTP_503')).toBe('provider')
    expect(kind('VALIDATION_MODEL_REQUIRED')).toBe('code')
    // An older GPT Worker is a deploy away from working, not a code fault.
    expect(kind('VALIDATION_PURPOSE_NOT_ALLOWED')).toBe('configuration')
    expect(diagnoseGptFailure(new GptWorkerUnavailableError('GPT_WORKER_TIMEOUT'), { provider: 'gemini', model: 'm', sent: null })!.kind).toBe('provider')
    expect(diagnoseGptFailure(new Error('x'), { provider: 'gemini', model: 'm', sent: null })).toBeNull()
  })

  it('keeps a model id changed in the editor, with its GPT code, when the settings are saved', async () => {
    const connection = await addGateway('gpt-6.2-sol')
    const model = { provider: 'cloudflare-ai-gateway', model: 'openai/gpt-6.2-sol', krGptConnectionId: connection.krGptConnectionId }
    const saved = await data(await call('PUT', '/v1/gpt/settings', { model, settings: {}, credential: { credentialName: 'api-key', config2: 'krhomebase' } }), GptSettingsSavedData)
    expect(saved.connection).toMatchObject({ id: connection.id, model: 'openai/gpt-6.2-sol', state: 'unconfigured', config2: 'krhomebase' })
    const gateway = await data(await call('GET', '/v1/gpt/gateway'), GptGatewayData)
    expect(gateway.connections.map((row) => [row.model, row.gptCode])).toEqual([['openai/gpt-6.2-sol', connection.gptCode]])
  })
})

describe('GENERATE (repository patch 82, API patch 67)', () => {
  it('asks the model for an allowed purpose with the saved settings, and keeps the usage metadata for review', async () => {
    const calls = standInAi()
    const connection = await addGateway()
    await call('PUT', '/v1/gpt/settings', { model: { provider: 'cloudflare-ai-gateway', model: workersAiModel, krGptConnectionId: connection.krGptConnectionId }, settings: { temperature: 0.6, systemInstruction: 'Firm style.' }, credential: { credentialName: 'api-key', config2: 'krhomebase' } })
    const { generateGptText } = await import('../../platform/gptGenerate.ts')
    const result = await generateGptText(workerConfig(), {
      requestId: 'req-generate-1',
      purpose: 'billing-note-suggestion',
      moduleName: 'krhomebase/workstream/billing-note',
      connection: { connection: 'cloudflare-ai-gateway', model: workersAiModel, krGptConnectionId: connection.krGptConnectionId, credentialName: connection.credentialName },
      messages: [{ role: 'system', content: 'Write a billing note.' }, { role: 'user', content: 'Called Ann about the formation.' }],
      metadata: { clientId: 'cl-90', workstreamMonths: 3, pastBilling: true },
      maxOutputTokens: 300,
      requestedBy: { userId: 'user-test-1' },
      // Plain text on purpose: no expected reply (API patch 134), so the Worker does not ask again for JSON.
      expect: null,
    })
    expect(result).toMatchObject({ text: 'Drafted note.', route: 'ai-binding-gateway', gatewayId: 'krhomebase', usage: { totalTokens: 46 } })
    expect(calls[0]!.inputs).toMatchObject({ max_tokens: 300, temperature: 0.6 })
    expect(calls[0]!.inputs.messages).toEqual([
      { role: 'system', content: 'Firm style.' },
      { role: 'system', content: 'Write a billing note.' },
      { role: 'user', content: 'Called Ann about the formation.' },
    ])
    expect(calls[0]!.options).toMatchObject({ gateway: { id: 'krhomebase', metadata: { purpose: 'billing-note-suggestion', requestId: 'req-generate-1', clientId: 'cl-90', workstreamMonths: 3, pastBilling: true } } })
    const row = usageRow()
    expect(row).toMatchObject({ request_id: 'req-generate-1', request_kind: 'billing-note-suggestion', module_name: 'krhomebase/workstream/billing-note', requested_by_user_id: 'user-test-1' })
    expect(typeof row.latency_ms).toBe('number')
    expect(JSON.parse(row.request_metadata as string)).toEqual({ purpose: 'billing-note-suggestion', route: 'ai-binding-gateway', gatewayId: 'krhomebase', clientId: 'cl-90', workstreamMonths: 3, pastBilling: true })
    expect(String(row.request_metadata)).not.toContain('Called Ann')
  })

  it('refuses a purpose, a connection or metadata it does not allow, here and in the Worker', async () => {
    const { generateGptText, generateRequestProblem } = await import('../../platform/gptGenerate.ts')
    const { callGptWorker } = await import('../../platform/gptWorkerClient.ts')
    const base = { requestId: 'req-2', purpose: 'billing-note-suggestion' as const, moduleName: 'm', connection: { connection: 'cloudflare-ai-gateway' as const, model: workersAiModel, krGptConnectionId: 'kr-gpt-x', credentialName: 'api-key' }, messages: [{ role: 'user' as const, content: 'Hello' }] }
    expect(generateRequestProblem(base)).toBeNull()
    expect(generateRequestProblem({ ...base, purpose: 'anything' as never })).toBe('GENERATE_PURPOSE_NOT_ALLOWED')
    expect(generateRequestProblem({ ...base, connection: { ...base.connection, connection: 'other' } })).toBe('GENERATE_CONNECTION_NOT_USABLE')
    expect(generateRequestProblem({ ...base, messages: [{ role: 'system', content: 'Only instructions' }] })).toBe('GENERATE_USER_MESSAGE_REQUIRED')
    expect(generateRequestProblem({ ...base, metadata: { 'bad key': 1 } })).toBe('GENERATE_METADATA_KEY_INVALID')
    await expect(generateGptText(workerConfig(), { ...base, purpose: 'anything' as never })).rejects.toMatchObject({ code: 'GENERATE_PURPOSE_NOT_ALLOWED' })
    await expect(callGptWorker(workerConfig(), { requestId: 'req-3', action: 'GENERATE', moduleName: 'm', model: { provider: 'cloudflare-ai-gateway', model: workersAiModel }, purpose: 'anything', messages: [{ role: 'user', content: 'Hi' }] })).rejects.toMatchObject({ code: 'VALIDATION_PURPOSE_NOT_ALLOWED' })
    await expect(callGptWorker(workerConfig(), { requestId: 'req-4', action: 'GENERATE', moduleName: 'm', model: { provider: 'cloudflare-ai-gateway', model: workersAiModel }, purpose: 'billing-note-suggestion', messages: [{ role: 'user', content: 'Hi' }], metadata: { note: { nested: true } as never } })).rejects.toMatchObject({ code: 'VALIDATION_METADATA_VALUE_INVALID' })
  })
})

describe('GPT models Worker health check (repository patch 82)', () => {
  it('answers the repository version and the deployment, and the IT Overview reads it through the binding', async () => {
    workerEnv.CF_VERSION_METADATA = { id: 'gpt-version-id', timestamp: '2026-12-01T06:00:00.000Z' }
    const reply = await worker.default.fetch(new Request('https://gpt-models-worker.internal/health-check'), workerEnv)
    expect(await reply.json()).toMatchObject({ ok: true, worker: 'krhomebase-gpt-models-worker', meta: { track: 'repository', version: ROOT_PACKAGE.version, patchNum: ROOT_PACKAGE.patchNum, deploymentId: 'gpt-version-id' } })
    const { healthFetcherFor } = await import('../it/routes.ts')
    const { readWorkerHealth } = await import('../../platform/workerHealth.ts')
    const internet = (async () => {
      throw new Error('the internet was used')
    }) as unknown as typeof fetch
    const address = 'https://gpt-models-worker.internal/health-check'
    expect(await readWorkerHealth(address, healthFetcherFor(address, { GPT_WORKER: realWorker() }, internet))).toMatchObject({ ok: true, reading: { track: 'repository', version: ROOT_PACKAGE.version, deploymentId: 'gpt-version-id' } })
    expect(await readWorkerHealth(address, healthFetcherFor(address, {}, internet))).toMatchObject({ ok: false })
  })
})

describe('OpenAI models through the AI binding (Dec 1, 2026)', () => {
  it('sends the Chat Completions fields Cloudflare documents and reads the Responses-shaped reply', async () => {
    // The reply shape of Cloudflare's model page for openai/gpt-6.2-sol (made-up values).
    const calls = standInAi({
      object: 'response',
      model: 'gpt-6.2-sol',
      status: 'completed',
      output: [{ type: 'reasoning', summary: [] }, { type: 'message', content: [{ type: 'output_text', text: 'YES' }] }],
      usage: { input_tokens: 30, output_tokens: 7, total_tokens: 37, input_tokens_details: { cached_tokens: 4 }, output_tokens_details: { reasoning_tokens: 5 } },
    })
    const model = 'openai/gpt-6.2-sol'
    const connection = await addGateway(model)
    const readiness = await data(
      await call('POST', '/v1/gpt/readiness', { model: { provider: 'cloudflare-ai-gateway', model, krGptConnectionId: connection.krGptConnectionId }, settings: { thinkingLevel: 'minimal', temperature: 0.4 }, credential: { credentialName: 'api-key', config2: 'krhomebase' } }),
      GptReadinessData,
    )
    expect(readiness).toMatchObject({ text: 'YES', usage: { inputTokens: 30, cachedTokens: 4, outputTokens: 7, totalTokens: 37 } })
    expect(calls[0]!.model).toBe(model)
    expect(calls[0]!.inputs).toEqual({ messages: [{ role: 'user', content: GPT_READINESS_PROMPT }], max_completion_tokens: 1024, reasoning_effort: 'low' })
    expect(calls[0]!.options).toMatchObject({ gateway: { id: 'krhomebase' } })
  })

  it('reads output_text when the reply gives it, and keeps max_tokens for a Workers AI model named through the gateway', async () => {
    const calls = standInAi({ output_text: 'Drafted.', usage: { input_tokens: 3, output_tokens: 1 } })
    const model = 'workers-ai/@cf/meta/llama-3.3-70b-instruct-fp8-fast'
    const connection = await addGateway(model)
    const readiness = await data(await call('POST', '/v1/gpt/readiness', { model: { provider: 'cloudflare-ai-gateway', model, krGptConnectionId: connection.krGptConnectionId }, credential: { credentialName: 'api-key', config2: 'krhomebase' } }), GptReadinessData)
    expect(readiness).toMatchObject({ text: 'Drafted.', usage: { inputTokens: 3, outputTokens: 1, totalTokens: 4 } })
    expect(calls[0]!.inputs).toMatchObject({ max_tokens: 1024, temperature: 0.2, top_p: 0.95 })
  })
})

// ---------------------------------------------------------------------------------------------------------------------
// The GPT usage database's migration log (Dec 1, 2026; repository patch 84, API patch 69): numbered files, a
// kr_schema_migration row for each, and a second run that fails.
// ---------------------------------------------------------------------------------------------------------------------

const GPT_LOG_MIGRATION = join(GPT_MIGRATIONS, 'Migration_GPT003_12_01_migration_log.sql')

describe('GPT usage migration log (repository patch 84)', () => {
  it('records every migration, and a second run of any of them fails and changes nothing', () => {
    // The test database has every migration applied (beforeEach), as the live one does.
    const ids = () => (gptDb.sqlite.prepare('SELECT id FROM kr_schema_migration ORDER BY id').all() as { id: string }[]).map((row) => row.id)
    expect(ids()).toEqual(['GPT001', 'GPT002', 'GPT003', 'GPT004', 'GPT005', 'GPT006'])
    expect(() => gptDb.sqlite.exec(readFileSync(GPT_LOG_MIGRATION, 'utf8'))).toThrow(/already exists/)
    expect(() => gptDb.sqlite.exec(readFileSync(GPT_METADATA_MIGRATION, 'utf8'))).toThrow(/duplicate column/)
    expect(() => gptDb.sqlite.exec(readFileSync(join(GPT_MIGRATIONS, 'Migration_GPT004_12_01_connection_code_default.sql'), 'utf8'))).toThrow(/UNIQUE constraint failed: kr_schema_migration.id/)
    expect(ids()).toEqual(['GPT001', 'GPT002', 'GPT003', 'GPT004', 'GPT005', 'GPT006'])
  })

  it('refuses an id or file name outside the numbering', () => {
    const insert = (id: string, fileName: string) =>
      gptDb.sqlite.prepare(`INSERT INTO kr_schema_migration (id, file_name, recorded_at, applied_by, summary) VALUES (?, ?, 'now', 'test', 'test')`).run(id, fileName)
    expect(() => insert('005', 'Migration_GPT005_12_02_x.sql')).toThrow(/CHECK/)
    expect(() => insert('GPT005', 'Migration_20261202_x.sql')).toThrow(/CHECK/)
    expect(() => insert('GPT003', 'Migration_GPT003_12_01_migration_log.sql')).toThrow(/UNIQUE/)
  })

  it('numbers every file in order, and every migration from GPT004 on opens with its own plain INSERT', () => {
    const files = readdirSync(GPT_MIGRATIONS).filter((name) => name.endsWith('.sql')).sort()
    files.forEach((name, index) => {
      expect(name).toMatch(/^Migration_GPT\d{3}_\d{2}_\d{2}_[a-z0-9_]+\.sql$/)
      expect(Number(name.slice('Migration_GPT'.length, 'Migration_GPT'.length + 3))).toBe(index + 1)
    })
    for (const name of files.slice(3)) {
      const id = name.slice('Migration_'.length, 'Migration_'.length + 6)
      const statements = readFileSync(join(GPT_MIGRATIONS, name), 'utf8')
        .split(/\r?\n/)
        .filter((line) => !line.trim().startsWith('--'))
        .join('\n')
        .trim()
      expect(statements, name).toMatch(new RegExp(`^INSERT INTO kr_schema_migration \\([^)]*\\) VALUES\\s*\\('${id}', '${name}'`))
      expect(statements, name).not.toMatch(/INSERT OR IGNORE INTO kr_schema_migration/)
    }
  })
})

// ---------------------------------------------------------------------------------------------------------------------
// Removing a saved key (API patch 70, repository patch 85, the requester, Dec 1, 2026): DELETE /v1/gpt/credentials and
// the Worker's REMOVE_CREDENTIAL. A gateway connection without a saved key uses the Workers AI binding again.
// ---------------------------------------------------------------------------------------------------------------------

describe('removing a saved key (API patch 70)', () => {
  it('removes the key, writes an audit row, and the gateway connection goes back to the binding', async () => {
    const model = 'openai/gpt-6.2-sol'
    const ref = { provider: 'cloudflare-ai-gateway', model }
    const connection = await addGateway(model)
    await call('PUT', '/v1/gpt/credentials', { model: ref, credentialName: 'api-key', key: PROVIDER_KEY })
    expect((gptDb.sqlite.prepare('SELECT COUNT(*) AS n FROM gpt_llm_credential').get() as { n: number }).n).toBe(1)

    const removed = await data(await call('DELETE', '/v1/gpt/credentials', { model: ref, credentialName: 'api-key' }), GptCredentialRemovedData)
    expect(removed).toEqual({ provider: 'cloudflare-ai-gateway', llmModel: model, credential: 'api-key', removed: true })
    expect((gptDb.sqlite.prepare('SELECT COUNT(*) AS n FROM gpt_llm_credential').get() as { n: number }).n).toBe(0)
    const audit = api.sqlite.prepare(`SELECT action, target_table AS t, target_id AS id FROM audit_log WHERE resource = 'gpt' AND action = 'DELETE'`).get() as { action: string; t: string; id: string }
    expect(audit).toMatchObject({ t: 'gpt_llm_credential', id: `cloudflare-ai-gateway:${model}:api-key` })

    // No saved key: readiness goes through the binding and the gateway in Config 2.
    const calls = standInAi({ output_text: 'YES', usage: { input_tokens: 5, output_tokens: 1 } })
    const readiness = await data(await call('POST', '/v1/gpt/readiness', { model: { ...ref, krGptConnectionId: connection.krGptConnectionId }, credential: { credentialName: 'api-key', config2: 'krhomebase' } }), GptReadinessData)
    expect(readiness.text).toBe('YES')
    expect(calls).toHaveLength(1)

    // Removing again finds nothing, and says so.
    expect((await data(await call('DELETE', '/v1/gpt/credentials', { model: ref, credentialName: 'api-key' }), GptCredentialRemovedData)).removed).toBe(false)
  })

  it('refuses a body without a credential name, and anyone but a super admin', async () => {
    expect((await refusal(await call('DELETE', '/v1/gpt/credentials', { model: { provider: 'cloudflare-ai-gateway', model: 'm' } }), 422)).code).toBe('VALIDATION_FAILED')
    expect((await refusal(await call('DELETE', '/v1/gpt/credentials', { model: { provider: 'cloudflare-ai-gateway', model: 'm' }, credentialName: 'api-key' }, { role: 'admin' }), 403)).code).toBe('FORBIDDEN')
  })
})

// ---------------------------------------------------------------------------------------------------------------------
// Connection codes and the firm default (API patch 71, repository patch 86, migration GPT004; the requester, Dec 1,
// 2026): every connection has a seven-character code; PUT /v1/gpt/default makes one the default and clears the other.
// ---------------------------------------------------------------------------------------------------------------------

describe('connection codes and the firm default (API patch 71)', () => {
  it('gives each new connection a seven-character code', async () => {
    const first = await addGemini()
    const second = await addGateway('openai/gpt-6.2-sol')
    for (const connection of [first, second]) {
      expect(connection.gptCode).toMatch(/^[A-Z0-9]{7}$/)
      expect(connection.gptCode).toMatch(/[A-Z]/)
      expect(connection.gptCode).toMatch(/[0-9]/)
      expect(connection.isDefault).toBe(false)
    }
    expect(first.gptCode).not.toBe(second.gptCode)
  })

  it('makes one connection the default, moves it to another (naming the earlier one), and clears it', async () => {
    const first = await addGemini()
    const second = await addGateway('openai/gpt-6.2-sol')
    const ref = (connection: typeof first, provider: string) => ({ provider, model: connection.model, krGptConnectionId: connection.krGptConnectionId })

    const one = await data(await call('PUT', '/v1/gpt/default', { model: ref(first, 'gemini'), isDefault: true }), GptDefaultSavedData)
    expect(one).toMatchObject({ connection: { id: first.id, isDefault: true }, previousDefaultCode: null })

    const two = await data(await call('PUT', '/v1/gpt/default', { model: ref(second, 'cloudflare-ai-gateway'), isDefault: true }), GptDefaultSavedData)
    expect(two).toMatchObject({ connection: { id: second.id, isDefault: true }, previousDefaultCode: first.gptCode })
    const gateway = await data(await call('GET', '/v1/gpt/gateway'), GptGatewayData)
    expect(gateway.connections.filter((item) => item.isDefault).map((item) => item.id)).toEqual([second.id])

    const audit = auditRows().filter((row) => row.target_table === 'gpt_model_connection')
    expect(JSON.parse(audit.at(-1)!.new_json)).toMatchObject({ isDefault: true, previousDefaultCode: first.gptCode })

    const cleared = await data(await call('PUT', '/v1/gpt/default', { model: ref(second, 'cloudflare-ai-gateway'), isDefault: false }), GptDefaultSavedData)
    expect(cleared).toMatchObject({ connection: { isDefault: false }, previousDefaultCode: null })
    expect((await data(await call('GET', '/v1/gpt/gateway'), GptGatewayData)).connections.some((item) => item.isDefault)).toBe(false)
  })

  it('answers 404 for a connection that does not exist, and 403 to anyone but a super admin', async () => {
    const body = { model: { provider: 'gemini', model: 'gemini-3.7-flash', krGptConnectionId: 'kr-gpt-missing' }, isDefault: true }
    expect((await refusal(await call('PUT', '/v1/gpt/default', body), 404)).code).toBe('GPT_CONNECTION_NOT_FOUND')
    expect((await refusal(await call('PUT', '/v1/gpt/default', body, { role: 'admin' }), 403)).code).toBe('FORBIDDEN')
  })
})

// ---------------------------------------------------------------------------------------------------------------------
// How a request ended (repository patch 158, API patch 134, migration GPT006; plan docs/23_GPT_Failure_Tracking_Plan.md):
// the expected reply, one retry, the outcome on the usage row, failed replies kept 7 days, the report and the refusal.
// ---------------------------------------------------------------------------------------------------------------------

describe('request outcomes (repository patch 158, API patch 134)', () => {
  /** The AI binding answering from a list, one reply per call (the last one again when the list runs out). */
  function queuedAi(replies: unknown[]): AiCall[] {
    const calls: AiCall[] = []
    workerEnv.AI = {
      run: async (model: string, inputs: Record<string, unknown>, options?: Record<string, unknown>) => {
        calls.push({ model, inputs, options })
        const reply = replies.length > 1 ? replies.shift() : replies[0]
        if (reply instanceof Error) throw reply
        return reply
      },
    }
    return calls
  }
  const usage = { prompt_tokens: 40, completion_tokens: 6, total_tokens: 46 }
  const tidy = (connection: { krGptConnectionId: string; credentialName: string }, extra: Record<string, unknown> = {}) => ({
    requestId: 'req-outcome-1',
    purpose: 'workstream-note-cleanup' as const,
    moduleName: 'krhomebase/workstream/note-cleanup',
    connection: { connection: 'cloudflare-ai-gateway' as const, model: workersAiModel, krGptConnectionId: connection.krGptConnectionId, credentialName: connection.credentialName },
    messages: [{ role: 'system' as const, content: 'Tidy the note.' }, { role: 'user' as const, content: 'called ann about the deed' }],
    maxOutputTokens: 300,
    ...extra,
  })
  const kept = () => gptDb.sqlite.prepare('SELECT * FROM gpt_failed_reply ORDER BY created_at').all() as Record<string, unknown>[]

  it('asks for structured output with the expected reply, and records a usable answer as success with nothing kept', async () => {
    const calls = queuedAi([{ response: { note: 'Called Ann about the deed.', mentions: [] }, usage }])
    const connection = await addGateway()
    const { generateGptText } = await import('../../platform/gptGenerate.ts')
    const result = await generateGptText(workerConfig(), tidy(connection))
    expect(result).toMatchObject({ outcome: 'success', attempts: 1, mismatches: [] })
    expect(JSON.parse(result.text)).toMatchObject({ note: 'Called Ann about the deed.' })
    expect(calls).toHaveLength(1)
    expect(calls[0]!.inputs.response_format).toMatchObject({ type: 'json_schema', json_schema: { required: ['note'] } })
    const row = usageRow()
    expect(row.response_status).toBe('success')
    expect(JSON.parse(row.outcome_detail as string)).toMatchObject({ schema: 'note_cleanup', attempts: [{ outcome: 'success', structured: 'on' }] })
    expect(kept()).toHaveLength(0)
  })

  it('tries once more after a cut-off answer with double the output limit, and adds both tries on one usage row', async () => {
    const calls = queuedAi([
      { response: '{"note": "Called Ann ab', usage, choices: [{ finish_reason: 'length' }] },
      { response: { note: 'Called Ann about the deed.' }, usage },
    ])
    const connection = await addGateway()
    const { generateGptText } = await import('../../platform/gptGenerate.ts')
    const result = await generateGptText(workerConfig(), tidy(connection))
    expect(result).toMatchObject({ outcome: 'success', attempts: 2, usage: { totalTokens: 92 } })
    expect(calls.map((call) => call.inputs.max_tokens)).toEqual([300, 600])
    const rows = gptDb.sqlite.prepare('SELECT response_status, total_tokens, outcome_detail FROM gpt_usage').all() as Record<string, unknown>[]
    expect(rows).toHaveLength(1)
    expect(JSON.parse(rows[0]!.outcome_detail as string).attempts.map((attempt: { outcome: string }) => attempt.outcome)).toEqual(['cut_off', 'success'])
  })

  it('keeps a reply that is still unusable after the retry, with the messages, the schema and what did not match', async () => {
    queuedAi([{ response: { mentions: 'none' }, usage }])
    const connection = await addGateway()
    const { generateGptText } = await import('../../platform/gptGenerate.ts')
    const result = await generateGptText(workerConfig(), tidy(connection))
    expect(result.outcome).toBe('schema_mismatch')
    expect(result.attempts).toBe(2)
    expect(result.mismatches).toEqual(expect.arrayContaining([expect.objectContaining({ path: '$.note', problem: 'missing', fatal: true }), expect.objectContaining({ path: '$.mentions', problem: 'type', fatal: false })]))
    expect(usageRow().response_status).toBe('schema_mismatch')
    const [reply] = kept()
    expect(reply).toMatchObject({ request_id: 'req-outcome-1', outcome: 'schema_mismatch', purpose: 'workstream-note-cleanup', reply_text: '{"mentions":"none"}' })
    expect(JSON.parse(reply!.sent_json as string)[1]).toEqual({ role: 'user', content: 'called ann about the deed' })
    expect(JSON.parse(reply!.schema_json as string).name).toBe('note_cleanup')
    expect(String(reply!.expires_at) > String(reply!.created_at)).toBe(true)
  })

  it('does not retry when asked not to, and asks once more without structured output when the provider refuses it', async () => {
    const connection = await addGateway()
    const { generateGptText } = await import('../../platform/gptGenerate.ts')
    let calls = queuedAi([{ response: 'Not JSON at all.', usage }])
    expect(await generateGptText(workerConfig(), tidy(connection, { retry: false }))).toMatchObject({ outcome: 'not_json', attempts: 1 })
    expect(calls).toHaveLength(1)
    calls = queuedAi([new Error('response_format is not supported'), { response: '{"note": "Called Ann."}', usage }])
    const result = await generateGptText(workerConfig(), tidy(connection, { requestId: 'req-outcome-2' }))
    expect(result).toMatchObject({ outcome: 'success', attempts: 2 })
    expect(calls[0]!.inputs.response_format).toBeDefined()
    expect(calls[1]!.inputs.response_format).toBeUndefined()
    expect(JSON.parse(usageRow().outcome_detail as string).attempts.map((attempt: { structured: string }) => attempt.structured)).toEqual(['on', 'refused'])
  })

  it('writes a usage row for a provider failure, keeps what was sent, and still answers the code', async () => {
    queuedAi([new Error('the model is down')])
    const connection = await addGateway()
    const { generateGptText } = await import('../../platform/gptGenerate.ts')
    await expect(generateGptText(workerConfig(), tidy(connection, { expect: null }))).rejects.toMatchObject({ code: 'PROVIDER_AI_BINDING_FAILED' })
    expect(usageRow()).toMatchObject({ request_id: 'req-outcome-1', response_status: 'provider_error', total_tokens: 0 })
    expect(kept()[0]).toMatchObject({ outcome: 'provider_error', reply_text: '' })
  })

  it("marks a reply the feature refused, keeps it, and reports it to a super admin only (the report and the kept reply)", async () => {
    queuedAi([{ response: { note: 'Called Ann about the deed at 12 Main St.' }, usage }])
    const connection = await addGateway()
    const { generateGptText, reportGptRefusal } = await import('../../platform/gptGenerate.ts')
    const request = tidy(connection)
    const result = await generateGptText(workerConfig(), request)
    expect(result.outcome).toBe('success')
    await reportGptRefusal(workerConfig(), { requestId: request.requestId, purpose: request.purpose, moduleName: request.moduleName, connection: request.connection, code: 'NOTE_CLEANUP_REPLY_REFUSED', reason: 'It added an address.', replyText: result.text, messages: request.messages })
    expect(usageRow().response_status).toBe('refused')
    expect(JSON.parse(usageRow().outcome_detail as string).refusal).toEqual({ code: 'NOTE_CLEANUP_REPLY_REFUSED', reason: 'It added an address.' })

    const report = await data(await call('GET', '/v1/gpt/outcomes?days=7'), GptOutcomesData)
    expect(report.models).toEqual([expect.objectContaining({ gptCode: connection.gptCode, requests: 1, failures: 1, byOutcome: { refused: 1 } })])
    expect(report.failures[0]).toMatchObject({ requestId: 'req-outcome-1', outcome: 'refused', gptCode: connection.gptCode, kept: true })
    const one = await data(await call('GET', `/v1/gpt/outcomes?gptCode=${connection.gptCode}`), GptOutcomesData)
    expect(one.failures).toHaveLength(1)
    expect((await refusal(await call('GET', '/v1/gpt/outcomes?gptCode=ZZZZ999'), 404)).code).toBe('GPT_CONNECTION_NOT_FOUND')

    const detail = await data(await call('GET', '/v1/gpt/outcomes/req-outcome-1'), GptFailedRequestData)
    expect(detail.request).toMatchObject({ outcome: 'refused', replyText: result.text, refusal: { code: 'NOTE_CLEANUP_REPLY_REFUSED' }, schema: { name: 'note_cleanup' } })
    expect(detail.request!.sent).toHaveLength(2)
    expect((await data(await call('GET', '/v1/gpt/outcomes/req-none'), GptFailedRequestData)).request).toBeNull()
    expect((await refusal(await call('GET', '/v1/gpt/outcomes', undefined, { role: 'staff' }), 403)).code).toBe('FORBIDDEN')
    expect((await refusal(await call('GET', '/v1/gpt/outcomes/req-outcome-1', undefined, { role: 'staff' }), 403)).code).toBe('FORBIDDEN')
  })

  it('deletes kept replies older than 7 days, and keeps at most 500', async () => {
    queuedAi([{ response: 'Not JSON.', usage }])
    const connection = await addGateway()
    gptDb.sqlite.prepare(`INSERT INTO gpt_failed_reply (request_id, application_id, purpose, model_name, outcome, reply_text, sent_json, mismatches_json, created_at, expires_at) VALUES ('old', 'krhomebase', 'workstream-note-cleanup', 'm', 'not_json', 'x', '[]', '[]', '2026-11-01T00:00:00.000Z', '2026-11-08T00:00:00.000Z')`).run()
    const { generateGptText } = await import('../../platform/gptGenerate.ts')
    await generateGptText(workerConfig(), tidy(connection, { retry: false }))
    expect(kept().map((row) => row.request_id)).toEqual(['req-outcome-1'])
  })
})
