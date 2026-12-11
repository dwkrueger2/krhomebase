// file: workers/gpt-workers/gpt-models-worker.ts
/**
 * @fileoverview Secure KR Homebase GPT provider and usage Worker.
 * @module gpt-workers/gpt-models-worker
 *
 * The Worker is deliberately the only component that stores provider
 * credentials for runtime use and accesses the GPT usage database. After a
 * command is authenticated, this Worker calls the selected provider, persists
 * normalized usage, and returns the result.
 *
 * Changed from the old Worker (Nov 12, 2026, the requester's decision "service binding, simplify"):
 *
 *  - **Transport.** The Worker has no public address (`workers_dev` and `preview_urls` are off in
 *    `gpt-models-worker.jsonc`). Its only caller is `krhomebase-api`, through the service binding `GPT_WORKER`
 *    (`apps/api/src/platform/gptWorkerClient.ts`). The API sends the shared secret as `Authorization: Bearer <secret>`,
 *    the same style the API uses for the Session Worker, and this Worker compares it with `GPT_WORKER_SHARED_SECRET`
 *    in constant time. Commands and replies are plain JSON.
 *  - **Removed:** the RS256 request JWT, the RSA-OAEP + AES-GCM sealed command, the signed and encrypted reply, and
 *    the secrets `GPT_WORKER_PRIVATE_KEY` and `GPT_SERVER_PUBLIC_KEY` with the key ids `GPT_SERVER_KEY_ID` and
 *    `GPT_WORKER_KEY_ID`.
 *  - **Provider keys at rest** (`gpt_llm_credential."key"`) stay encrypted. They are now sealed by this Worker with
 *    AES-256-GCM under the Worker secret `GPT_CREDENTIAL_ENCRYPTION_KEY` (32 random bytes, base64). The row's
 *    provider, model and credential name are bound to the ciphertext as additional data, so a sealed key cannot be
 *    moved to another row. The API sends the key value in the command once; it is never returned or logged.
 *  - **Old rows** were sealed for the old Worker's RSA public key. They can still be read when the optional secret
 *    `GPT_LEGACY_WORKER_PRIVATE_KEY` holds that old private key; otherwise reading one answers
 *    `CREDENTIAL_LEGACY_KEY_UNAVAILABLE`, and the key must be saved again. Saving again always writes the new form.
 *  - **Saving a connection by its row id** that no longer exists answers `MODEL_CONNECTION_NOT_FOUND` instead of
 *    adding a new row.
 *
 * Everything else is unchanged: Gemini, OpenAI and Cloudflare AI Gateway calls, usage rows, approved application
 * settings, model connections and readiness.
 *
 * Dec 1, 2026 (the requester: the AI Gateway step; repository patch 82):
 *
 *  - **One gateway connection, three routes.** A Cloudflare AI Gateway connection keeps its connection type (the usage
 *    database allows only the five it has) and is routed by its model and key (`callCloudflareGateway`):
 *      1. a stored `api-key`: the OpenAI-compatible gateway address, `GPT_CLOUDFLARE_GATEWAY_URL`, or built from the
 *         connection's Config 1 (Cloudflare account id) and Config 2 (gateway id); `cf-aig-authorization` from a stored
 *         `gateway-auth-token` as before;
 *      2. no key and a Workers AI model (`@cf/...`): the `AI` binding, through the gateway named in Config 2 when one
 *         is set (no key at all; the request stays inside Cloudflare);
 *      3. no key and a gateway model (`openai/...`, `workers-ai/@cf/...`): the `AI` binding through the gateway in
 *         Config 2, which uses the keys stored in the gateway (BYOK) or Cloudflare's Unified Billing.
 *    Every gateway call carries `cf-aig-metadata` (purpose, module, request id; at most 10 flat entries), so the
 *    gateway's logs tell KR Homebase's requests apart.
 *  - **`GENERATE`.** The command an application feature uses to ask a model for text. Only the purposes in
 *    `GPT_GENERATE_PURPOSES` are allowed (`billing-note-suggestion`, `contact-text-reading`, and since repository patch 144
 *    `workstream-note-cleanup`). It takes chat messages, uses the
 *    approved settings saved for that model (else the defaults), and writes a usage row whose `request_kind` is the
 *    purpose.
 *  - **Usage metadata for review.** Each usage row also stores `latency_ms` and `request_metadata` (JSON: the purpose,
 *    the route, the gateway id and the caller's flat metadata such as the context options and the client and matter
 *    ids; never prompt or note text). Until the migration that adds the two columns is applied
 *    (migration GPT002, `docs/Schema_GPT_Usage_1.1/migrations/Migration_GPT002_12_01_usage_metadata.sql`) the row is written without them.
 *  - **`GET /health-check`** answers the repository version (read from the root `package.json` when the Worker is
 *    bundled, never typed) and the deployment (`CF_VERSION_METADATA`), for the IT Overview, which reads it through
 *    the API's `GPT_WORKER` binding.
 *  - **Connection codes and the firm default** (repository patch 86, the requester, Dec 1, 2026; migration GPT004):
 *    every connection carries `gptCode`, seven capital letters and digits like a WSID (made with `generateGptCode`
 *    when the connection is added), and `isDefault`. `SET_DEFAULT_CONNECTION` makes the named connection the firm's
 *    default (the earlier default is cleared in the same batch; at most one per application) or, with `isDefault`
 *    false, clears it, and answers the connection and the earlier default's code. Migration GPT004 must be applied
 *    before this Worker is deployed: every connection read names the two columns.
 *  - **`REMOVE_CREDENTIAL`** (repository patch 85, the requester, Dec 1, 2026): removes one saved key of a model
 *    (provider, model and credential name), so a Cloudflare AI Gateway connection goes back to the Workers AI binding.
 *    It answers whether a row was removed; nothing else changes.
 *  - **OpenAI models through the binding** (repository patch 83, checked against Cloudflare's model page for
 *    `openai/gpt-6.2-sol`): a third-party model is sent `max_completion_tokens` and `reasoning_effort` (no Temperature
 *    or Top P), and its Responses-shaped reply (`output_text`, `input_tokens`) is read (`callAiBinding`,
 *    `responsesText`, `openAiUsage`).
 *  - **Failure detail** (repository patch 88, the requester, Dec 2, 2026: the super admin needs the detail to tell a
 *    setup problem from a code problem): when a provider or the `AI` binding refuses a request, the reply carries its own
 *    words in `detail` beside the fixed code (`ProviderFailure`, `safeDetail`: one line, 300 characters, keys and tokens
 *    removed). The API shows it only to a super admin (readiness and the billing note test). Other errors carry none.
 *
 * Dec 10, 2026 (the requester: "modify the GPT worker to receive a request and have it identify ... whether or not there
 * is a schema that is expected"; repository patch 158, migration GPT006, plan `docs/23_GPT_Failure_Tracking_Plan.md`):
 *
 *  - **The expected reply.** A GENERATE request may carry `expect` (`{ name, schema }`: the JSON Schema of the reply
 *    the feature reads; the schemas live in `packages/contracts/src/gptOutcomes.ts`). The provider is asked for
 *    structured output with it (Gemini `responseJsonSchema`, OpenAI `response_format`, the binding's `response_format`);
 *    a provider that refuses that request (HTTP 400 or 422, or the binding failing) is asked once more without it.
 *  - **The outcome.** Each reply is judged (`judgeReply`, `checkAgainstSchema`): `success`, `cut_off` (the provider's
 *    finish reason says the output limit was reached), `empty`, `not_json` or `schema_mismatch`; a provider failure is
 *    `provider_error`, or `timeout` at the caller's `deadlineMs`. Only a missing required field or a wrong type on the
 *    way to one is fatal; the API's readers correct the rest, so they are recorded but not failures.
 *  - **One retry.** An unusable reply is tried once more when `retry` is not false and half the deadline is left; after
 *    a cut-off the output limit is doubled (at most 16,384). Both tries go on one usage row (tokens and cost added).
 *  - **The usage row** keeps the outcome in `response_status` (`success` keeps its old word) and the facts in
 *    `outcome_detail` (each try's outcome, finish reason, tokens against the limit, thinking tokens, characters,
 *    structured output on, off or refused, and what did not match). A provider failure now writes a row too.
 *  - **Failed replies kept 7 days** (`gpt_failed_reply`): the reply, the messages sent and the schema, at most 500 rows;
 *    older rows are deleted each time one is written. Successful replies are never kept.
 *  - **`REPORT_OUTCOME`**: the API refused a reply this Worker could read (its own checks); the row becomes `refused`
 *    and the reply the API sends back is kept. **`REPORT_OUTCOMES`**: the last 1 to 7 days per model, with the newest
 *    100 failures. **`READ_FAILED_REPLY`**: one kept failure. The API shows them to a super admin only.
 */

import rootPackage from '../../package.json'

const STORED_KEY_ALGORITHM = 'A256GCM' as const
const LEGACY_KEY_ALGORITHM = 'RSA-OAEP-256+A256GCM' as const
const DEFAULT_APPLICATION_ID = 'krhomebase'
const DEFAULT_MAX_OUTPUT_TOKENS = 1024
const DEFAULT_READINESS_PROMPT = 'This is a test request to see if the model is listening. Respond with only a "YES" if you have received this'
const COMMAND_ACTIONS = ['READINESS', 'GENERATE', 'SAVE_SETTINGS', 'SAVE_CREDENTIAL', 'REMOVE_CREDENTIAL', 'SET_DEFAULT_CONNECTION', 'REPORT_USAGE', 'SAVE_MODEL_CONNECTION', 'DELETE_MODEL_CONNECTION', 'REPORT_OUTCOME', 'REPORT_OUTCOMES', 'READ_FAILED_REPLY'] as const
/** Commands that name no model (they read or mark rows of the usage database only). */
const MODELLESS_ACTIONS = ['REPORT_USAGE', 'REPORT_OUTCOME', 'REPORT_OUTCOMES', 'READ_FAILED_REPLY'] as const
/**
 * How a request ended (repository patch 158; the requester, Dec 10, 2026). Kept in `gpt_usage.response_status`;
 * `success` keeps its old word. Keep equal to `GPT_OUTCOMES` in `packages/contracts/src/gptOutcomes.ts`.
 */
const GPT_OUTCOMES = ['success', 'cut_off', 'empty', 'not_json', 'schema_mismatch', 'refused', 'provider_error', 'timeout'] as const
type GptOutcome = (typeof GPT_OUTCOMES)[number]
/** Outcomes worth one more try: the model answered, but not in a usable form. */
const RETRY_OUTCOMES: readonly GptOutcome[] = ['cut_off', 'empty', 'not_json', 'schema_mismatch']
/** Failed replies are kept this long, and no more than this many (the requester: "long enough that the developers can get warned"). */
const FAILED_REPLY_KEEP_DAYS = 7
const FAILED_REPLY_MAX_ROWS = 500
/** Characters kept of a failed reply, and of the messages sent with it. */
const FAILED_REPLY_MAX_CHARS = 20_000
const FAILED_SENT_MAX_CHARS = 60_000
/** The largest expected schema a request may carry (its JSON, in characters). */
const EXPECT_SCHEMA_MAX_CHARS = 8_000
/** The output limit a retry after a cut-off reply may grow to. */
const RETRY_MAX_OUTPUT_TOKENS = 16_384
/** Without a deadline from the caller, the API client's own default wait. */
const DEFAULT_DEADLINE_MS = 30_000
/** The seven-character connection code (repository patch 86): the WSID form, capital letters and digits. */
const GPT_CODE_LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
const GPT_CODE_DIGITS = '0123456789'
const GPT_CODE_LENGTH = 7
/** What `GENERATE` may be used for. Keep equal to `GPT_GENERATE_PURPOSES` in `packages/contracts/src/gpt.ts`. */
const GPT_GENERATE_PURPOSES = ['billing-note-suggestion', 'contact-text-reading', 'workstream-note-cleanup'] as const
/** Limits on a `GENERATE` request (the API checks them first). */
const GENERATE_LIMITS = { messages: 20, messageChars: 60_000, totalChars: 200_000, metadataEntries: 10, metadataValueChars: 200 } as const
const WORKER_NAME = 'krhomebase-gpt-models-worker'
/** The Cloudflare AI Gateway's OpenAI-compatible address, built from the account id and gateway id. */
const GATEWAY_COMPAT_URL = 'https://gateway.ai.cloudflare.com/v1/{account}/{gateway}/compat/chat/completions'

/** Provider adapters supported by this prototype Worker. */
type GptProvider = 'cloudflare-ai-gateway' | 'gemini' | 'openai'
type GptConnectionType = GptProvider | 'anthropic-claude' | 'other'

/** Provider-neutral generation settings sent by the Homebase API. */
type GptGenerationSettings = {
  maxOutputTokens?: number
  temperature?: number
  topP?: number
  topK?: number
  systemInstruction?: string
  endpointUrl?: string
  thinkingLevel?: 'minimal' | 'low' | 'medium' | 'high'
}

/** Model selection sent by the Homebase API. */
type GptModelDefinition = {
  provider: GptProvider
  model: string
  displayName?: string
  krGptConnectionId?: string
}

/** Normalized model cost rates in dollars per one million tokens. */
type GptRateSettings = {
  inputRatePerMillion?: number
  cachedRatePerMillion?: number
  outputRatePerMillion?: number
}

/** JSON command understood by this Worker, sent by the Homebase API over the service binding. */
type GptWorkerCommand = {
  requestId: string
  action: (typeof COMMAND_ACTIONS)[number]
  applicationId?: string
  approvedApiKey?: string
  moduleName: string
  model?: GptModelDefinition
  modelConnection?: {
    id?: string
    krGptConnectionId?: string
    connection: GptConnectionType
    provider: string
    model: string
    credentialName?: string
    config1?: string | null
    config2?: string | null
    config3?: string | null
  }
  settings?: GptGenerationSettings & GptRateSettings
  credential?: {
    provider: GptProvider
    llmModel: string
    credential: string
    /** The provider key in plain text, only on SAVE_CREDENTIAL. Sealed before it is stored; never returned. */
    key?: string
    config1?: string
    config2?: string
    config3?: string
  }
  prompt?: string
  /** GENERATE only: what the text is for (`GPT_GENERATE_PURPOSES`). */
  purpose?: string
  /** GENERATE only: the chat messages, in order. */
  messages?: GptChatMessage[]
  /** GENERATE only: flat values kept on the usage row and sent to the gateway's logs (never prompt or note text). */
  metadata?: Record<string, string | number | boolean>
  requestedBy?: {
    userId?: string
    email?: string
  }
  limit?: number
  /** SET_DEFAULT_CONNECTION only: true makes the connection the firm default; false clears it (repository patch 86). */
  isDefault?: boolean
  /**
   * GENERATE (repository patch 158): the JSON the feature expects back. The Worker asks the provider for structured
   * output with it, checks the reply against it, and records how the request ended. REPORT_OUTCOME: the same schema,
   * kept with the refused reply.
   */
  expect?: GptExpectedReply
  /** GENERATE: milliseconds the caller will wait; a retry is tried only when time is left, and a provider call is cut off at it. */
  deadlineMs?: number
  /** GENERATE: false turns the one retry off (the tests of the super admin's test pages ask for the first answer only). */
  retry?: boolean
  /** REPORT_OUTCOME: the API's own refusal of a reply this Worker could read. */
  refusal?: { code: string; reason?: string | null }
  /** REPORT_OUTCOME: the reply refused, kept with the messages for 7 days. */
  replyText?: string
  /** REPORT_OUTCOMES: how many days back (1 to 7). */
  days?: number
  /** REPORT_OUTCOMES: one connection only. */
  connectionId?: string
  /** READ_FAILED_REPLY: the request whose kept reply is read. */
  targetRequestId?: string
}

