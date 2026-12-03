// file: packages/tool-sdk/src/server.ts
/**
 * The server side of an outside tool (path B): a small client for the tool's own server, for work that runs
 * without a person in front of it, such as a nightly sync.
 *
 * It trades the tool's client id and client secret for a 15-minute access token (`POST /v1/tools/token`),
 * keeps the token until a minute before it ends, and sends it as `Authorization: Bearer <token>` on every
 * call. When KR Homebase says the token has ended, it gets a new one and tries the call once more.
 *
 * Calls never throw (kit 1.3.0): a refused token, a network failure and a time-out resolve as `{ ok: false, ... }`, as
 * they do in the frame. Only `getAccessToken` throws, because it returns the token itself (`ToolTokenError`).
 *
 * Keep the client secret on the server, in a secret store or environment setting. Never put it in browser
 * code, a frame page or a code repository.
 *
 *   import { createServerClient } from '@krhomebase/tool-sdk/server'
 *   const kr = createServerClient({ baseUrl: 'https://<external API address>', clientId, clientSecret })
 *   const who = await kr.get('/v1/tools/context')
 *   const permitted = await kr.getPermittedUsers()
 */

import { notListed, type ToolCallList } from './calls.ts'
import { isAllowedApiPath } from './protocol.ts'
import type { ApiReply, HttpMethod, TokenReply, ToolPermittedUsersData, ToolScopeName } from './types.ts'

export interface ServerClientOptions {
  /** The KR Homebase external API address the super admin gave you, for example `https://tools-api.krhomebase.com`. */
  baseUrl: string
  /** The tool's client id (`krt_...`). */
  clientId: string
  /** The tool's client secret (`krts_...`). Shown once to the super admin; keep it secret. */
  clientSecret: string
  /** Ask for fewer permissions than were granted. Left out, the token carries every granted permission. */
  scopes?: ToolScopeName[]
  /**
   * The tool's list (`tool.calls`, kit 1.4.0). With it, a call that is not on the list is answered `CALL_NOT_LISTED`
   * here and never sent. The token call is the kit's own and needs no place on the list.
   */
  calls?: ToolCallList
  /** Seconds before the token ends at which a new one is fetched. Default 60. */
  refreshMarginSeconds?: number
  /** Milliseconds to wait for each answer, the token's included. Default 30000. */
  requestTimeoutMs?: number
  /** A `fetch` to use instead of the global one (for tests or a custom agent). */
  fetch?: typeof fetch
}

export interface ServerClient {
  request<T = unknown>(method: HttpMethod, path: string, body?: unknown): Promise<ApiReply<T>>
  get<T = unknown>(path: string): Promise<ApiReply<T>>
  post<T = unknown>(path: string, body?: unknown): Promise<ApiReply<T>>
  put<T = unknown>(path: string, body?: unknown): Promise<ApiReply<T>>
  patch<T = unknown>(path: string, body?: unknown): Promise<ApiReply<T>>
  delete<T = unknown>(path: string): Promise<ApiReply<T>>
  /** Reads the emails permitted by this registration; requires the `tool-registration:read` grant. */
  getPermittedUsers(): Promise<ApiReply<ToolPermittedUsersData>>
  /** The current access token, fetching one when needed. Rarely needed directly. */
  getAccessToken(): Promise<string>
  /** Forget the cached token, so the next call fetches a new one. */
  clearToken(): void
}

/** Thrown by `getAccessToken` when no token was given. Carries what KR Homebase said. */
export class ToolTokenError extends Error {
  constructor(
    /** The error code, for example `TOOL_TOKEN_INVALID`, `NETWORK_FAILED` or `REQUEST_TIMEOUT`. */
    readonly code: string,
    /** `details.reason`, for example `secret_invalid`; empty when there is none. */
    readonly reason: string,
    /** Matches the KR Homebase logs; empty when the call never reached KR Homebase. */
    readonly requestId: string,
    message: string,
  ) {
    super(`TOKEN_REFUSED: ${code} ${message} (requestId ${requestId})`)
    this.name = 'ToolTokenError'
  }
}

/** Reasons a new token cannot help with: asking again would be refused the same way. */
const SECRET_REASONS = new Set(['secret_invalid', 'secret_expired', 'sandbox_secret_outdated'])
const reasonOf = (details: unknown): string => {
  const reason = (details as { reason?: unknown } | null | undefined)?.reason
  return typeof reason === 'string' ? reason : ''
}

type Refusal = Extract<ApiReply<never>, { ok: false }>
const localFailure = (code: string, message: string): Refusal => ({ ok: false, error: { code, message }, requestId: '', status: 0 })

