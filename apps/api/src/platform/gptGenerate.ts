// file: apps/api/src/platform/gptGenerate.ts
/**
 * Asking a model for text (Dec 1, 2026, API patch 67; the AI Gateway step, plan B3). The one way an application
 * feature (the billing note suggestion, Read with AI) reaches a model: it names a saved model connection from the GPT
 * Model Gateway, a purpose from `GPT_GENERATE_PURPOSES`, and the chat messages, and the GPT models Worker
 * (`workers/gpt-workers/gpt-models-worker.ts`, command `GENERATE`) calls the model, writes the usage row and returns
 * the text with its token counts and cost.
 *
 *  - The Worker uses the approved settings saved for that model on the GPT Model Gateway page (else the defaults);
 *    `maxOutputTokens` here may lower the output limit for one feature.
 *  - `metadata` is flat values only (at most 10; text up to 200 characters, numbers, true/false), kept on the usage
 *    row for later review and sent to the AI Gateway's logs: the context options, the client and matter ids. Never
 *    put prompt or note text in it.
 *  - The key is looked up by provider, model and key name. The connection's own `credentialName` goes with the request
 *    (Dec 2, 2026, API patch 74): without it the Worker looks for the name `api-key`, and a key saved under another
 *    name answers `CONFIG_MISSING_GPT_LLM_CREDENTIAL` although the readiness check, which sends the name, succeeds.
 *  - Failures are the client's two kinds (`gptWorkerClient.ts`): `GptWorkerUnavailableError` and
 *    `GptWorkerCommandError` (a stable code, for example `PROVIDER_AI_BINDING_FAILED`). A request this file refuses
 *    before sending throws `GptWorkerCommandError` too, with a `GENERATE_` code.
 *
 * Never log the messages: they hold client notes.
 */

import { GPT_GENERATE_PURPOSES, type GptChatMessage, type GptConnectionType, type GptGeneratePurpose, type GptProvider } from '@krhomebase/contracts'
import { callGptWorker, GptWorkerCommandError, type GptWorkerClientConfig } from './gptWorkerClient.ts'

/** The KR Homebase application id in the GPT usage database. */
const APPLICATION_ID = 'krhomebase'
/** The Worker's own limits, checked here first so a bad request never leaves the API. */
const LIMITS = { messages: 20, messageChars: 60_000, totalChars: 200_000, metadataEntries: 10, metadataValueChars: 200 } as const

/** The saved model connection to use (from the GPT Model Gateway report). */
export interface GptGenerateConnection {
  connection: GptConnectionType
  model: string
  krGptConnectionId: string
  /** The name its key is saved under (the connection's "Credential type"; never the key). */
  credentialName: string
}

export interface GptGenerateRequest {
  /** This API request's id, so the API, Worker and gateway logs can be matched. */
  requestId: string
  purpose: GptGeneratePurpose
  /** The feature asking, for the usage report (for example `krhomebase/workstream/billing-note`). */
  moduleName: string
  connection: GptGenerateConnection
  messages: GptChatMessage[]
  metadata?: Record<string, string | number | boolean>
  /** A lower output limit for this feature; the saved setting applies when left out. */
  maxOutputTokens?: number
  requestedBy?: { userId?: string; email?: string }
}

export interface GptGenerateResult {
  text: string
  provider: string
  model: string
  latencyMs: number
  /** How the request went: `direct`, `gateway-endpoint`, `ai-binding` or `ai-binding-gateway`. */
  route: string
  /** The AI Gateway that carried it, when one did. */
  gatewayId: string | null
  usage: { inputTokens: number; cachedTokens: number; outputTokens: number; totalTokens: number }
  cost: { input: number; cached: number; output: number; total: number }
}

/** The Worker's provider adapter for a connection type, or null for one it cannot call (Anthropic-Claude, Other). */
export function gptProviderOf(connection: GptConnectionType): GptProvider | null {
  return connection === 'gemini' || connection === 'openai' || connection === 'cloudflare-ai-gateway' ? connection : null
}