/** The reply a feature expects: a short name and a JSON Schema (the subset `checkAgainstSchema` reads). */
type GptExpectedReply = {
  name: string
  schema: JsonObject
}

/** One way a reply differs from its schema. `fatal` ones make the reply unusable; the others are recorded only. */
type SchemaMismatch = {
  /** Where, for example `$.mentions[2].kind`. */
  path: string
  problem: 'missing' | 'type' | 'enum' | 'too_many' | 'too_long'
  expected: string
  found: string
  fatal: boolean
}

/** One attempt of a GENERATE request, as recorded in `outcome_detail`. */
type GenerateAttempt = {
  outcome: GptOutcome
  finishReason: string | null
  outputTokens: number
  thoughtsTokens: number
  maxOutputTokens: number
  replyChars: number
  structured: 'on' | 'off' | 'refused'
  latencyMs: number
  code?: string
}

/** One chat message of a GENERATE request. */
type GptChatMessage = {
  role: 'system' | 'user' | 'assistant'
  content: string
}

/** How a request reached its model (kept in the usage metadata). */
type GptRoute = 'direct' | 'gateway-endpoint' | 'ai-binding' | 'ai-binding-gateway'

/** A provider key sealed by this Worker (the current form of `gpt_llm_credential."key"`). */
type StoredKeyEnvelope = {
  alg: typeof STORED_KEY_ALGORITHM
  v: 1
  ivB64: string
  ciphertextB64: string
}

/** A provider key sealed for the old Worker's RSA public key (rows written before Nov 12, 2026). */
type LegacyKeyEnvelope = {
  alg: typeof LEGACY_KEY_ALGORITHM
  wrappedKeyB64: string
  ivB64: string
  ciphertextB64: string
}

/** Normalized token counters from a provider response. */
type GptUsageCounters = {
  inputTokens: number
  cachedTokens: number
  outputTokens: number
  totalTokens: number
}

/** Provider response normalized for the API and usage writer. */
type GptProviderResult = {
  text: string
  usage: GptUsageCounters
  provider: GptProvider
  model: string
  latencyMs: number
  /** How the request went (Dec 1, 2026). */
  route: GptRoute
  /** The AI Gateway id used, when one was. */
  gatewayId: string | null
  /** Why the provider stopped writing, in its own words (`STOP`, `MAX_TOKENS`, `length`, `max_output_tokens`), when it said. */
  finishReason?: string | null
  /** Tokens a thinking model spent thinking, when the provider reports them apart (Gemini's `thoughtsTokenCount`). */
  thoughtsTokens?: number
}

/** How one provider call is made (repository patch 158): structured output, and when to give up. */
type ProviderCall = {
  /** The expected reply, sent to the provider as its structured-output schema; null sends none. */
  structured: GptExpectedReply | null
  /** Aborts a fetch at the caller's deadline. */
  signal?: AbortSignal
}

/** D1-backed usage row values calculated by the Worker. */
type GptUsageRecord = GptUsageCounters & {
  id: string
  requestId: string
  applicationId: string
  modelProvider: GptProvider
  modelName: string
  krGptConnectionId: string | null
  inputRatePerMillion: number
  cachedRatePerMillion: number
  outputRatePerMillion: number
  inputCost: number
  cachedCost: number
  outputCost: number
  totalCost: number
  requestedAt: string
  moduleName: string
  requestedByUserId: string | null
  requestedByEmail: string | null
  requestKind: string
  responseStatus: string
  latencyMs: number
  /** JSON kept in `request_metadata` (Dec 1, 2026). */
  requestMetadata: string
  /** JSON kept in `outcome_detail` (repository patch 158), or null for a readiness check. */
  outcomeDetail: string | null
}

/** The Workers AI binding (`"ai"` in gpt-models-worker.jsonc). Only the call this Worker makes is typed. */
type WorkersAiBinding = {
  run(model: string, inputs: JsonObject, options?: JsonObject): Promise<unknown>
}

/** Cloudflare's version_metadata binding: the deployment that is answering. */
type CloudflareVersionMetadata = {
  id: string
  tag?: string
  timestamp?: string
}

/** Bindings and secrets configured by gpt-models-worker.jsonc. */
type GptWorkerEnv = {
  GPT_USAGE_DB: D1Database
  /** Shared secret the API sends as a bearer token. Required. */
  GPT_WORKER_SHARED_SECRET?: string
  /** Base64 of 32 random bytes: the AES-256-GCM key that seals provider keys at rest. Required to save or use a key. */
  GPT_CREDENTIAL_ENCRYPTION_KEY?: string
  /** Optional: the old Worker's RSA private key (PKCS#8 PEM), only to read rows sealed by the old scheme. */
  GPT_LEGACY_WORKER_PRIVATE_KEY?: string
  GPT_APPLICATION_ID?: string
  GPT_OPENAI_ENDPOINT?: string
  GPT_GEMINI_ENDPOINT?: string
  GPT_GEMINI_PROJECT_ID?: string
  GPT_CLOUDFLARE_GATEWAY_URL?: string
  GPT_CLOUDFLARE_GATEWAY_AUTH_TOKEN?: string
  /** Workers AI (Dec 1, 2026): Cloudflare's models, and gateway models without a key of ours. */
  AI?: WorkersAiBinding
  /** The deployment that is answering, for `/health-check`. */
  CF_VERSION_METADATA?: CloudflareVersionMetadata
}

/** Generic JSON object used at provider boundaries. */
type JsonObject = Record<string, unknown>

/** Worker JSON response body. */
type JsonResponseBody = {
  ok: boolean
  error?: string
  [key: string]: unknown
}

/** Returns an HTTP JSON response with no-store caching. */
function json(body: JsonResponseBody, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Cache-Control': 'no-store',
      'Content-Type': 'application/json; charset=utf-8',
    },
  })
}

/** Converts standard or URL-safe base64 to bytes. */
function base64ToBytes(value: string): Uint8Array<ArrayBuffer> {
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/')
  const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=')
  const binary = atob(padded)
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index)
  return bytes
}

/** Converts bytes to standard base64. */
function bytesToBase64(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary)
}

/** Converts a PEM key into DER bytes for WebCrypto. */
function pemToDer(pem: string, kind: 'private' | 'public'): ArrayBuffer {
  const begin = kind === 'private' ? '-----BEGIN PRIVATE KEY-----' : '-----BEGIN PUBLIC KEY-----'
  const end = kind === 'private' ? '-----END PRIVATE KEY-----' : '-----END PUBLIC KEY-----'
  const value = pem.replace(begin, '').replace(end, '').replace(/\\n/g, '').replace(/\s+/g, '')
  if (!value) throw new Error(`CONFIG_INVALID_${kind.toUpperCase()}_KEY`)
  return base64ToBytes(value).buffer
}

/** Reads the bearer token from the Authorization header (the Session Worker's form). */
function getBearerToken(request: Request): string | null {
  const header = request.headers.get('authorization')
  if (!header?.toLowerCase().startsWith('bearer ')) return null
  return header.slice('bearer '.length).trim()
}

/** Compares two strings in time that does not depend on where they first differ (nor stops early on length). */
function constantTimeEqual(a: string, b: string): boolean {
  const left = new TextEncoder().encode(a)
  const right = new TextEncoder().encode(b)
  let diff = left.length ^ right.length
  const length = Math.max(left.length, right.length)
  for (let index = 0; index < length; index += 1) diff |= (left[index] ?? 0) ^ (right[index] ?? 0)
  return diff === 0
}

/** Imports the AES-256-GCM key that seals provider keys at rest. Throws a stable CONFIG_ code, never the key. */
async function importCredentialKey(env: GptWorkerEnv): Promise<CryptoKey> {
  const text = env.GPT_CREDENTIAL_ENCRYPTION_KEY?.trim()
  if (!text) throw new Error('CONFIG_MISSING_GPT_CREDENTIAL_ENCRYPTION_KEY')
  let raw: Uint8Array<ArrayBuffer>
  try {
    raw = base64ToBytes(text)
  } catch {
    throw new Error('CONFIG_GPT_CREDENTIAL_ENCRYPTION_KEY_NOT_BASE64')
  }
  if (raw.length !== 32) throw new Error('CONFIG_GPT_CREDENTIAL_ENCRYPTION_KEY_NOT_32_BYTES')
  return crypto.subtle.importKey('raw', raw, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt'])
}

/** The additional data bound to a sealed key: the row it belongs to. */
function storedKeyAad(provider: string, llmModel: string, credential: string) {
  return new TextEncoder().encode(`gpt_llm_credential|${provider}|${llmModel}|${credential}`)
}

/** Seals one provider key for storage in `gpt_llm_credential."key"`. */
async function sealStoredCredentialKey(value: string, row: { provider: string; llmModel: string; credential: string }, env: GptWorkerEnv): Promise<string> {
  const key = await importCredentialKey(env)
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: storedKeyAad(row.provider, row.llmModel, row.credential) },
    key,
    new TextEncoder().encode(JSON.stringify({ value })),
  )
  const envelope: StoredKeyEnvelope = { alg: STORED_KEY_ALGORITHM, v: 1, ivB64: bytesToBase64(iv), ciphertextB64: bytesToBase64(new Uint8Array(ciphertext)) }
  return JSON.stringify(envelope)
}

/** Opens a key sealed by the old Worker's RSA public key, when the old private key is configured. */
async function openLegacyStoredKey(envelope: LegacyKeyEnvelope, env: GptWorkerEnv): Promise<unknown> {
  const pem = env.GPT_LEGACY_WORKER_PRIVATE_KEY?.trim()
  if (!pem) throw new Error('CREDENTIAL_LEGACY_KEY_UNAVAILABLE')
  const privateKey = await crypto.subtle.importKey('pkcs8', pemToDer(pem, 'private'), { name: 'RSA-OAEP', hash: 'SHA-256' }, false, ['decrypt'])
  const rawAesKey = await crypto.subtle.decrypt({ name: 'RSA-OAEP' }, privateKey, base64ToBytes(envelope.wrappedKeyB64))
  const aesKey = await crypto.subtle.importKey('raw', rawAesKey, { name: 'AES-GCM' }, false, ['decrypt'])
  const plaintext = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: base64ToBytes(envelope.ivB64) }, aesKey, base64ToBytes(envelope.ciphertextB64))
  return JSON.parse(new TextDecoder().decode(plaintext))
}

/** Decrypts a credential value stored in the database (current form, or the old form when the old key is set). */
async function decryptStoredCredentialKey(encryptedKey: string, row: { provider: string; llmModel: string; credential: string }, env: GptWorkerEnv): Promise<string> {
  let envelope: { alg?: string; wrappedKeyB64?: string; ivB64?: string; ciphertextB64?: string }
  try {
    envelope = JSON.parse(encryptedKey) as typeof envelope
  } catch {
    throw new Error('CREDENTIAL_ENVELOPE_INVALID')
  }
  let payload: unknown
  try {
    if (envelope.alg === STORED_KEY_ALGORITHM && envelope.ivB64 && envelope.ciphertextB64) {
      const key = await importCredentialKey(env)
      const plaintext = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: base64ToBytes(envelope.ivB64), additionalData: storedKeyAad(row.provider, row.llmModel, row.credential) },
        key,
        base64ToBytes(envelope.ciphertextB64),
      )
      payload = JSON.parse(new TextDecoder().decode(plaintext))
    } else if (envelope.alg === LEGACY_KEY_ALGORITHM && envelope.wrappedKeyB64 && envelope.ivB64 && envelope.ciphertextB64) {
      payload = await openLegacyStoredKey(envelope as LegacyKeyEnvelope, env)
    } else {
      throw new Error('CREDENTIAL_ENVELOPE_INVALID')
    }
  } catch (error) {
    // Configuration and envelope codes pass through; a WebCrypto failure (wrong key, changed row) gets one safe code.
    if (error instanceof Error && /^(CONFIG_|CREDENTIAL_)/.test(error.message)) throw error
    throw new Error('CREDENTIAL_DECRYPT_FAILED')
  }
  const value = payload && typeof payload === 'object' ? (payload as { value?: unknown }).value : undefined
  if (typeof value !== 'string' || !value) throw new Error('CREDENTIAL_VALUE_INVALID')
  return value
}

/** Returns whether an unknown value is a non-array object. */
function isRecord(value: unknown): value is JsonObject {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value))
}

/** Validates the command's shape and limits (the API checks them too; this Worker does not trust any caller blindly). */
function validateCommand(command: GptWorkerCommand): void {
  if (typeof command.requestId !== 'string' || !command.requestId.trim() || command.requestId.length > 128) throw new Error('PAYLOAD_REQUEST_ID_INVALID')
  if (!(COMMAND_ACTIONS as readonly string[]).includes(command.action)) throw new Error('VALIDATION_ACTION_NOT_ALLOWED')
  if (typeof command.moduleName !== 'string' || !command.moduleName.trim() || command.moduleName.length > 120) throw new Error('VALIDATION_INVALID_MODULE_NAME')
  if (command.action === 'SAVE_MODEL_CONNECTION' || command.action === 'DELETE_MODEL_CONNECTION') {
    const connection = command.modelConnection
    if (!connection || !connection.connection || !connection.provider || !connection.model) throw new Error('VALIDATION_MODEL_CONNECTION_REQUIRED')
    if (!['cloudflare-ai-gateway', 'gemini', 'openai', 'anthropic-claude', 'other'].includes(connection.connection)) throw new Error('VALIDATION_CONNECTION_NOT_ALLOWED')
    if (connection.provider.length > 160 || connection.model.length > 160) throw new Error('VALIDATION_MODEL_CONNECTION_TOO_LONG')
    if (connection.krGptConnectionId && connection.krGptConnectionId.length > 96) throw new Error('VALIDATION_KR_GPT_CONNECTION_ID_TOO_LONG')
    if (connection.credentialName && connection.credentialName.length > 120) throw new Error('VALIDATION_CREDENTIAL_NAME_TOO_LONG')
    if (connection.connection === 'other' && connection.provider.trim().length < 2) throw new Error('VALIDATION_OTHER_PROVIDER_REQUIRED')
  } else if (command.action === 'REPORT_OUTCOME') {
    if (!isRecord(command.refusal) || typeof command.refusal.code !== 'string' || !/^[A-Z][A-Z0-9_]{1,80}$/.test(command.refusal.code)) throw new Error('VALIDATION_REFUSAL_INVALID')
    if (command.refusal.reason !== undefined && command.refusal.reason !== null && (typeof command.refusal.reason !== 'string' || command.refusal.reason.length > 300)) throw new Error('VALIDATION_REFUSAL_INVALID')
    if (command.replyText !== undefined && typeof command.replyText !== 'string') throw new Error('VALIDATION_REPLY_TEXT_INVALID')
    if (command.messages !== undefined) validateMessages(command.messages)
    if (command.expect !== undefined) validateExpect(command.expect)
  } else if (command.action === 'READ_FAILED_REPLY') {
    if (typeof command.targetRequestId !== 'string' || !command.targetRequestId.trim() || command.targetRequestId.length > 128) throw new Error('VALIDATION_TARGET_REQUEST_ID_INVALID')
  } else if (!(MODELLESS_ACTIONS as readonly string[]).includes(command.action)) {
    if (!command.model || !command.model.model || !command.model.provider) throw new Error('VALIDATION_MODEL_REQUIRED')
    if (command.action === 'GENERATE') validateGenerate(command)
    if (!['cloudflare-ai-gateway', 'gemini', 'openai'].includes(command.model.provider)) throw new Error('VALIDATION_PROVIDER_NOT_ALLOWED')
    if (command.model.model.length > 160) throw new Error('VALIDATION_MODEL_NAME_TOO_LONG')
    if (command.model.krGptConnectionId && command.model.krGptConnectionId.length > 96) throw new Error('VALIDATION_KR_GPT_CONNECTION_ID_TOO_LONG')
  }
  if (command.action === 'SAVE_CREDENTIAL' || command.action === 'REMOVE_CREDENTIAL') {
    const credential = command.credential
    if (!credential || credential.provider !== command.model?.provider || credential.llmModel !== command.model?.model) throw new Error('VALIDATION_CREDENTIAL_MODEL_MISMATCH')
    if (!credential.credential || credential.credential.length > 120) throw new Error('VALIDATION_CREDENTIAL_TYPE_INVALID')
    if (command.action === 'SAVE_CREDENTIAL' && (typeof credential.key !== 'string' || credential.key.trim().length < 2 || credential.key.length > 16000)) throw new Error('VALIDATION_CREDENTIAL_KEY_REQUIRED')
  }
}

