// file: apps/ai-connector/src/forward.ts
/**
 * How the AI connector reaches the API (repository patch 159, API patch 135; plan `docs/24_AI_Connector_Plan.md`).
 * Every call the AI makes, through MCP or a ChatGPT Action, ends here: one request to `krhomebase-api` through the `API`
 * service binding, with only the AI key (`authorization`), the caller's address, a request id, what called (`x-kr-ai-app`), a
 * downloaded skill's version and `x-kr-gateway: ai-connector`. The API checks the key, that its owner is signed in to KR Homebase, and every limit;
 * this Worker checks none of them. Cookies never pass either way.
 *
 * Never log the key, the note or the reply here.
 */

import { AI_APP_HEADER, AI_CONNECTOR_GATEWAY, AI_SKILL_VERSION_HEADER, aiSkillVersionOf, TOOL_GATEWAY_HEADER, type AiKeyApp } from '@krhomebase/contracts'

/** The part of Cloudflare's rate-limiting binding this Worker uses. */
export interface RateLimiter {
  limit(options: { key: string }): Promise<{ success: boolean }>
}

/** Bindings this Worker reads. Declared in `kr-ai-connector-wrangler.jsonc`. */
export interface ConnectorEnv {
  /** Service binding to `krhomebase-api`. */
  API: Fetcher
  /** Calls per key (or address) a minute. Absent in some local runs: no limit here (the API's limits still apply). */
  AI_RATE_LIMITER?: RateLimiter
  /** Cloudflare's record of the deployed version, for the health route. */
  CF_VERSION_METADATA?: { id?: string; tag?: string; timestamp?: string }
}

/** What the API answered: its status and its envelope (or null when it sent no JSON). */
export interface ApiAnswer {
  status: number
  body: { ok: true; data: unknown; requestId?: string } | { ok: false; error: { code: string; message: string; details?: unknown }; requestId?: string } | null
}

/** The facts of the incoming request that travel to the API. */
export interface Caller {
  authorization: string | null
  ip: string | null
  /** A downloaded skill's version, or null for every other caller. */
  skillVersion: string | null
  /** What called: the downloaded skill, MCP (Claude Code) or Actions (ChatGPT). */
  app: AiKeyApp
  requestId: string
}

const SAFE_REQUEST_ID = /^[A-Za-z0-9._-]{8,64}$/

/** The request id to use: the caller's when it is safe, else a new one. */
export function requestIdOf(request: Request): string {
  const incoming = request.headers.get('x-request-id')
  return incoming && SAFE_REQUEST_ID.test(incoming) ? incoming : crypto.randomUUID()
}

/**
 * The caller's facts. A downloaded skill's version comes from its script's User-Agent (docs/25); what called comes from
 * that and the path, never from a header the caller sends.
 */
export function callerOf(request: Request, requestId: string): Caller {
  const skillVersion = aiSkillVersionOf(request.headers.get('user-agent'))
  const app: AiKeyApp = skillVersion ? 'skill' : /^\/mcp\/*$/.test(new URL(request.url).pathname) ? 'mcp' : 'actions'
  return { authorization: request.headers.get('authorization'), ip: request.headers.get('cf-connecting-ip'), requestId, skillVersion, app }
}

/** SHA-256 of the text, as hex, so the rate-limit key never holds the key itself. */
async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

/** Whether the caller is within this Worker's rate (per AI key, else per address). */
export async function withinRate(env: ConnectorEnv, caller: Caller): Promise<boolean> {
  if (!env.AI_RATE_LIMITER) return true
  const key = caller.authorization ? `key:${(await sha256Hex(caller.authorization)).slice(0, 32)}` : `ip:${caller.ip ?? 'unknown'}`
  const { success } = await env.AI_RATE_LIMITER.limit({ key })
  return success
}

/**
 * Sends one call to the API and reads its envelope.
 *
 * @param env - The `API` binding.
 * @param caller - The key, address and request id.
 * @param method - GET or POST.
 * @param path - The API path with its query (`/v1/ai/...`).
 * @param body - The JSON body of a POST.
 * @returns The API's status and envelope; 502 `API_UNAVAILABLE` when it could not be reached.
 */
export async function callApi(env: ConnectorEnv, caller: Caller, method: 'GET' | 'POST', path: string, body?: unknown): Promise<ApiAnswer> {
  const headers = new Headers({ accept: 'application/json', 'x-request-id': caller.requestId })
  headers.set(TOOL_GATEWAY_HEADER, AI_CONNECTOR_GATEWAY)
  if (caller.authorization) headers.set('authorization', caller.authorization)
  if (caller.ip) headers.set('cf-connecting-ip', caller.ip)
  headers.set(AI_APP_HEADER, caller.app)
  if (caller.skillVersion) headers.set(AI_SKILL_VERSION_HEADER, caller.skillVersion)
  if (body !== undefined) headers.set('content-type', 'application/json')
  let reply: Response
  try {
    reply = await env.API.fetch(new Request(`https://api.internal${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), redirect: 'manual' }))
  } catch {
    return { status: 502, body: { ok: false, error: { code: 'API_UNAVAILABLE', message: 'KR Homebase could not be reached. Try again in a minute.' }, requestId: caller.requestId } }
  }
  const parsed = (await reply.json().catch(() => null)) as ApiAnswer['body']
  return { status: reply.status, body: parsed && typeof parsed === 'object' && 'ok' in parsed ? parsed : null }
}

/** A JSON reply with no cookie and no cache. */
export function json(status: number, body: unknown, requestId: string, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', 'x-request-id': requestId, ...extra } })
}

/** A refusal made here, in the API's envelope. */
export function refuse(status: number, code: string, message: string, requestId: string, extra: Record<string, string> = {}): Response {
  return json(status, { ok: false, error: { code, message }, requestId }, requestId, extra)
}