/** The first problem with a request, as a stable code, or null when it may be sent. */
export function generateRequestProblem(request: GptGenerateRequest): string | null {
  if (!(GPT_GENERATE_PURPOSES as readonly string[]).includes(request.purpose)) return 'GENERATE_PURPOSE_NOT_ALLOWED'
  if (!gptProviderOf(request.connection.connection)) return 'GENERATE_CONNECTION_NOT_USABLE'
  if (!request.connection.model.trim() || !request.connection.krGptConnectionId.trim()) return 'GENERATE_CONNECTION_NOT_USABLE'
  const { messages } = request
  if (messages.length < 1 || messages.length > LIMITS.messages) return 'GENERATE_MESSAGES_REQUIRED'
  if (!messages.some((message) => message.role === 'user')) return 'GENERATE_USER_MESSAGE_REQUIRED'
  if (messages.some((message) => !message.content.trim() || message.content.length > LIMITS.messageChars)) return 'GENERATE_MESSAGE_CONTENT_INVALID'
  if (messages.reduce((total, message) => total + message.content.length, 0) > LIMITS.totalChars) return 'GENERATE_MESSAGES_TOO_LONG'
  const entries = Object.entries(request.metadata ?? {})
  if (entries.length > LIMITS.metadataEntries) return 'GENERATE_METADATA_TOO_MANY'
  for (const [key, value] of entries) {
    if (!/^[a-zA-Z][a-zA-Z0-9_]{0,40}$/.test(key)) return 'GENERATE_METADATA_KEY_INVALID'
    if (typeof value === 'string' && value.length > LIMITS.metadataValueChars) return 'GENERATE_METADATA_VALUE_INVALID'
    if (typeof value === 'number' && !Number.isFinite(value)) return 'GENERATE_METADATA_VALUE_INVALID'
  }
  return null
}

const count = (value: unknown): number => (typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0)
const record = (value: unknown): Record<string, unknown> => (value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {})

/**
 * Sends one GENERATE command and returns the model's text.
 *
 * @param config - The binding and secret (`gptWorkerConfigFrom`), or a test's fake Worker.
 * @param request - The connection, purpose, messages and metadata (see the file comment).
 * @returns The text, the route, the token counts and the cost.
 * @throws GptWorkerCommandError for a request refused here or by the Worker; GptWorkerUnavailableError when the Worker cannot be used.
 */
export async function generateGptText(config: GptWorkerClientConfig, request: GptGenerateRequest): Promise<GptGenerateResult> {
  const problem = generateRequestProblem(request)
  if (problem) throw new GptWorkerCommandError(problem)
  const provider = gptProviderOf(request.connection.connection)!
  const reply = await callGptWorker(config, {
    requestId: request.requestId,
    action: 'GENERATE',
    moduleName: request.moduleName,
    applicationId: APPLICATION_ID,
    model: { provider, model: request.connection.model, krGptConnectionId: request.connection.krGptConnectionId },
    // Only the name: Config 1 to 3 are left out so the Worker uses the saved connection's own.
    credential: { provider, llmModel: request.connection.model, credential: request.connection.credentialName.trim() || 'api-key' },
    ...(request.maxOutputTokens ? { settings: { maxOutputTokens: request.maxOutputTokens } } : {}),
    purpose: request.purpose,
    messages: request.messages.map((message) => ({ role: message.role, content: message.content })),
    ...(request.metadata ? { metadata: request.metadata } : {}),
    ...(request.requestedBy ? { requestedBy: request.requestedBy } : {}),
  })
  const usage = record(reply.usage)
  const cost = record(reply.cost)
  return {
    text: typeof reply.text === 'string' ? reply.text : '',
    provider: typeof reply.provider === 'string' ? reply.provider : provider,
    model: typeof reply.model === 'string' ? reply.model : request.connection.model,
    latencyMs: count(reply.latencyMs),
    route: typeof reply.route === 'string' ? reply.route : 'direct',
    gatewayId: typeof reply.gatewayId === 'string' ? reply.gatewayId : null,
    usage: { inputTokens: count(usage.inputTokens), cachedTokens: count(usage.cachedTokens), outputTokens: count(usage.outputTokens), totalTokens: count(usage.totalTokens) },
    cost: { input: count(cost.input), cached: count(cost.cached), output: count(cost.output), total: count(cost.total) },
  }
}