/** Checks a GENERATE request: an allowed purpose, the messages and their sizes, and flat metadata. */
function validateGenerate(command: GptWorkerCommand): void {
  if (!(GPT_GENERATE_PURPOSES as readonly string[]).includes(command.purpose ?? '')) throw new Error('VALIDATION_PURPOSE_NOT_ALLOWED')
  const messages = command.messages
  validateMessages(messages)
  if (!messages!.some((message) => message.role === 'user')) throw new Error('VALIDATION_USER_MESSAGE_REQUIRED')
  if (command.expect !== undefined) validateExpect(command.expect)
  if (command.deadlineMs !== undefined && (typeof command.deadlineMs !== 'number' || !Number.isFinite(command.deadlineMs) || command.deadlineMs < 1000 || command.deadlineMs > 300_000)) throw new Error('VALIDATION_DEADLINE_INVALID')
  if (command.retry !== undefined && typeof command.retry !== 'boolean') throw new Error('VALIDATION_RETRY_INVALID')
  if (command.metadata !== undefined) {
    if (!isRecord(command.metadata)) throw new Error('VALIDATION_METADATA_INVALID')
    const entries = Object.entries(command.metadata)
    if (entries.length > GENERATE_LIMITS.metadataEntries) throw new Error('VALIDATION_METADATA_TOO_MANY')
    for (const [key, value] of entries) {
      if (!/^[a-zA-Z][a-zA-Z0-9_]{0,40}$/.test(key)) throw new Error('VALIDATION_METADATA_KEY_INVALID')
      const okValue = typeof value === 'boolean' || (typeof value === 'number' && Number.isFinite(value)) || (typeof value === 'string' && value.length <= GENERATE_LIMITS.metadataValueChars)
      if (!okValue) throw new Error('VALIDATION_METADATA_VALUE_INVALID')
    }
  }
}

/** Checks chat messages: 1 to 20, each a role and some text within the limits. */
function validateMessages(messages: unknown): void {
  if (!Array.isArray(messages) || messages.length < 1 || messages.length > GENERATE_LIMITS.messages) throw new Error('VALIDATION_MESSAGES_REQUIRED')
  let total = 0
  for (const message of messages) {
    if (!isRecord(message) || !['system', 'user', 'assistant'].includes(String(message.role))) throw new Error('VALIDATION_MESSAGE_ROLE_INVALID')
    if (typeof message.content !== 'string' || !message.content.trim() || message.content.length > GENERATE_LIMITS.messageChars) throw new Error('VALIDATION_MESSAGE_CONTENT_INVALID')
    total += message.content.length
  }
  if (total > GENERATE_LIMITS.totalChars) throw new Error('VALIDATION_MESSAGES_TOO_LONG')
}

/** Checks an expected reply: a short name (letters, digits, `_` and `-`, as OpenAI asks) and a schema object of modest size. */
function validateExpect(expect: unknown): void {
  if (!isRecord(expect) || typeof expect.name !== 'string' || !/^[a-zA-Z0-9_-]{1,64}$/.test(expect.name) || !isRecord(expect.schema)) throw new Error('VALIDATION_EXPECT_INVALID')
  if (JSON.stringify(expect.schema).length > EXPECT_SCHEMA_MAX_CHARS) throw new Error('VALIDATION_EXPECT_TOO_LARGE')
}

/** Clamps a numeric setting to a safe provider-neutral range. */
function clampSetting(value: unknown, fallback: number, min: number, max: number): number {
  const numeric = typeof value === 'number' && Number.isFinite(value) ? value : fallback
  return Math.min(max, Math.max(min, numeric))
}

/** Normalizes generation and rate settings before provider execution/storage. */
function normalizeSettings(settings: GptWorkerCommand['settings']): Required<GptGenerationSettings & GptRateSettings> {
  return {
    maxOutputTokens: Math.round(clampSetting(settings?.maxOutputTokens, DEFAULT_MAX_OUTPUT_TOKENS, 1, 65536)),
    temperature: clampSetting(settings?.temperature, 0.2, 0, 2),
    topP: clampSetting(settings?.topP, 0.95, 0, 1),
    topK: Math.round(clampSetting(settings?.topK, 40, 0, 100)),
    systemInstruction: typeof settings?.systemInstruction === 'string' ? settings.systemInstruction.slice(0, 4000) : '',
    endpointUrl: typeof settings?.endpointUrl === 'string' && settings.endpointUrl.startsWith('https://') ? settings.endpointUrl.slice(0, 500) : '',
    thinkingLevel: settings?.thinkingLevel === 'minimal' || settings?.thinkingLevel === 'low' || settings?.thinkingLevel === 'high' ? settings.thinkingLevel : 'medium',
    inputRatePerMillion: clampSetting(settings?.inputRatePerMillion, 0, 0, 100000),
    cachedRatePerMillion: clampSetting(settings?.cachedRatePerMillion, 0, 0, 100000),
    outputRatePerMillion: clampSetting(settings?.outputRatePerMillion, 0, 0, 100000),
  }
}

/** Calculates one dollar cost from a token count and a one-million-token rate. */
function tokenCost(tokens: number, ratePerMillion: number): number {
  return Number(((Math.max(0, tokens) / 1_000_000) * Math.max(0, ratePerMillion)).toFixed(8))
}

/** Converts an unknown provider usage value into a non-negative integer. */
function nonNegativeInteger(value: unknown): number {
  const numeric = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(numeric) && numeric > 0 ? Math.round(numeric) : 0
}

/** Converts model/provider text into a short readable connection-id segment. */
function connectionIdSegment(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 52) || 'connection'
}

/** Generates a short stable business-facing connection id without exposing the row UUID. */
/**
 * A seven-character connection code (repository patch 86): at least one letter and one digit, shuffled, from capital
 * letters and digits; the rule of the API's `generatePublicCode` (WSIDs, task ids), written out here because a Worker
 * outside the apps imports nothing from them.
 */
function generateGptCode(): string {
  const pick = (alphabet: string): string => {
    const random = new Uint32Array(1)
    crypto.getRandomValues(random)
    return alphabet[random[0]! % alphabet.length]!
  }
  const all = GPT_CODE_LETTERS + GPT_CODE_DIGITS
  const characters = [pick(GPT_CODE_LETTERS), pick(GPT_CODE_DIGITS)]
  while (characters.length < GPT_CODE_LENGTH) characters.push(pick(all))
  for (let index = characters.length - 1; index > 0; index -= 1) {
    const random = new Uint32Array(1)
    crypto.getRandomValues(random)
    const swap = random[0]! % (index + 1)
    ;[characters[index], characters[swap]] = [characters[swap]!, characters[index]!]
  }
  return characters.join('')
}

function generateKrGptConnectionId(connection: NonNullable<GptWorkerCommand['modelConnection']>): string {
  const random = new Uint8Array(4)
  crypto.getRandomValues(random)
  const suffix = Array.from(random, (byte) => byte.toString(36).padStart(2, '0')).join('').slice(0, 8)
  return `kr-gpt-${connectionIdSegment(`${connection.connection}-${connection.model}`)}-${suffix}`.slice(0, 96)
}

/** Normalizes optional text values before storing display-safe connection metadata. */
function nullableConfigValue(value: string | null | undefined): string | null {
  return typeof value === 'string' && value.trim() ? value.trim().slice(0, 2000) : null
}

/** Lets a command-supplied metadata field override stored credential metadata, even when blank. */
function credentialConfigValue(
  credential: GptWorkerCommand['credential'],
  key: 'config1' | 'config2' | 'config3',
  fallback: unknown,
): string | null {
  if (credential && Object.prototype.hasOwnProperty.call(credential, key)) {
    return nullableConfigValue(credential[key])
  }
  return typeof fallback === 'string' ? fallback : null
}

/** Safe runtime view of one stored LLM credential; the key is never returned. */
type StoredGptCredential = {
  key: string
  isKeyEncrypted: boolean
  config1: string | null
  config2: string | null
  config3: string | null
}

/** Reads and, when necessary, decrypts one provider credential from D1. */
async function loadCredential(
  command: GptWorkerCommand,
  env: GptWorkerEnv,
  credentialName = command.credential?.credential || 'api-key',
  required = true,
): Promise<StoredGptCredential | null> {
  const model = command.model
  if (!model) throw new Error('VALIDATION_MODEL_REQUIRED')
  const row = await env.GPT_USAGE_DB.prepare(`
    SELECT
      "key" AS credentialKey,
      is_key_encrypted AS isKeyEncrypted,
      config1,
      config2,
      config3
    FROM gpt_llm_credential
    WHERE provider = ? AND llm_model = ? AND credential = ?
    LIMIT 1
  `).bind(model.provider, model.model, credentialName).first()
  if (!isRecord(row) || typeof row.credentialKey !== 'string' || !row.credentialKey.trim()) {
    if (!required) return null
    throw new Error('CONFIG_MISSING_GPT_LLM_CREDENTIAL')
  }

  const isKeyEncrypted = row.isKeyEncrypted === 1 || row.isKeyEncrypted === true
  const key = isKeyEncrypted
    ? await decryptStoredCredentialKey(row.credentialKey, { provider: model.provider, llmModel: model.model, credential: credentialName }, env)
    : row.credentialKey
  if (!key) throw new Error('CREDENTIAL_VALUE_INVALID')
  return {
    key,
    isKeyEncrypted,
    config1: credentialConfigValue(command.credential, 'config1', row.config1),
    config2: credentialConfigValue(command.credential, 'config2', row.config2),
    config3: credentialConfigValue(command.credential, 'config3', row.config3),
  }
}

/** A provider's refusal: the fixed code, and the provider's own words for the super admin (see the file comment). */
class ProviderFailure extends Error {
  constructor(code: string, readonly detail: string | null) {
    super(code)
    this.name = 'ProviderFailure'
  }
}