/** Reads a fetch `Response` as an `ApiReply`. */
async function readReply<T>(response: Response): Promise<ApiReply<T>> {
  const body = (await response.json().catch(() => null)) as { ok?: unknown; data?: unknown; error?: { code?: unknown; message?: unknown; details?: unknown }; requestId?: unknown } | null
  const requestId = typeof body?.requestId === 'string' ? body.requestId : ''
  if (body?.ok === true) return { ok: true, data: body.data as T, requestId, status: response.status }
  if (body?.ok === false && typeof body.error?.code === 'string') {
    return { ok: false, error: { code: body.error.code, message: String(body.error.message ?? ''), details: body.error.details }, requestId, status: response.status }
  }
  return { ok: false, error: { code: 'BAD_REPLY', message: `Not a KR Homebase API reply (HTTP ${response.status}).` }, requestId, status: response.status }
}

/**
 * Makes a client for the tool's server.
 *
 * @param options - Address, client id, client secret and optional settings.
 * @returns The client. Nothing is fetched until the first call.
 */
export function createServerClient(options: ServerClientOptions): ServerClient {
  const base = options.baseUrl.replace(/\/+$/, '')
  const doFetch = options.fetch ?? fetch
  const margin = (options.refreshMarginSeconds ?? 60) * 1000
  let cached: { token: string; until: number } | null = null
  const timeoutMs = options.requestTimeoutMs ?? 30_000
  let inFlight: Promise<ApiReply<string>> | null = null

  /** One call with a time limit. A failed or late call resolves as a local failure; it never throws. */
  async function ask<T>(url: string, init: RequestInit): Promise<ApiReply<T>> {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)
    try {
      return await readReply<T>(await doFetch(url, { ...init, signal: controller.signal }))
    } catch {
      return controller.signal.aborted ? localFailure('REQUEST_TIMEOUT', 'KR Homebase did not answer in time.') : localFailure('NETWORK_FAILED', 'KR Homebase could not be reached.')
    } finally {
      clearTimeout(timer)
    }
  }

  async function fetchToken(): Promise<ApiReply<string>> {
    const reply = await ask<TokenReply>(`${base}/v1/tools/token`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ grantType: 'client_credentials', clientId: options.clientId, clientSecret: options.clientSecret, ...(options.scopes ? { scopes: options.scopes } : {}) }),
    })
    if (!reply.ok) return reply
    cached = { token: reply.data.accessToken, until: Date.now() + reply.data.expiresIn * 1000 - margin }
    return { ok: true, data: reply.data.accessToken, requestId: reply.requestId, status: reply.status }
  }

  async function currentToken(): Promise<ApiReply<string>> {
    if (cached && cached.until > Date.now()) return { ok: true, data: cached.token, requestId: '', status: 200 }
    // One token request at a time, however many calls are waiting.
    inFlight ??= fetchToken().finally(() => {
      inFlight = null
    })
    return inFlight
  }

  async function getAccessToken(): Promise<string> {
    const token = await currentToken()
    if (!token.ok) throw new ToolTokenError(token.error.code, reasonOf(token.error.details), token.requestId, token.error.message)
    return token.data
  }

  async function send<T>(method: HttpMethod, path: string, body: unknown): Promise<ApiReply<T>> {
    const token = await currentToken()
    if (!token.ok) return token
    return ask<T>(`${base}${path}`, {
      method,
      headers: { authorization: `Bearer ${token.data}`, accept: 'application/json', ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  }

  async function request<T>(method: HttpMethod, path: string, body?: unknown): Promise<ApiReply<T>> {
    if (!isAllowedApiPath(path)) return { ok: false, error: { code: 'BAD_PATH', message: 'API paths start with /v1/ and may not contain .., // or \\.' }, requestId: '', status: 0 }
    const missing = notListed(options.calls, method, path)
    if (missing) return localFailure('CALL_NOT_LISTED', missing)
    const first = await send<T>(method, path, body)
    // A token can end between the check above and the call; get a new one and try once more. Not for a bad secret.
    if (!first.ok && first.error.code === 'TOOL_TOKEN_INVALID' && !SECRET_REASONS.has(reasonOf(first.error.details))) {
      cached = null
      return send<T>(method, path, body)
    }
    return first
  }

  return {
    request,
    get: (path) => request('GET', path),
    post: (path, body) => request('POST', path, body),
    put: (path, body) => request('PUT', path, body),
    patch: (path, body) => request('PATCH', path, body),
    delete: (path) => request('DELETE', path),
    getPermittedUsers: () => request('GET', '/v1/tools/permitted-users'),
    getAccessToken,
    clearToken: () => {
      cached = null
    },
  }
}