/** One line of a provider's message: 300 characters at most, with anything that looks like a key or token removed. */
function safeDetail(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const text = value
    .replace(/\s+/g, ' ')
    .replace(/\bkey=[^&\s"']+/gi, 'key=[removed]')
    .replace(/\bBearer\s+[^\s"']+/gi, 'Bearer [removed]')
    .replace(/\b(?:sk|pk|rk)-[A-Za-z0-9_*-]{6,}/g, '[key removed]')
    .replace(/\bAIza[A-Za-z0-9_-]{6,}/g, '[key removed]')
    .trim()
  return text ? text.slice(0, 300) : null
}

/** The message in a provider's error body: Google's and OpenAI's `error.message`, or Cloudflare's `errors[0].message`. */
function providerMessage(body: unknown): string | null {
  if (!isRecord(body)) return null
  if (isRecord(body.error)) return safeDetail(body.error.message)
  if (typeof body.error === 'string') return safeDetail(body.error)
  const list = Array.isArray(body.errors) ? body.errors : Array.isArray(body.error) ? body.error : []
  const first = isRecord(list[0]) ? list[0] : {}
  return safeDetail(first.message) ?? safeDetail(body.message)
}

/** Reads a JSON provider response; a refusal throws its code with the provider's message as the detail. */
async function fetchJson(url: string, init: RequestInit): Promise<JsonObject> {
  let response: Response
  let raw: string
  try {
    response = await fetch(url, init)
    raw = await response.text()
  } catch (error) {
    // Repository patch 158: the caller's deadline passed (the signal fired); recorded as the outcome `timeout`.
    if (init.signal?.aborted) throw new ProviderFailure('PROVIDER_TIMEOUT', null)
    throw error
  }
  let body: unknown = null
  try {
    body = raw ? JSON.parse(raw) : null
  } catch {
    body = null
  }
  if (!response.ok) throw new ProviderFailure(`PROVIDER_HTTP_${response.status}`, providerMessage(body))
  if (!isRecord(body)) throw new Error('PROVIDER_INVALID_JSON_RESPONSE')
  return body
}

/**
 * The chat messages for a request: the saved system instruction first (when there is one), then a GENERATE request's
 * own messages, or the readiness prompt.
 */
function chatMessages(command: GptWorkerCommand, settings: Required<GptGenerationSettings & GptRateSettings>): GptChatMessage[] {
  const messages: GptChatMessage[] = []
  if (settings.systemInstruction) messages.push({ role: 'system', content: settings.systemInstruction })
  if (command.action === 'GENERATE' && command.messages?.length) {
    for (const message of command.messages) messages.push({ role: message.role, content: message.content })
  } else {
    messages.push({ role: 'user', content: command.prompt || DEFAULT_READINESS_PROMPT })
  }
  return messages
}

/**
 * Token counts from a `usage` object: the Chat Completions names (`prompt_tokens`, `completion_tokens`; OpenAI, the
 * gateway address and most Workers AI models) or the Responses names (`input_tokens`, `output_tokens`; OpenAI models
 * through the `AI` binding, per Cloudflare's model page for `openai/gpt-6.2-sol`, read Dec 1, 2026).
 */
function openAiUsage(value: unknown): GptUsageCounters {
  const usage = isRecord(value) ? value : {}
  const promptDetails = isRecord(usage.prompt_tokens_details) ? usage.prompt_tokens_details : isRecord(usage.input_tokens_details) ? usage.input_tokens_details : {}
  const inputTokens = nonNegativeInteger(usage.prompt_tokens ?? usage.input_tokens)
  const cachedTokens = nonNegativeInteger(promptDetails.cached_tokens)
  const outputTokens = nonNegativeInteger(usage.completion_tokens ?? usage.output_tokens)
  const totalTokens = nonNegativeInteger(usage.total_tokens) || inputTokens + outputTokens
  return { inputTokens, cachedTokens, outputTokens, totalTokens }
}

/** The text of an OpenAI-shaped reply (`choices[0].message.content`). */
function openAiText(body: JsonObject): string {
  const choices = Array.isArray(body.choices) ? body.choices : []
  const firstChoice = isRecord(choices[0]) ? choices[0] : {}
  const message = isRecord(firstChoice.message) ? firstChoice.message : {}
  return typeof message.content === 'string' ? message.content : ''
}

/**
 * Why the provider stopped (repository patch 158): Chat Completions' `choices[0].finish_reason` (`stop`, `length`),
 * a Responses reply's `incomplete_details.reason` (`max_output_tokens`) or its `status`, else null.
 */
function openAiFinishReason(body: JsonObject): string | null {
  const choices = Array.isArray(body.choices) ? body.choices : []
  const firstChoice = isRecord(choices[0]) ? choices[0] : {}
  if (typeof firstChoice.finish_reason === 'string') return firstChoice.finish_reason
  if (isRecord(body.incomplete_details) && typeof body.incomplete_details.reason === 'string') return body.incomplete_details.reason
  if (typeof body.status === 'string' && body.status !== 'completed') return body.status
  return null
}

/** Finish reasons that mean the output limit was reached before the answer was finished. */
function isCutOffReason(reason: string | null | undefined): boolean {
  return reason === 'MAX_TOKENS' || reason === 'length' || reason === 'max_output_tokens' || reason === 'max_tokens'
}

/** OpenAI's structured output (Chat Completions): the schema as `response_format`, not strict, so optional fields stay optional. */
function openAiResponseFormat(expect: GptExpectedReply): JsonObject {
  return { type: 'json_schema', json_schema: { name: expect.name, schema: expect.schema, strict: false } }
}

/**
 * Flat values for the gateway's logs (`cf-aig-metadata`; the binding's `gateway.metadata`): at most 10 entries of
 * text, numbers or true/false. The purpose, module and request id first, then the caller's own.
 */
function gatewayMetadata(command: GptWorkerCommand): Record<string, string | number | boolean> {
  const entries: Array<[string, string | number | boolean]> = [
    ['purpose', command.purpose || command.action.toLowerCase()],
    ['module', command.moduleName.slice(0, 100)],
    ['requestId', command.requestId],
    ...Object.entries(command.metadata ?? {}),
  ]
  return Object.fromEntries(entries.slice(0, GENERATE_LIMITS.metadataEntries))
}

/** Builds the OpenAI-compatible request shared by direct OpenAI and AI Gateway. */
function openAiRequestBody(command: GptWorkerCommand, settings: Required<GptGenerationSettings & GptRateSettings>, call: ProviderCall = { structured: null }): JsonObject {
  const messages = chatMessages(command, settings)
  return {
    model: command.model?.model,
    messages,
    max_tokens: settings.maxOutputTokens,
    temperature: settings.temperature,
    top_p: settings.topP,
    ...(call.structured ? { response_format: openAiResponseFormat(call.structured) } : {}),
  }
}

/**
 * Executes an OpenAI-compatible request and normalizes its response usage. For the gateway, `callCloudflareGateway`
 * passes the address and the key it already read (Dec 1, 2026), and the request carries `cf-aig-metadata`.
 */
async function callOpenAiCompatible(
  command: GptWorkerCommand,
  env: GptWorkerEnv,
  settings: Required<GptGenerationSettings & GptRateSettings>,
  provider: 'openai' | 'cloudflare-ai-gateway',
  gateway: { endpoint: string; gatewayId: string | null; credential: StoredGptCredential } | null = null,
  call: ProviderCall = { structured: null },
): Promise<GptProviderResult> {
  const apiCredential = gateway?.credential ?? await loadCredential(command, env)
  if (!apiCredential) throw new Error('CONFIG_MISSING_GPT_LLM_CREDENTIAL')

  const endpoint = provider === 'openai'
    ? env.GPT_OPENAI_ENDPOINT || 'https://api.openai.com/v1/chat/completions'
    : gateway?.endpoint || env.GPT_CLOUDFLARE_GATEWAY_URL
  if (!endpoint) throw new Error('CONFIG_MISSING_GPT_CLOUDFLARE_GATEWAY_URL')

  const startedAt = Date.now()
  const headers: Record<string, string> = {
    Authorization: `Bearer ${apiCredential.key}`,
    'Content-Type': 'application/json',
  }
  const gatewayAuthCredential = provider === 'cloudflare-ai-gateway'
    ? await loadCredential(command, env, 'gateway-auth-token', false)
    : null
  if (gatewayAuthCredential?.key) {
    headers['cf-aig-authorization'] = `Bearer ${gatewayAuthCredential.key}`
  }
  if (provider === 'cloudflare-ai-gateway') headers['cf-aig-metadata'] = JSON.stringify(gatewayMetadata(command))
  const body = await fetchJson(endpoint, { method: 'POST', headers, body: JSON.stringify(openAiRequestBody(command, settings, call)), ...(call.signal ? { signal: call.signal } : {}) })
  return {
    text: openAiText(body),
    usage: openAiUsage(body.usage),
    provider,
    model: command.model?.model || '',
    latencyMs: Date.now() - startedAt,
    route: provider === 'openai' ? 'direct' : 'gateway-endpoint',
    gatewayId: gateway?.gatewayId ?? null,
    finishReason: openAiFinishReason(body),
  }
}

/**
 * The non-secret values of the connection a request uses: those sent with the command (the editor's readiness check)
 * win, else the saved connection's (a GENERATE request names only the connection).
 */
async function connectionConfig(command: GptWorkerCommand, env: GptWorkerEnv): Promise<{ config1: string | null; config2: string | null; config3: string | null }> {
  const applicationId = command.applicationId || env.GPT_APPLICATION_ID || DEFAULT_APPLICATION_ID
  const connectionId = command.model?.krGptConnectionId || null
  const row = connectionId
    ? await env.GPT_USAGE_DB.prepare(`
        SELECT config1, config2, config3
        FROM gpt_model_connection
        WHERE application_id = ? AND kr_gpt_connection_id = ?
        LIMIT 1
      `).bind(applicationId, connectionId).first<JsonObject>()
    : null
  return {
    config1: credentialConfigValue(command.credential, 'config1', row?.config1),
    config2: credentialConfigValue(command.credential, 'config2', row?.config2),
    config3: credentialConfigValue(command.credential, 'config3', row?.config3),
  }
}

/**
 * A Cloudflare AI Gateway connection (Dec 1, 2026; see the file comment): with a stored key, the OpenAI-compatible
 * gateway address (the Worker variable, or built from Config 1, the account id, and Config 2, the gateway id); with
 * none, the `AI` binding, through the gateway in Config 2 when one is set.
 */
async function callCloudflareGateway(command: GptWorkerCommand, env: GptWorkerEnv, settings: Required<GptGenerationSettings & GptRateSettings>, call: ProviderCall = { structured: null }): Promise<GptProviderResult> {
  const config = await connectionConfig(command, env)
  const gatewayId = config.config2?.trim() || null
  const apiCredential = await loadCredential(command, env, undefined, false)
  if (!apiCredential) return callAiBinding(command, env, settings, gatewayId, call)

  const account = config.config1?.trim() || ''
  const built = account && gatewayId
    ? GATEWAY_COMPAT_URL.replace('{account}', encodeURIComponent(account)).replace('{gateway}', encodeURIComponent(gatewayId))
    : ''
  const endpoint = env.GPT_CLOUDFLARE_GATEWAY_URL || built
  if (!endpoint) throw new Error('CONFIG_MISSING_GPT_CLOUDFLARE_GATEWAY_URL')
  return callOpenAiCompatible(command, env, settings, 'cloudflare-ai-gateway', { endpoint, gatewayId, credential: apiCredential }, call)
}

/** Reads a Workers AI (or gateway, OpenAI-shaped) reply from the `AI` binding: its text and token counts. */
function readAiBindingReply(raw: unknown): { text: string; usage: GptUsageCounters; finishReason: string | null } {
  if (typeof raw === 'string') return { text: raw, usage: openAiUsage(null), finishReason: null }
  const body = isRecord(raw) ? raw : {}
  let text = ''
  if (typeof body.response === 'string') text = body.response
  else if (body.response !== undefined && body.response !== null) text = JSON.stringify(body.response)
  else text = responsesText(body) || openAiText(body)
  return { text, usage: openAiUsage(body.usage), finishReason: openAiFinishReason(body) }
}

/**
 * The text of an OpenAI "Responses" reply (Dec 1, 2026): `output_text` when given, else every `output_text` part of
 * the `message` items in `output[]`. Cloudflare's model page for `openai/gpt-6.2-sol` shows this shape from the binding,
 * also for a call sent with `messages`.
 */
function responsesText(body: JsonObject): string {
  if (typeof body.output_text === 'string' && body.output_text) return body.output_text
  const output = Array.isArray(body.output) ? body.output : []
  const parts: string[] = []
  for (const item of output) {
    if (!isRecord(item) || item.type !== 'message' || !Array.isArray(item.content)) continue
    for (const part of item.content) if (isRecord(part) && part.type === 'output_text' && typeof part.text === 'string') parts.push(part.text)
  }
  return parts.join('')
}

/**
 * A model a provider outside Cloudflare runs (`openai/...`, `anthropic/...`), called through the binding. Workers AI
 * models (`@cf/...`, and `workers-ai/@cf/...` through a gateway) are not.
 */
function isThirdPartyModel(model: string): boolean {
  return !model.startsWith('@cf/') && !model.startsWith('workers-ai/')
}

/**
 * Calls a model through the `AI` binding (Dec 1, 2026). A Workers AI model (`@cf/...`) may go without a gateway; any
 * other model (`openai/...`) needs the gateway id, which then uses the gateway's stored keys or Unified Billing.
 * Requests through the binding need no key of ours and no `cf-aig-authorization`.
 */
async function callAiBinding(command: GptWorkerCommand, env: GptWorkerEnv, settings: Required<GptGenerationSettings & GptRateSettings>, gatewayId: string | null, call: ProviderCall = { structured: null }): Promise<GptProviderResult> {
  if (!env.AI || typeof env.AI.run !== 'function') throw new Error('CONFIG_MISSING_AI_BINDING')
  const model = command.model?.model || ''
  if (!model.startsWith('@cf/') && !gatewayId) throw new Error('CONFIG_MISSING_GPT_GATEWAY_ID')
  // Dec 1, 2026: a third-party model gets the fields Cloudflare's model page shows for Chat Completions through the
  // binding (`messages`, `max_completion_tokens`, `reasoning_effort`; the saved Thinking level, Minimal sent as low).
  // Temperature and Top P are left out for it: OpenAI's reasoning models refuse values other than their own. A Workers
  // AI model keeps `max_tokens`, `temperature` and `top_p`.
  const inputs: JsonObject = isThirdPartyModel(model)
    ? {
        messages: chatMessages(command, settings),
        max_completion_tokens: settings.maxOutputTokens,
        reasoning_effort: settings.thinkingLevel === 'minimal' ? 'low' : settings.thinkingLevel,
      }
    : {
        messages: chatMessages(command, settings),
        max_tokens: settings.maxOutputTokens,
        temperature: settings.temperature,
        top_p: settings.topP,
      }
  // Repository patch 158: structured output. A Workers AI model takes the schema itself as `json_schema`; a third-party
  // model takes the Chat Completions form. A model that refuses it fails the call, and `runGenerate` tries once without.
  if (call.structured) {
    inputs.response_format = isThirdPartyModel(model)
      ? openAiResponseFormat(call.structured)
      : { type: 'json_schema', json_schema: call.structured.schema }
  }
  const options: JsonObject | undefined = gatewayId ? { gateway: { id: gatewayId, metadata: gatewayMetadata(command) } } : undefined
  const startedAt = Date.now()
  let raw: unknown
  try {
    raw = await env.AI.run(model, inputs, options)
  } catch (error) {
    // The binding's message (for example an unknown model) is logged here and leaves as the detail (repository patch 88).
    console.error(JSON.stringify({ area: 'GPT_MODELS_WORKER', requestId: command.requestId, ai: 'run_failed', model: model.slice(0, 120), message: (error instanceof Error ? error.message : String(error)).slice(0, 300) }))
    throw new ProviderFailure('PROVIDER_AI_BINDING_FAILED', safeDetail(error instanceof Error ? error.message : String(error)))
  }
  const reply = readAiBindingReply(raw)
  return {
    text: reply.text,
    usage: reply.usage,
    provider: 'cloudflare-ai-gateway',
    model,
    latencyMs: Date.now() - startedAt,
    route: gatewayId ? 'ai-binding-gateway' : 'ai-binding',
    gatewayId,
    finishReason: reply.finishReason,
  }
}

/** Executes a Gemini Generative Language API request tied to the configured Google project key. */
async function callGemini(command: GptWorkerCommand, env: GptWorkerEnv, settings: Required<GptGenerationSettings & GptRateSettings>, call: ProviderCall = { structured: null }): Promise<GptProviderResult> {
  const apiCredential = await loadCredential(command, env)
  if (!apiCredential) throw new Error('CONFIG_MISSING_GPT_LLM_CREDENTIAL')
  const model = command.model?.model || ''
  const template = settings.endpointUrl || env.GPT_GEMINI_ENDPOINT || 'https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent'
  const baseUrl = template.replace('{model}', encodeURIComponent(model))
  const url = `${baseUrl}${baseUrl.includes('?') ? '&' : '?'}key=${encodeURIComponent(apiCredential.key)}`
  // Messages in Gemini's form (Dec 1, 2026): system messages become the system instruction; an assistant is "model".
  const messages = chatMessages(command, settings)
  const systemText = messages.filter((message) => message.role === 'system').map((message) => message.content).join('\n\n')
  const contents = messages
    .filter((message) => message.role !== 'system')
    .map((message) => ({ role: message.role === 'assistant' ? 'model' : 'user', parts: [{ text: message.content }] }))
  const generationConfig: JsonObject = {
    maxOutputTokens: settings.maxOutputTokens,
  }
  // Gemini 3.7 Flash rejects the legacy sampling controls. Its thinking level
  // is controlled separately by the model/API defaults, so do not send
  // temperature, topP, or topK for this model.
  if (model !== 'gemini-3.7-flash') {
    generationConfig.temperature = settings.temperature
    generationConfig.topP = settings.topP
    generationConfig.topK = settings.topK
  }
  if (model.startsWith('gemini-3')) generationConfig.thinkingConfig = { thinkingLevel: settings.thinkingLevel === 'minimal' ? 'low' : settings.thinkingLevel }
  // Repository patch 158: structured output. Gemini holds the reply to the schema while it writes (JSON Schema in
  // `responseJsonSchema`); a model that refuses it fails the call, and `runGenerate` tries once without.
  if (call.structured) {
    generationConfig.responseMimeType = 'application/json'
    generationConfig.responseJsonSchema = call.structured.schema
  }
  const body: JsonObject = { contents, generationConfig }
  if (systemText) body.systemInstruction = { parts: [{ text: systemText }] }

  const startedAt = Date.now()
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (apiCredential.config1 || env.GPT_GEMINI_PROJECT_ID) headers['x-goog-user-project'] = apiCredential.config1 || env.GPT_GEMINI_PROJECT_ID || ''
  const responseBody = await fetchJson(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
    ...(call.signal ? { signal: call.signal } : {}),
  })
  const candidates = Array.isArray(responseBody.candidates) ? responseBody.candidates : []
  const firstCandidate = isRecord(candidates[0]) ? candidates[0] : {}
  const content = isRecord(firstCandidate.content) ? firstCandidate.content : {}
  const parts = Array.isArray(content.parts) ? content.parts : []
  const text = parts.map((part) => isRecord(part) && typeof part.text === 'string' ? part.text : '').join('')
  const metadata = isRecord(responseBody.usageMetadata) ? responseBody.usageMetadata : {}
  const inputTokens = nonNegativeInteger(metadata.promptTokenCount)
  const cachedTokens = nonNegativeInteger(metadata.cachedContentTokenCount)
  const outputTokens = nonNegativeInteger(metadata.candidatesTokenCount)
  const totalTokens = nonNegativeInteger(metadata.totalTokenCount) || inputTokens + outputTokens
  // Why it stopped (`STOP`, `MAX_TOKENS`, `SAFETY`), or the prompt's block reason when nothing was written.
  const promptFeedback = isRecord(responseBody.promptFeedback) ? responseBody.promptFeedback : {}
  const finishReason = typeof firstCandidate.finishReason === 'string' ? firstCandidate.finishReason : typeof promptFeedback.blockReason === 'string' ? `BLOCKED_${promptFeedback.blockReason}` : null
  return {
    text,
    usage: { inputTokens, cachedTokens, outputTokens, totalTokens },
    provider: 'gemini',
    model,
    latencyMs: Date.now() - startedAt,
    route: 'direct',
    gatewayId: null,
    finishReason,
    thoughtsTokens: nonNegativeInteger(metadata.thoughtsTokenCount),
  }
}

/** Dispatches one validated request to the selected provider adapter. */
async function executeProvider(command: GptWorkerCommand, env: GptWorkerEnv, call: ProviderCall = { structured: null }): Promise<GptProviderResult> {
  const settings = normalizeSettings(command.settings)
  if (command.model?.provider === 'gemini') return callGemini(command, env, settings, call)
  if (command.model?.provider === 'openai') return callOpenAiCompatible(command, env, settings, 'openai', null, call)
  return callCloudflareGateway(command, env, settings, call)
}

/** True for the error D1 gives before a migration has added a column this file reads or writes. */
function isMissingColumn(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error)
  return /no such column|has no column named/i.test(message)
}

/** A stored settings JSON text as `{ model, settings }`, or null when it is empty or cannot be read. */
function parseSavedSettings(value: unknown): JsonObject | null {
  if (typeof value !== 'string' || !value.trim()) return null
  try {
    const parsed: unknown = JSON.parse(value)
    return isRecord(parsed) && isRecord(parsed.model) && isRecord(parsed.settings) ? parsed : null
  } catch {
    return null
  }
}

/**
 * The settings saved on one connection's own row (migration GPT005, repository patch 87), or null: none saved yet, no
 * connection id, or the column not there yet. Each model keeps its own settings, so saving one never overwrites another.
 */
async function connectionSettings(command: GptWorkerCommand, env: GptWorkerEnv, applicationId: string): Promise<JsonObject | null> {
  const connectionId = command.model?.krGptConnectionId
  if (!connectionId) return null
  try {
    const row = await env.GPT_USAGE_DB.prepare(`
      SELECT settings_json AS settingsJson
      FROM gpt_model_connection
      WHERE application_id = ? AND kr_gpt_connection_id = ?
      LIMIT 1
    `).bind(applicationId, connectionId).first()
    return isRecord(row) ? parseSavedSettings(row.settingsJson) : null
  } catch (error) {
    if (isMissingColumn(error)) return null
    throw error
  }
}

/**
 * The settings a GENERATE request uses: the settings saved on the connection's own row (repository patch 87), else the
 * defaults; the caller's own settings (for example a smaller output limit) go on top. The one row every model shared
 * before migration GPT005 (`gpt_approved_application`) is no longer read or written (repository patch 89).
 */
async function approvedSettingsFor(command: GptWorkerCommand, env: GptWorkerEnv): Promise<GptWorkerCommand['settings']> {
  const applicationId = command.applicationId || env.GPT_APPLICATION_ID || DEFAULT_APPLICATION_ID
  const own = await connectionSettings(command, env, applicationId)
  return { ...((own?.settings ?? {}) as GptWorkerCommand['settings']), ...(command.settings ?? {}) }
}

/** The 23 columns every usage row has (the schema file); the newer ones are added by `insertUsageRow`. */
const USAGE_BASE_COLUMNS = `id, request_id, application_id, model_provider, model_name, kr_gpt_connection_id,
        input_tokens, cached_tokens, output_tokens, total_tokens,
        input_rate_per_million, cached_rate_per_million, output_rate_per_million,
        input_cost, cached_cost, output_cost, total_cost,
        requested_at, module_name, requested_by_user_id, requested_by_email,
        request_kind, response_status`

/**
 * Inserts a usage row with the columns this database has: `outcome_detail` (migration GPT006), `latency_ms` and
 * `request_metadata` (GPT002). A database without them gets the row without them (each step down is logged), so the
 * Worker may be deployed before its migration.
 */
async function insertUsageRow(env: GptWorkerEnv, requestId: string, values: unknown[], record: GptUsageRecord): Promise<void> {
  const tries: Array<{ extra: string[]; values: unknown[]; note: string | null }> = [
    { extra: ['latency_ms', 'request_metadata', 'outcome_detail'], values: [record.latencyMs, record.requestMetadata, record.outcomeDetail], note: null },
    // Until migration GPT006 is applied, outcome_detail does not exist.
    { extra: ['latency_ms', 'request_metadata'], values: [record.latencyMs, record.requestMetadata], note: 'outcome_detail_column_missing' },
    // Until migration GPT002 (Migration_GPT002_12_01_usage_metadata.sql) is applied, the two columns do not exist: keep the row without them.
    { extra: [], values: [], note: 'metadata_columns_missing' },
  ]
  for (let index = 0; index < tries.length; index += 1) {
    const attempt = tries[index]!
    const columns = [USAGE_BASE_COLUMNS, ...attempt.extra].join(', ')
    const marks = new Array(values.length + attempt.values.length).fill('?').join(', ')
    try {
      await env.GPT_USAGE_DB.prepare(`INSERT INTO gpt_usage (${columns}) VALUES (${marks})`).bind(...values, ...attempt.values).run()
      if (attempt.note) console.error(JSON.stringify({ area: 'GPT_MODELS_WORKER', requestId, usage: attempt.note }))
      return
    } catch (error) {
      if (!isMissingColumn(error) || index === tries.length - 1) throw error
    }
  }
}

/**
 * Writes one usage record after the provider response is available. Repository patch 158: `outcome` gives the row's
 * `response_status` (how the request ended) and its `outcome_detail`; left out, the row is a plain `success`.
 */
async function writeUsageRecord(command: GptWorkerCommand, providerResult: GptProviderResult, env: GptWorkerEnv, outcome: { status: GptOutcome; detail: JsonObject | null } = { status: 'success', detail: null }): Promise<GptUsageRecord> {
  const settings = normalizeSettings(command.settings)
  const usage = providerResult.usage
  const record: GptUsageRecord = {
    ...usage,
    id: `gptu_${crypto.randomUUID()}`,
    requestId: command.requestId,
    applicationId: command.applicationId || env.GPT_APPLICATION_ID || DEFAULT_APPLICATION_ID,
    modelProvider: providerResult.provider,
    modelName: providerResult.model,
    krGptConnectionId: command.model?.krGptConnectionId || null,
    inputRatePerMillion: settings.inputRatePerMillion,
    cachedRatePerMillion: settings.cachedRatePerMillion,
    outputRatePerMillion: settings.outputRatePerMillion,
    inputCost: tokenCost(Math.max(0, usage.inputTokens - usage.cachedTokens), settings.inputRatePerMillion),
    cachedCost: tokenCost(usage.cachedTokens, settings.cachedRatePerMillion),
    outputCost: tokenCost(usage.outputTokens, settings.outputRatePerMillion),
    totalCost: tokenCost(Math.max(0, usage.inputTokens - usage.cachedTokens), settings.inputRatePerMillion)
      + tokenCost(usage.cachedTokens, settings.cachedRatePerMillion)
      + tokenCost(usage.outputTokens, settings.outputRatePerMillion),
    requestedAt: new Date().toISOString(),
    moduleName: command.moduleName,
    requestedByUserId: command.requestedBy?.userId || null,
    requestedByEmail: command.requestedBy?.email || null,
    requestKind: command.action === 'GENERATE' ? (command.purpose || 'generate') : 'readiness',
    responseStatus: outcome.status,
    latencyMs: Math.max(0, Math.round(providerResult.latencyMs)),
    // Usage metadata for review (Dec 1, 2026): how the request went and the caller's flat values; never text.
    requestMetadata: JSON.stringify({
      purpose: command.purpose || command.action.toLowerCase(),
      route: providerResult.route,
      gatewayId: providerResult.gatewayId,
      ...(command.metadata ?? {}),
    }),
    outcomeDetail: outcome.detail ? JSON.stringify(outcome.detail) : null,
  }

  const values = [
    record.id,
    record.requestId,
    record.applicationId,
    record.modelProvider,
    record.modelName,
    record.krGptConnectionId,
    record.inputTokens,
    record.cachedTokens,
    record.outputTokens,
    record.totalTokens,
    record.inputRatePerMillion,
    record.cachedRatePerMillion,
    record.outputRatePerMillion,
    record.inputCost,
    record.cachedCost,
    record.outputCost,
    record.totalCost,
    record.requestedAt,
    record.moduleName,
    record.requestedByUserId,
    record.requestedByEmail,
    record.requestKind,
    record.responseStatus,
  ]
  await insertUsageRow(env, command.requestId, values, record)

  await env.GPT_USAGE_DB.prepare(`
    UPDATE gpt_model_connection
    SET state = 'configured', updated_at = ?
    WHERE application_id = ?
      AND (
        kr_gpt_connection_id = ?
        OR (? IS NULL AND connection_type = ? AND llm_model = ?)
      )
  `).bind(record.requestedAt, record.applicationId, record.krGptConnectionId, record.krGptConnectionId, record.modelProvider, record.modelName).run()

  return record
}

/**
 * Stores one LLM credential in the GPT D1 database, sealed by this Worker (AES-256-GCM, `GPT_CREDENTIAL_ENCRYPTION_KEY`).
 * Changed from the old Worker: the key arrives in plain text over the service binding and is sealed here; the old API
 * sealed it for the Worker's RSA public key before sending.
 */
/**
 * Removes one saved key (repository patch 85): the `gpt_llm_credential` row of the command's provider, model and
 * credential name. With no saved key a Cloudflare AI Gateway connection uses the Workers AI binding again.
 */
async function removeLlmCredential(command: GptWorkerCommand, env: GptWorkerEnv): Promise<JsonObject> {
  const credential = command.credential
  if (!credential || !credential.llmModel || !credential.credential) throw new Error('VALIDATION_CREDENTIAL_REQUIRED')
  const result = await env.GPT_USAGE_DB.prepare('DELETE FROM gpt_llm_credential WHERE provider = ? AND llm_model = ? AND credential = ?')
    .bind(credential.provider, credential.llmModel, credential.credential)
    .run()
  const removed = Number((result as { meta?: { changes?: number } }).meta?.changes ?? 0) > 0
  return { provider: credential.provider, llmModel: credential.llmModel, credential: credential.credential, removed }
}

async function saveLlmCredential(command: GptWorkerCommand, env: GptWorkerEnv): Promise<JsonObject> {
  const credential = command.credential
  if (!credential || typeof credential.key !== 'string' || !credential.key.trim() || !credential.llmModel) {
    throw new Error('VALIDATION_CREDENTIAL_REQUIRED')
  }
  const sealedKey = await sealStoredCredentialKey(credential.key.trim(), { provider: credential.provider, llmModel: credential.llmModel, credential: credential.credential }, env)
  const configValue = (value: string | undefined): string | null => typeof value === 'string' && value.trim() ? value.trim().slice(0, 2000) : null
  const now = new Date().toISOString()
  await env.GPT_USAGE_DB.prepare(`
    INSERT INTO gpt_llm_credential (
      provider, llm_model, credential, "key", is_key_encrypted,
      config1, config2, config3, updated_at
    ) VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?)
    ON CONFLICT(provider, llm_model, credential) DO UPDATE SET
      "key" = excluded."key",
      is_key_encrypted = excluded.is_key_encrypted,
      config1 = excluded.config1,
      config2 = excluded.config2,
      config3 = excluded.config3,
      updated_at = excluded.updated_at
  `).bind(
    credential.provider,
    credential.llmModel,
    credential.credential,
    sealedKey,
    configValue(credential.config1),
    configValue(credential.config2),
    configValue(credential.config3),
    now,
  ).run()
  return {
    provider: credential.provider,
    llmModel: credential.llmModel,
    credential: credential.credential,
    hasKey: true,
    isKeyEncrypted: true,
    config1: configValue(credential.config1),
    config2: configValue(credential.config2),
    config3: configValue(credential.config3),
  }
}

/** Converts one D1 connection row into the display-safe API shape. */
function modelConnectionRow(row: JsonObject): JsonObject {
  return {
    id: row.id,
    krGptConnectionId: row.krGptConnectionId || row.id,
    connection: row.connection,
    provider: row.provider,
    model: row.model,
    credentialName: typeof row.credentialName === 'string' ? row.credentialName : 'api-key',
    config1: typeof row.config1 === 'string' ? row.config1 : null,
    config2: typeof row.config2 === 'string' ? row.config2 : null,
    config3: typeof row.config3 === 'string' ? row.config3 : null,
    state: row.state === 'configured' ? 'configured' : 'unconfigured',
    enabled: true,
    // Repository patch 86 (migration GPT004): the seven-character code and the firm default.
    gptCode: typeof row.gptCode === 'string' ? row.gptCode : null,
    isDefault: row.isDefault === 1 || row.isDefault === true,
    // Repository patch 87 (migration GPT005): the settings saved for this connection, or null.
    savedSettings: parseSavedSettings(row.settingsJson),
  }
}

/** Updates non-secret metadata on the selected model connection. */
async function updateModelConnectionMetadata(command: GptWorkerCommand, env: GptWorkerEnv, now: string): Promise<JsonObject | null> {
  if (!command.model || !command.credential) return null
  const applicationId = command.applicationId || env.GPT_APPLICATION_ID || DEFAULT_APPLICATION_ID
  const credentialName = command.credential.credential.trim().slice(0, 120) || 'api-key'
  await env.GPT_USAGE_DB.prepare(`
    UPDATE gpt_model_connection
    SET
      credential_name = ?,
      config1 = ?,
      config2 = ?,
      config3 = ?,
      updated_by_user_id = ?,
      updated_by_email = ?,
      updated_at = ?
    WHERE application_id = ?
      AND (
        kr_gpt_connection_id = ?
        OR (? IS NULL AND connection_type = ? AND llm_model = ?)
      )
  `).bind(
    credentialName,
    nullableConfigValue(command.credential.config1),
    nullableConfigValue(command.credential.config2),
    nullableConfigValue(command.credential.config3),
    command.requestedBy?.userId || null,
    command.requestedBy?.email || null,
    now,
    applicationId,
    command.model.krGptConnectionId || null,
    command.model.krGptConnectionId || null,
    command.model.provider,
    command.model.model,
  ).run()

  const row = await env.GPT_USAGE_DB.prepare(`
    SELECT
      id,
      kr_gpt_connection_id AS krGptConnectionId,
      connection_type AS connection,
      provider,
      llm_model AS model,
      credential_name AS credentialName,
      config1,
      config2,
      config3,
      state,
      gpt_code AS gptCode,
      is_default AS isDefault
    FROM gpt_model_connection
    WHERE application_id = ?
      AND (
        kr_gpt_connection_id = ?
        OR (? IS NULL AND connection_type = ? AND llm_model = ?)
      )
    ORDER BY updated_at DESC
    LIMIT 1
  `).bind(
    applicationId,
    command.model.krGptConnectionId || null,
    command.model.krGptConnectionId || null,
    command.model.provider,
    command.model.model,
  ).first<JsonObject>()

  return row ? modelConnectionRow(row) : null
}

/** Saves a model's settings on its own connection row, without storing provider secrets. */
async function saveApprovedSettings(command: GptWorkerCommand, env: GptWorkerEnv): Promise<JsonObject> {
  if (!command.model) throw new Error('VALIDATION_MODEL_REQUIRED')
  const applicationId = command.applicationId || env.GPT_APPLICATION_ID || DEFAULT_APPLICATION_ID
  const approvedApiKey = command.approvedApiKey || `${command.model.provider}-primary`
  const now = new Date().toISOString()
  const connection = await updateModelConnectionMetadata(command, env, now)
  const credentialMetadata = command.credential ? {
    keyName: command.credential.credential,
    credential: command.credential.credential,
    config1: nullableConfigValue(command.credential.config1) || '',
    config2: nullableConfigValue(command.credential.config2) || '',
    config3: nullableConfigValue(command.credential.config3) || '',
  } : undefined
  const settingsJson = JSON.stringify({ model: command.model, settings: normalizeSettings(command.settings), credentialMetadata })
  // Repository patch 87 (migration GPT005): each model keeps its own settings on its connection's row.
  try {
    await env.GPT_USAGE_DB.prepare(`
      UPDATE gpt_model_connection
      SET settings_json = ?
      WHERE application_id = ?
        AND (
          kr_gpt_connection_id = ?
          OR (? IS NULL AND connection_type = ? AND llm_model = ?)
        )
    `).bind(
      settingsJson,
      applicationId,
      command.model.krGptConnectionId || null,
      command.model.krGptConnectionId || null,
      command.model.provider,
      command.model.model,
    ).run()
  } catch (error) {
    if (!isMissingColumn(error)) throw error
    console.error(JSON.stringify({ area: 'GPT_MODELS_WORKER', requestId: command.requestId, settings: 'connection_settings_column_missing' }))
  }
  return { applicationId, approvedApiKey, settings: JSON.parse(settingsJson), connection: connection ? { ...connection, savedSettings: JSON.parse(settingsJson) } : connection }
}

/** Saves one display-safe model connection; readiness changes its state later. */
async function saveModelConnection(command: GptWorkerCommand, env: GptWorkerEnv): Promise<JsonObject> {
  const connection = command.modelConnection
  if (!connection) throw new Error('VALIDATION_MODEL_CONNECTION_REQUIRED')
  const applicationId = command.applicationId || env.GPT_APPLICATION_ID || DEFAULT_APPLICATION_ID
  const now = new Date().toISOString()
  const provider = connection.provider.trim().slice(0, 160)
  const model = connection.model.trim().slice(0, 160)
  const credentialName = connection.credentialName?.trim().slice(0, 120) || 'api-key'
  const existingRowSelector = connection.id || connection.krGptConnectionId

  if (existingRowSelector) {
    const updated = await env.GPT_USAGE_DB.prepare(`
      UPDATE gpt_model_connection
      SET
        connection_type = ?,
        provider = ?,
        llm_model = ?,
        credential_name = ?,
        config1 = ?,
        config2 = ?,
        config3 = ?,
        state = 'unconfigured',
        updated_by_user_id = ?,
        updated_by_email = ?,
        updated_at = ?
      WHERE application_id = ?
        AND (
          id = ?
          OR kr_gpt_connection_id = ?
        )
    `).bind(
      connection.connection,
      provider,
      model,
      credentialName,
      nullableConfigValue(connection.config1),
      nullableConfigValue(connection.config2),
      nullableConfigValue(connection.config3),
      command.requestedBy?.userId || null,
      command.requestedBy?.email || null,
      now,
      applicationId,
      connection.id || null,
      connection.krGptConnectionId || null,
    ).run()

    if (Number(updated.meta?.changes || 0) > 0) {
      const row = await env.GPT_USAGE_DB.prepare(`
        SELECT
          id,
          kr_gpt_connection_id AS krGptConnectionId,
          connection_type AS connection,
          provider,
          llm_model AS model,
          credential_name AS credentialName,
          config1,
          config2,
          config3,
          state,
          gpt_code AS gptCode,
          is_default AS isDefault
        FROM gpt_model_connection
        WHERE application_id = ?
          AND (
            id = ?
            OR kr_gpt_connection_id = ?
          )
        LIMIT 1
      `).bind(applicationId, connection.id || null, connection.krGptConnectionId || null).first<JsonObject>()
      if (row) return { connection: modelConnectionRow(row) }
    }
    // Changed from the old Worker: an explicit row id that matches nothing is a stale edit, not a new connection.
    if (connection.id) throw new Error('MODEL_CONNECTION_NOT_FOUND')
  }

  const id = `gptmc_${crypto.randomUUID()}`
  const krGptConnectionId = connection.krGptConnectionId?.trim().slice(0, 96) || generateKrGptConnectionId(connection)
  // Repository patch 86: a seven-character code, tried again (up to eight times) on the rare clash of the code index.
  for (let attempt = 1; ; attempt += 1) {
    try {
      await env.GPT_USAGE_DB.prepare(`
        INSERT INTO gpt_model_connection (
          id, kr_gpt_connection_id, gpt_code, application_id, connection_type, provider, llm_model,
          credential_name, config1, config2, config3, state,
          created_by_user_id, created_by_email, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'unconfigured', ?, ?, ?)
      `).bind(
        id,
        krGptConnectionId,
        generateGptCode(),
        applicationId,
        connection.connection,
        provider,
        model,
        credentialName,
        nullableConfigValue(connection.config1),
        nullableConfigValue(connection.config2),
        nullableConfigValue(connection.config3),
        command.requestedBy?.userId || null,
        command.requestedBy?.email || null,
        now,
      ).run()
      break
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      if (attempt >= 8 || !message.includes('gpt_code')) throw error
    }
  }
  const row = await env.GPT_USAGE_DB.prepare(`
    SELECT
      id,
      kr_gpt_connection_id AS krGptConnectionId,
      connection_type AS connection,
      provider,
      llm_model AS model,
      credential_name AS credentialName,
      config1,
      config2,
      config3,
      state,
      gpt_code AS gptCode,
      is_default AS isDefault
    FROM gpt_model_connection
    WHERE application_id = ? AND kr_gpt_connection_id = ?
    LIMIT 1
  `).bind(applicationId, krGptConnectionId).first<JsonObject>()
  return { connection: row ? modelConnectionRow(row) : { id, krGptConnectionId, connection: connection.connection, provider, model, credentialName, config1: nullableConfigValue(connection.config1), config2: nullableConfigValue(connection.config2), config3: nullableConfigValue(connection.config3), state: 'unconfigured', enabled: true } }
}

/**
 * Makes the named connection the firm's default model, or clears it (repository patch 86). Setting it clears the
 * earlier default in the same batch (D1 runs a batch as one transaction; the partial unique index allows one default
 * per application). Answers the connection and the earlier default's code, if another one was the default.
 */
async function setDefaultConnection(command: GptWorkerCommand, env: GptWorkerEnv): Promise<JsonObject> {
  const applicationId = command.applicationId || env.GPT_APPLICATION_ID || DEFAULT_APPLICATION_ID
  const connectionId = command.model?.krGptConnectionId
  if (!connectionId) throw new Error('VALIDATION_KR_GPT_CONNECTION_ID_REQUIRED')
  const db = env.GPT_USAGE_DB
  const target = await db.prepare('SELECT id FROM gpt_model_connection WHERE application_id = ? AND kr_gpt_connection_id = ? LIMIT 1').bind(applicationId, connectionId).first<JsonObject>()
  if (!target) throw new Error('MODEL_CONNECTION_NOT_FOUND')
  const earlier = await db.prepare('SELECT id, gpt_code AS gptCode FROM gpt_model_connection WHERE application_id = ? AND is_default = 1 LIMIT 1').bind(applicationId).first<JsonObject>()
  const now = new Date().toISOString()
  const who = [command.requestedBy?.userId || null, command.requestedBy?.email || null] as const
  if (command.isDefault === false) {
    await db.prepare('UPDATE gpt_model_connection SET is_default = 0, updated_by_user_id = ?, updated_by_email = ?, updated_at = ? WHERE id = ? AND is_default = 1').bind(...who, now, target.id).run()
  } else {
    await db.batch([
      db.prepare('UPDATE gpt_model_connection SET is_default = 0, updated_by_user_id = ?, updated_by_email = ?, updated_at = ? WHERE application_id = ? AND is_default = 1 AND id <> ?').bind(...who, now, applicationId, target.id),
      db.prepare('UPDATE gpt_model_connection SET is_default = 1, updated_by_user_id = ?, updated_by_email = ?, updated_at = ? WHERE id = ?').bind(...who, now, target.id),
    ])
  }
  const row = await db.prepare(`
    SELECT
      id,
      kr_gpt_connection_id AS krGptConnectionId,
      connection_type AS connection,
      provider,
      llm_model AS model,
      credential_name AS credentialName,
      config1,
      config2,
      config3,
      state,
      gpt_code AS gptCode,
      is_default AS isDefault
    FROM gpt_model_connection
    WHERE id = ?
    LIMIT 1
  `).bind(target.id).first<JsonObject>()
  const previousDefaultCode = earlier && earlier.id !== target.id && command.isDefault !== false && typeof earlier.gptCode === 'string' ? earlier.gptCode : null
  return { connection: row ? modelConnectionRow(row) : null, previousDefaultCode }
}

/** Deletes one model connection and its matching credential records. */
async function deleteModelConnection(command: GptWorkerCommand, env: GptWorkerEnv): Promise<JsonObject> {
  const connection = command.modelConnection
  if (!connection) throw new Error('VALIDATION_MODEL_CONNECTION_REQUIRED')
  const applicationId = command.applicationId || env.GPT_APPLICATION_ID || DEFAULT_APPLICATION_ID
  const provider = connection.provider.trim().slice(0, 160)
  const model = connection.model.trim().slice(0, 160)
  const deleted = await env.GPT_USAGE_DB.prepare(`
    DELETE FROM gpt_model_connection
    WHERE application_id = ?
      AND (
        id = ?
        OR kr_gpt_connection_id = ?
        OR (? IS NULL AND ? IS NULL AND connection_type = ? AND provider = ? AND llm_model = ?)
      )
  `).bind(applicationId, connection.id || null, connection.krGptConnectionId || null, connection.id || null, connection.krGptConnectionId || null, connection.connection, provider, model).run()
  const credentialProvider = connection.connection === 'gemini' ? 'gemini' : connection.connection === 'openai' ? 'openai' : 'cloudflare-ai-gateway'
  const remaining = await env.GPT_USAGE_DB.prepare('SELECT 1 AS present FROM gpt_model_connection WHERE connection_type = ? AND llm_model = ? LIMIT 1').bind(connection.connection, model).first()
  if (!remaining) await env.GPT_USAGE_DB.prepare('DELETE FROM gpt_llm_credential WHERE provider = ? AND llm_model = ?').bind(credentialProvider, model).run()
  return { deleted: Number(deleted.meta?.changes || 0) > 0, provider, model }
}

/** Builds an aggregate usage report for the Homebase reporting panel. */
async function reportUsage(command: GptWorkerCommand, env: GptWorkerEnv): Promise<JsonObject> {
  const limit = Math.min(Math.max(Math.round(command.limit || 50), 1), 200)
  const applicationId = command.applicationId || env.GPT_APPLICATION_ID || DEFAULT_APPLICATION_ID
  const rowsResult = await env.GPT_USAGE_DB.prepare(`
    SELECT
      model_provider AS modelProvider,
      model_name AS modelName,
      kr_gpt_connection_id AS krGptConnectionId,
      COUNT(*) AS requestCount,
      SUM(input_tokens) AS inputTokens,
      SUM(cached_tokens) AS cachedTokens,
      SUM(output_tokens) AS outputTokens,
      SUM(total_tokens) AS totalTokens,
      SUM(total_cost) AS totalCost,
      MAX(requested_at) AS lastRequestedAt
    FROM gpt_usage
    WHERE application_id = ?
    GROUP BY model_provider, model_name, kr_gpt_connection_id
    ORDER BY lastRequestedAt DESC
    LIMIT ?
  `).bind(applicationId, limit).all()
  const rows = (rowsResult.results || []) as Array<JsonObject>
  const totals = rows.reduce<{ requestCount: number; inputTokens: number; cachedTokens: number; outputTokens: number; totalTokens: number; totalCost: number }>((summary, row) => ({
    requestCount: summary.requestCount + nonNegativeInteger(row.requestCount),
    inputTokens: summary.inputTokens + nonNegativeInteger(row.inputTokens),
    cachedTokens: summary.cachedTokens + nonNegativeInteger(row.cachedTokens),
    outputTokens: summary.outputTokens + nonNegativeInteger(row.outputTokens),
    totalTokens: summary.totalTokens + nonNegativeInteger(row.totalTokens),
    totalCost: summary.totalCost + Number(row.totalCost || 0),
  }), { requestCount: 0, inputTokens: 0, cachedTokens: 0, outputTokens: 0, totalTokens: 0, totalCost: 0 })
  const credentialResult = await env.GPT_USAGE_DB.prepare(`
    SELECT
      provider,
      llm_model AS llmModel,
      credential,
      CASE WHEN length(trim("key")) > 0 THEN 1 ELSE 0 END AS hasKey,
      is_key_encrypted AS isKeyEncrypted,
      CASE
        WHEN is_key_encrypted = 0 THEN 'plain'
        WHEN instr("key", '"alg":"A256GCM"') > 0 THEN 'current'
        ELSE 'legacy'
      END AS keyFormat,
      config1,
      config2,
      config3
    FROM gpt_llm_credential
    ORDER BY provider, llm_model, credential
  `).all()
  const credentials = (credentialResult.results || []).map((row) => ({
    provider: row.provider,
    llmModel: row.llmModel,
    credential: row.credential,
    hasKey: row.hasKey === 1,
    isKeyEncrypted: row.isKeyEncrypted === 1,
    // Added Nov 12, 2026: 'current' (sealed by this Worker), 'legacy' (old RSA form; save the key again) or 'plain'.
    keyFormat: row.keyFormat === 'current' || row.keyFormat === 'legacy' ? row.keyFormat : 'plain',
    config1: typeof row.config1 === 'string' ? row.config1 : null,
    config2: typeof row.config2 === 'string' ? row.config2 : null,
    config3: typeof row.config3 === 'string' ? row.config3 : null,
  }))
  // Repository patch 87: each connection with its own saved settings (migration GPT005); before it, without them.
  const connectionSelect = (settingsColumn: string) => `
    SELECT
      id,
      kr_gpt_connection_id AS krGptConnectionId,
      connection_type AS connection,
      provider,
      llm_model AS model,
      credential_name AS credentialName,
      config1,
      config2,
      config3,
      state,
      gpt_code AS gptCode,
      is_default AS isDefault${settingsColumn}
    FROM gpt_model_connection
    WHERE application_id = ?
    ORDER BY provider, llm_model
  `
  let connectionsResult: D1Result
  try {
    connectionsResult = await env.GPT_USAGE_DB.prepare(connectionSelect(',\n      settings_json AS settingsJson')).bind(applicationId).all()
  } catch (error) {
    if (!isMissingColumn(error)) throw error
    connectionsResult = await env.GPT_USAGE_DB.prepare(connectionSelect('')).bind(applicationId).all()
  }
  const connections = (connectionsResult.results || []).map((row) => modelConnectionRow(row as JsonObject))
  return { applicationId, rows, totals, credentials, connections }
}

// ---------------------------------------------------------------------------------------------------------------------
// How a request ended (repository patch 158; plan docs/23_GPT_Failure_Tracking_Plan.md, stage G1; the requester,
// Dec 10, 2026): the expected schema, one retry, the outcome on the usage row, failed replies kept 7 days, the report.
// ---------------------------------------------------------------------------------------------------------------------

/** The JSON object in a reply: the whole text, a fenced block, or the part from the first `{` to the last `}` (the API's own rule). */
function replyJson(text: string): { value: unknown; ok: boolean } {
  const trimmed = text.trim()
  const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed)
  const candidates = [fenced?.[1] ?? trimmed]
  const start = trimmed.indexOf('{')
  const end = trimmed.lastIndexOf('}')
  if (start >= 0 && end > start) candidates.push(trimmed.slice(start, end + 1))
  for (const candidate of candidates) {
    try {
      return { value: JSON.parse(candidate), ok: true }
    } catch {
      // Try the next form.
    }
  }
  return { value: undefined, ok: false }
}

/** A value's JSON type in schema words (`integer` for whole numbers). */
function jsonTypeOf(value: unknown): string {
  if (value === null) return 'null'
  if (Array.isArray(value)) return 'array'
  if (typeof value === 'number') return Number.isInteger(value) ? 'integer' : 'number'
  return typeof value
}

/** A short safe picture of a value for a mismatch (`"abc…"`, `array(4)`, `object`), never more than 40 characters. */
function foundOf(value: unknown): string {
  if (value === undefined) return 'nothing'
  if (typeof value === 'string') return JSON.stringify(value.length > 30 ? `${value.slice(0, 30)}…` : value)
  if (Array.isArray(value)) return `array(${value.length})`
  if (isRecord(value)) return 'object'
  return String(value).slice(0, 40)
}

/**
 * Checks a value against the JSON Schema subset the features use: `type` (one or a list), `properties`, `required`,
 * `items`, `enum`, `maxItems` and `maxLength`. A missing required field, or a wrong type where the field is required
 * (or on the way to one), is fatal: the API could not use the reply. Everything else (an optional field of the wrong
 * type, a word off the list, too many items, text too long) is recorded but not fatal, because the API's readers
 * correct or drop those (for example a mention kind off the list reads as person).
 */
function checkAgainstSchema(value: unknown, schema: JsonObject, path = '$', required = true, out: SchemaMismatch[] = []): SchemaMismatch[] {
  if (out.length >= 40) return out
  const types = Array.isArray(schema.type) ? schema.type.map(String) : typeof schema.type === 'string' ? [schema.type] : []
  if (types.length) {
    const actual = jsonTypeOf(value)
    const fits = types.includes(actual) || (actual === 'integer' && types.includes('number'))
    if (!fits) {
      out.push({ path, problem: 'type', expected: types.join(' or '), found: actual === 'undefined' ? 'nothing' : `${actual} ${foundOf(value)}`, fatal: required })
      return out
    }
  }
  if (Array.isArray(schema.enum) && !schema.enum.some((choice) => choice === value)) {
    out.push({ path, problem: 'enum', expected: schema.enum.map((choice) => JSON.stringify(choice)).join(', ').slice(0, 120), found: foundOf(value), fatal: false })
  }
  if (typeof value === 'string' && typeof schema.maxLength === 'number' && value.length > schema.maxLength) {
    out.push({ path, problem: 'too_long', expected: `at most ${schema.maxLength} characters`, found: `${value.length} characters`, fatal: false })
  }
  if (Array.isArray(value)) {
    if (typeof schema.maxItems === 'number' && value.length > schema.maxItems) out.push({ path, problem: 'too_many', expected: `at most ${schema.maxItems}`, found: `${value.length}`, fatal: false })
    if (isRecord(schema.items)) value.slice(0, 20).forEach((item, index) => checkAgainstSchema(item, schema.items as JsonObject, `${path}[${index}]`, false, out))
  }
  if (isRecord(value) && isRecord(schema.properties)) {
    const requiredKeys = Array.isArray(schema.required) ? schema.required.map(String) : []
    for (const key of requiredKeys) {
      if (!(key in value)) out.push({ path: `${path}.${key}`, problem: 'missing', expected: describeSchemaType(schema.properties[key]), found: 'nothing', fatal: required })
    }
    for (const [key, child] of Object.entries(schema.properties)) {
      if (!(key in value) || !isRecord(child)) continue
      checkAgainstSchema(value[key], child, `${path}.${key}`, required && requiredKeys.includes(key), out)
    }
  }
  return out
}

/** A schema's type in a few words, for a missing field (`string`, `array`). */
function describeSchemaType(schema: unknown): string {
  if (!isRecord(schema)) return 'a value'
  return Array.isArray(schema.type) ? schema.type.join(' or ') : typeof schema.type === 'string' ? schema.type : 'a value'
}

/** Reads one attempt's reply: its outcome and, against a schema, what did not match. */
function judgeReply(result: GptProviderResult, expect: GptExpectedReply | null): { outcome: GptOutcome; mismatches: SchemaMismatch[] } {
  const cutOff = isCutOffReason(result.finishReason)
  if (!result.text.trim()) return { outcome: cutOff ? 'cut_off' : 'empty', mismatches: [] }
  if (!expect) return { outcome: 'success', mismatches: [] }
  const parsed = replyJson(result.text)
  if (!parsed.ok) return { outcome: cutOff ? 'cut_off' : 'not_json', mismatches: [] }
  const mismatches = checkAgainstSchema(parsed.value, expect.schema)
  if (mismatches.some((mismatch) => mismatch.fatal)) return { outcome: cutOff ? 'cut_off' : 'schema_mismatch', mismatches }
  return { outcome: 'success', mismatches }
}

/** The facts kept in `outcome_detail` about a reply's text: never the text itself. */
function replyShape(text: string): JsonObject {
  const trimmed = text.trim()
  return {
    replyChars: text.length,
    startsWithBrace: trimmed.startsWith('{'),
    codeFence: trimmed.startsWith('```'),
  }
}

/** A failed provider call as an attempt: the outcome (`timeout` for the deadline, else `provider_error`) and its code. */
function failedAttempt(error: unknown, structured: GenerateAttempt['structured'], maxOutputTokens: number, startedAt: number): GenerateAttempt {
  const code = error instanceof Error && /^[A-Z][A-Z0-9_]{1,80}$/.test(error.message) ? error.message : 'GPT_PROVIDER_REQUEST_FAILED'
  return { outcome: code === 'PROVIDER_TIMEOUT' ? 'timeout' : 'provider_error', finishReason: null, outputTokens: 0, thoughtsTokens: 0, maxOutputTokens, replyChars: 0, structured, latencyMs: Date.now() - startedAt, code }
}

/** True for a provider refusal that may be the structured-output request itself (a 400, or the binding's failure). */
function mayBeStructuredRefusal(error: unknown): boolean {
  return error instanceof ProviderFailure && (error.message === 'PROVIDER_HTTP_400' || error.message === 'PROVIDER_HTTP_422' || error.message === 'PROVIDER_AI_BINDING_FAILED')
}

/**
 * Runs a GENERATE request (repository patch 158):
 *  1. The provider is asked with structured output when the request names an expected reply. A refusal that may be
 *     the schema itself (HTTP 400 or 422, or the binding failing) is tried once more without it.
 *  2. The reply is judged (`judgeReply`): success, cut_off, empty, not_json or schema_mismatch.
 *  3. A reply that is not usable is tried once more when `retry` is not false and at least half the caller's deadline
 *     is left; after a cut-off reply the output limit is doubled (at most 16,384).
 *  4. One usage row records both tries: their tokens and cost added, the last outcome, and each try in `outcome_detail`.
 *     A provider failure now writes a row too (outcome `provider_error` or `timeout`) before its code is answered.
 *  5. A failed request's reply and messages are kept 7 days (`keepFailedReply`).
 * The last reply's text is always answered, so the API's own reader decides whether it can use it.
 */
async function runGenerate(command: GptWorkerCommand, env: GptWorkerEnv): Promise<JsonObject> {
  const expect = command.expect ?? null
  const deadlineMs = command.deadlineMs ?? DEFAULT_DEADLINE_MS
  const started = Date.now()
  const attempts: GenerateAttempt[] = []
  let structured: GenerateAttempt['structured'] = expect ? 'on' : 'off'
  let maxOutputTokens = normalizeSettings(command.settings).maxOutputTokens
  let shapeRetried = false
  let last: GptProviderResult | null = null
  let lastMismatches: SchemaMismatch[] = []
  let lastError: unknown = null
  const total: GptUsageCounters = { inputTokens: 0, cachedTokens: 0, outputTokens: 0, totalTokens: 0 }

  for (let round = 0; round < 3; round += 1) {
    const attemptStarted = Date.now()
    const remaining = deadlineMs - (attemptStarted - started) - 500
    const call: ProviderCall = { structured: structured === 'on' ? expect : null, ...(remaining > 0 ? { signal: AbortSignal.timeout(remaining) } : {}) }
    const attemptCommand: GptWorkerCommand = { ...command, settings: { ...(command.settings ?? {}), maxOutputTokens } }
    try {
      const result = await executeProvider(attemptCommand, env, call)
      lastError = null
      last = result
      total.inputTokens += result.usage.inputTokens
      total.cachedTokens += result.usage.cachedTokens
      total.outputTokens += result.usage.outputTokens
      total.totalTokens += result.usage.totalTokens
      const judged = judgeReply(result, expect)
      lastMismatches = judged.mismatches
      attempts.push({ outcome: judged.outcome, finishReason: result.finishReason ?? null, outputTokens: result.usage.outputTokens, thoughtsTokens: result.thoughtsTokens ?? 0, maxOutputTokens, replyChars: result.text.length, structured, latencyMs: result.latencyMs })
      const timeLeft = deadlineMs - (Date.now() - started) >= deadlineMs / 2
      if (judged.outcome === 'success' || !RETRY_OUTCOMES.includes(judged.outcome) || shapeRetried || command.retry === false || !timeLeft) break
      shapeRetried = true
      if (judged.outcome === 'cut_off') maxOutputTokens = Math.min(RETRY_MAX_OUTPUT_TOKENS, maxOutputTokens * 2)
    } catch (error) {
      lastError = error
      attempts.push(failedAttempt(error, structured, maxOutputTokens, attemptStarted))
      // A refusal of the structured-output request itself: once more without it (a refused call costs nothing).
      if (structured === 'on' && mayBeStructuredRefusal(error)) {
        structured = 'refused'
        continue
      }
      break
    }
  }

  const lastAttempt = attempts[attempts.length - 1]!
  const outcome = lastAttempt.outcome
  const detail: JsonObject = {
    attempts,
    ...(expect ? { schema: expect.name } : {}),
    ...(last ? replyShape(last.text) : {}),
    mismatches: lastMismatches.slice(0, 20),
  }
  const base: GptProviderResult = last
    ? { ...last, usage: total }
    : { text: '', usage: total, provider: command.model!.provider, model: command.model!.model, latencyMs: Date.now() - started, route: 'direct', gatewayId: null }
  const usageRecord = await writeUsageRecord(command, { ...base, latencyMs: Date.now() - started }, env, { status: outcome, detail })
  if (outcome !== 'success') {
    await keepFailedReply(env, command, {
      outcome,
      replyText: last?.text ?? '',
      mismatches: lastMismatches,
      refusal: lastError ? { code: lastAttempt.code ?? 'GPT_PROVIDER_REQUEST_FAILED', reason: lastError instanceof ProviderFailure ? lastError.detail : null } : null,
    })
  }
  // A provider that failed on the last try: its code is answered as before (the row and the kept messages are saved).
  if (lastError) throw lastError
  return {
    text: last!.text,
    provider: last!.provider,
    model: last!.model,
    latencyMs: Date.now() - started,
    route: last!.route,
    gatewayId: last!.gatewayId,
    usage: total,
    cost: { input: usageRecord.inputCost, cached: usageRecord.cachedCost, output: usageRecord.outputCost, total: usageRecord.totalCost },
    outcome,
    attempts: attempts.length,
    finishReason: last!.finishReason ?? null,
    mismatches: lastMismatches.slice(0, 20),
  }
}

/** The messages sent, cut to fit the kept limit (each message's text cut in turn, the longest first). */
function keptMessages(messages: GptChatMessage[] | undefined): GptChatMessage[] {
  const list = (messages ?? []).map((message) => ({ role: message.role, content: message.content }))
  let total = list.reduce((sum, message) => sum + message.content.length, 0)
  while (total > FAILED_SENT_MAX_CHARS) {
    const longest = list.reduce((best, message) => (message.content.length > best.content.length ? message : best), list[0]!)
    const cut = Math.min(longest.content.length - 200, total - FAILED_SENT_MAX_CHARS)
    if (cut <= 0) break
    longest.content = `${longest.content.slice(0, longest.content.length - cut)}… [cut: ${cut} characters not kept]`
    total -= cut
  }
  return list
}

/**
 * Keeps a failed request's reply, messages and schema for 7 days (migration GPT006), then deletes what is older than 7
 * days, and all but the newest 500. Before the migration (no table) it logs and keeps nothing; it never fails the request.
 */
async function keepFailedReply(
  env: GptWorkerEnv,
  command: GptWorkerCommand,
  failed: { outcome: GptOutcome; replyText: string; mismatches: SchemaMismatch[]; refusal: { code: string; reason?: string | null } | null },
): Promise<void> {
  const now = new Date()
  const expires = new Date(now.getTime() + FAILED_REPLY_KEEP_DAYS * 86_400_000)
  try {
    await env.GPT_USAGE_DB.batch([
      env.GPT_USAGE_DB.prepare(`
        INSERT INTO gpt_failed_reply (
          request_id, application_id, purpose, model_name, kr_gpt_connection_id, outcome,
          reply_text, sent_json, schema_json, mismatches_json, refusal_json, created_at, expires_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT (request_id) DO UPDATE SET
          outcome = excluded.outcome,
          reply_text = CASE WHEN excluded.reply_text <> '' THEN excluded.reply_text ELSE gpt_failed_reply.reply_text END,
          sent_json = CASE WHEN excluded.sent_json <> '[]' THEN excluded.sent_json ELSE gpt_failed_reply.sent_json END,
          schema_json = COALESCE(excluded.schema_json, gpt_failed_reply.schema_json),
          mismatches_json = excluded.mismatches_json,
          refusal_json = excluded.refusal_json
      `).bind(
        command.requestId,
        command.applicationId || env.GPT_APPLICATION_ID || DEFAULT_APPLICATION_ID,
        command.purpose || 'generate',
        command.model?.model || '',
        command.model?.krGptConnectionId || null,
        failed.outcome,
        failed.replyText.slice(0, FAILED_REPLY_MAX_CHARS),
        JSON.stringify(keptMessages(command.messages)),
        command.expect ? JSON.stringify(command.expect) : null,
        JSON.stringify(failed.mismatches.slice(0, 40)),
        failed.refusal ? JSON.stringify(failed.refusal) : null,
        now.toISOString(),
        expires.toISOString(),
      ),
      env.GPT_USAGE_DB.prepare('DELETE FROM gpt_failed_reply WHERE expires_at < ?').bind(now.toISOString()),
      env.GPT_USAGE_DB.prepare(`
        DELETE FROM gpt_failed_reply
        WHERE request_id NOT IN (SELECT request_id FROM gpt_failed_reply ORDER BY created_at DESC LIMIT ${FAILED_REPLY_MAX_ROWS})
      `),
    ])
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    console.error(JSON.stringify({ area: 'GPT_MODELS_WORKER', requestId: command.requestId, failedReply: /no such table/i.test(message) ? 'table_missing' : 'not_kept', message: message.slice(0, 200) }))
  }
}

/**
 * REPORT_OUTCOME (repository patch 158): the API refused a reply this Worker found usable (Tidy's token check, for
 * example). The usage row of that request becomes `refused`, with the API's code and reason in `outcome_detail`, and
 * the reply and messages the API sends back are kept 7 days. Answers whether a usage row was found.
 */
async function reportOutcome(command: GptWorkerCommand, env: GptWorkerEnv): Promise<JsonObject> {
  const refusal = { code: command.refusal!.code, reason: command.refusal!.reason ?? null }
  let updated = 0
  let row: JsonObject | null = null
  try {
    row = await env.GPT_USAGE_DB.prepare('SELECT request_kind AS purpose, model_name AS modelName, kr_gpt_connection_id AS connectionId, outcome_detail AS detail FROM gpt_usage WHERE request_id = ? LIMIT 1').bind(command.requestId).first<JsonObject>()
    if (row) {
      let detail: JsonObject = {}
      try {
        const parsed: unknown = typeof row.detail === 'string' ? JSON.parse(row.detail) : null
        if (isRecord(parsed)) detail = parsed
      } catch {
        detail = {}
      }
      const result = await env.GPT_USAGE_DB.prepare("UPDATE gpt_usage SET response_status = 'refused', outcome_detail = ? WHERE request_id = ?").bind(JSON.stringify({ ...detail, refusal }), command.requestId).run()
      updated = Number(result.meta?.changes ?? 0)
    }
  } catch (error) {
    if (!isMissingColumn(error)) throw error
    const result = await env.GPT_USAGE_DB.prepare("UPDATE gpt_usage SET response_status = 'refused' WHERE request_id = ?").bind(command.requestId).run()
    updated = Number(result.meta?.changes ?? 0)
  }
  const kept: GptWorkerCommand = {
    ...command,
    purpose: typeof row?.purpose === 'string' ? row.purpose : command.purpose,
    model: command.model ?? { provider: 'gemini', model: typeof row?.modelName === 'string' ? row.modelName : '', ...(typeof row?.connectionId === 'string' ? { krGptConnectionId: row.connectionId } : {}) },
  }
  await keepFailedReply(env, kept, { outcome: 'refused', replyText: command.replyText ?? '', mismatches: [], refusal })
  return { updated: updated > 0 }
}

/**
 * REPORT_OUTCOMES (repository patch 158): the last 1 to 7 days of GENERATE requests (readiness checks left out), per
 * model connection: requests, each outcome's count, and the tokens and cost spent on failures; and the 100 newest
 * failures with their detail and whether their reply is still kept. Optionally one connection only.
 */
async function reportOutcomes(command: GptWorkerCommand, env: GptWorkerEnv): Promise<JsonObject> {
  const days = Math.min(Math.max(Math.round(command.days || FAILED_REPLY_KEEP_DAYS), 1), FAILED_REPLY_KEEP_DAYS)
  const applicationId = command.applicationId || env.GPT_APPLICATION_ID || DEFAULT_APPLICATION_ID
  const since = new Date(Date.now() - days * 86_400_000).toISOString()
  const connectionId = typeof command.connectionId === 'string' && command.connectionId.trim() ? command.connectionId.trim() : null
  const grouped = await env.GPT_USAGE_DB.prepare(`
    SELECT
      kr_gpt_connection_id AS connectionId,
      model_provider AS modelProvider,
      model_name AS modelName,
      response_status AS outcome,
      COUNT(*) AS requests,
      SUM(total_tokens) AS totalTokens,
      SUM(total_cost) AS totalCost,
      MAX(requested_at) AS lastAt
    FROM gpt_usage
    WHERE application_id = ? AND requested_at >= ? AND request_kind <> 'readiness'
      AND (? IS NULL OR kr_gpt_connection_id = ?)
    GROUP BY kr_gpt_connection_id, model_provider, model_name, response_status
  `).bind(applicationId, since, connectionId, connectionId).all<JsonObject>()
  const models = new Map<string, JsonObject & { byOutcome: Record<string, number> }>()
  for (const row of grouped.results ?? []) {
    const key = `${row.connectionId ?? ''}|${row.modelProvider}|${row.modelName}`
    const entry = models.get(key) ?? { connectionId: row.connectionId ?? null, modelProvider: row.modelProvider, modelName: row.modelName, requests: 0, failures: 0, failedTokens: 0, failedCost: 0, totalCost: 0, lastFailureAt: null, byOutcome: {} }
    const count = nonNegativeInteger(row.requests)
    const outcome = String(row.outcome || 'success')
    const failed = outcome !== 'success'
    entry.requests = Number(entry.requests) + count
    entry.byOutcome[outcome] = (entry.byOutcome[outcome] ?? 0) + count
    entry.totalCost = Number(entry.totalCost) + Number(row.totalCost || 0)
    if (failed) {
      entry.failures = Number(entry.failures) + count
      entry.failedTokens = Number(entry.failedTokens) + nonNegativeInteger(row.totalTokens)
      entry.failedCost = Number(entry.failedCost) + Number(row.totalCost || 0)
      if (!entry.lastFailureAt || String(row.lastAt) > String(entry.lastFailureAt)) entry.lastFailureAt = row.lastAt ?? null
    }
    models.set(key, entry)
  }
  let failures: JsonObject[] = []
  const failureQuery = (withDetail: boolean, withKept: boolean) => `
    SELECT
      u.request_id AS requestId,
      u.requested_at AS requestedAt,
      u.request_kind AS purpose,
      u.model_provider AS modelProvider,
      u.model_name AS modelName,
      u.kr_gpt_connection_id AS connectionId,
      u.response_status AS outcome,
      u.total_tokens AS totalTokens,
      u.total_cost AS totalCost,
      u.requested_by_email AS requestedByEmail,
      ${withDetail ? 'u.outcome_detail' : 'NULL'} AS detail,
      ${withKept ? `EXISTS (SELECT 1 FROM gpt_failed_reply f WHERE f.request_id = u.request_id AND f.expires_at >= ?)` : '0'} AS kept
    FROM gpt_usage u
    WHERE u.application_id = ? AND u.requested_at >= ? AND u.request_kind <> 'readiness' AND u.response_status <> 'success'
      AND (? IS NULL OR u.kr_gpt_connection_id = ?)
    ORDER BY u.requested_at DESC
    LIMIT 100
  `
  const now = new Date().toISOString()
  try {
    failures = (await env.GPT_USAGE_DB.prepare(failureQuery(true, true)).bind(now, applicationId, since, connectionId, connectionId).all<JsonObject>()).results ?? []
  } catch (error) {
    // Before migration GPT006: no detail column and no kept replies.
    const message = error instanceof Error ? error.message : String(error)
    if (!isMissingColumn(error) && !/no such table/i.test(message)) throw error
    failures = (await env.GPT_USAGE_DB.prepare(failureQuery(false, false)).bind(applicationId, since, connectionId, connectionId).all<JsonObject>()).results ?? []
  }
  return {
    days,
    since,
    keepDays: FAILED_REPLY_KEEP_DAYS,
    models: [...models.values()].sort((a, b) => Number(b.failures) - Number(a.failures) || String(a.modelName).localeCompare(String(b.modelName))),
    failures: failures.map((row) => {
      let detail: unknown = null
      try {
        detail = typeof row.detail === 'string' ? JSON.parse(row.detail) : null
      } catch {
        detail = null
      }
      return { ...row, detail, kept: row.kept === 1 || row.kept === true, totalTokens: nonNegativeInteger(row.totalTokens), totalCost: Number(row.totalCost || 0) }
    }),
  }
}

/** READ_FAILED_REPLY (repository patch 158): one kept failed request (the reply, the messages, the schema, the mismatches), or `found: false`. */
async function readFailedReply(command: GptWorkerCommand, env: GptWorkerEnv): Promise<JsonObject> {
  let row: JsonObject | null = null
  try {
    row = await env.GPT_USAGE_DB.prepare(`
      SELECT request_id AS requestId, purpose, model_name AS modelName, kr_gpt_connection_id AS connectionId, outcome,
        reply_text AS replyText, sent_json AS sent, schema_json AS schema, mismatches_json AS mismatches, refusal_json AS refusal,
        created_at AS createdAt, expires_at AS expiresAt
      FROM gpt_failed_reply
      WHERE request_id = ? AND expires_at >= ?
      LIMIT 1
    `).bind(command.targetRequestId, new Date().toISOString()).first<JsonObject>()
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    if (!/no such table/i.test(message)) throw error
  }
  if (!row) return { found: false }
  const parse = (value: unknown, fallback: unknown) => {
    try {
      return typeof value === 'string' ? JSON.parse(value) : fallback
    } catch {
      return fallback
    }
  }
  return { found: true, reply: { ...row, sent: parse(row.sent, []), schema: parse(row.schema, null), mismatches: parse(row.mismatches, []), refusal: parse(row.refusal, null) } }
}

/** Executes an authenticated command and writes usage when a provider was called. */
async function executeCommand(given: GptWorkerCommand, env: GptWorkerEnv): Promise<JsonObject> {
  let command = given
  if (command.action === 'REPORT_USAGE') return reportUsage(command, env)
  if (command.action === 'SAVE_SETTINGS') return saveApprovedSettings(command, env)
  if (command.action === 'SAVE_CREDENTIAL') return saveLlmCredential(command, env)
  if (command.action === 'REMOVE_CREDENTIAL') return removeLlmCredential(command, env)
  if (command.action === 'SET_DEFAULT_CONNECTION') return setDefaultConnection(command, env)
  if (command.action === 'SAVE_MODEL_CONNECTION') return saveModelConnection(command, env)
  if (command.action === 'DELETE_MODEL_CONNECTION') return deleteModelConnection(command, env)

  if (command.action === 'REPORT_OUTCOME') return reportOutcome(command, env)
  if (command.action === 'REPORT_OUTCOMES') return reportOutcomes(command, env)
  if (command.action === 'READ_FAILED_REPLY') return readFailedReply(command, env)

  // GENERATE uses the approved settings saved for the model (Dec 1, 2026); READINESS uses the settings it was sent.
  // Repository patch 158: GENERATE runs through `runGenerate` (the schema check, one retry, the outcome).
  if (command.action === 'GENERATE') return runGenerate({ ...command, settings: await approvedSettingsFor(command, env) }, env)
  const providerResult = await executeProvider(command, env)
  const usageRecord = await writeUsageRecord(command, providerResult, env)
  return {
    text: providerResult.text,
    provider: providerResult.provider,
    model: providerResult.model,
    latencyMs: providerResult.latencyMs,
    route: providerResult.route,
    gatewayId: providerResult.gatewayId,
    usage: providerResult.usage,
    cost: {
      input: usageRecord.inputCost,
      cached: usageRecord.cachedCost,
      output: usageRecord.outputCost,
      total: usageRecord.totalCost,
    },
  }
}

/**
 * Turns a thrown error into a reply code. Codes made in this file (CAPITALS_AND_UNDERSCORES) pass through; anything
 * else (a database or network message) is logged here and answered with one fixed code, so no free text leaves.
 */
function safeErrorCode(error: unknown, fallback: string, requestId: string): string {
  const message = error instanceof Error ? error.message : ''
  if (/^[A-Z][A-Z0-9_]{1,80}$/.test(message)) return message
  console.error(JSON.stringify({ area: 'GPT_MODELS_WORKER', requestId, message: message.slice(0, 300) }))
  return fallback
}

/**
 * The version this Worker reports (Dec 1, 2026): the repository track (AGENTS_01, section 5), read from the root
 * package.json when Wrangler bundles the Worker, and the deployment that answers. The same shape as kr-pay-worker's
 * `meta`, which the API's `readWorkerHealth` reads.
 */
function healthMeta(env: GptWorkerEnv): JsonObject {
  return {
    worker: WORKER_NAME,
    track: 'repository',
    version: String(rootPackage.version),
    patchNum: String(rootPackage.patchNum),
    patchDate: String(rootPackage.patchDate),
    deploymentId: env.CF_VERSION_METADATA?.id ?? null,
    deployedAt: env.CF_VERSION_METADATA?.timestamp ?? null,
  }
}

/**
 * Handles Worker health, authentication, provider execution, and reporting.
 *
 * Replies: `{ ok: true, requestId, action, data }`, or `{ ok: false, error, detail? }` with 401 (wrong or missing shared
 * secret), 400 (unreadable or invalid command), 500 (the shared secret is not configured), or 200 with `ok: false`
 * and a stable code when the command itself failed (provider, credential or database).
 */
async function handleRequest(request: Request, env: GptWorkerEnv): Promise<Response> {
  const url = new URL(request.url)
  // The version and deployment (no secret needed: the Worker has no public address, and nothing secret is answered).
  if (request.method === 'GET' && url.pathname.endsWith('/health-check')) {
    return json({ ok: true, status: 'ok', version: String(rootPackage.version), worker: WORKER_NAME, schema: 'Schema_GPT_Usage_1.1', meta: healthMeta(env) })
  }
  if (request.method === 'GET' && url.pathname.endsWith('/health')) {
    return json({ ok: true, worker: 'gpt-models-worker', schema: 'Schema_GPT_Usage_1.1' })
  }
  if (request.method !== 'POST') return json({ ok: false, error: 'METHOD_NOT_ALLOWED' }, 405)

  // Shared secret from the API (service binding only; the Worker has no public address).
  const configuredSecret = env.GPT_WORKER_SHARED_SECRET?.trim()
  if (!configuredSecret) return json({ ok: false, error: 'CONFIG_MISSING_GPT_WORKER_SHARED_SECRET' }, 500)
  const bearerToken = getBearerToken(request)
  if (!bearerToken || !constantTimeEqual(bearerToken, configuredSecret)) {
    return json({ ok: false, error: 'AUTH_FAILED_GPT_WORKER_SECRET' }, 401)
  }

  let command: GptWorkerCommand
  try {
    const body: unknown = await request.json()
    if (!isRecord(body)) throw new Error('REQUEST_ENVELOPE_INVALID')
    command = body as GptWorkerCommand
    validateCommand(command)
  } catch (error) {
    return json({ ok: false, error: safeErrorCode(error, 'REQUEST_PARSE_ERROR', 'unknown') }, 400)
  }

  try {
    const data = await executeCommand(command, env)
    return json({ ok: true, requestId: command.requestId, action: command.action, data })
  } catch (error) {
    return json({ ok: false, requestId: command.requestId, action: command.action, error: safeErrorCode(error, 'GPT_PROVIDER_REQUEST_FAILED', command.requestId), ...(error instanceof ProviderFailure && error.detail ? { detail: error.detail } : {}) })
  }
}

export default {
  /** Routes health checks and authenticated GPT Gateway commands. */
  async fetch(request: Request, env: GptWorkerEnv): Promise<Response> {
    return handleRequest(request, env)
  },
}
