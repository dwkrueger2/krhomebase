// file: apps/ai-connector/src/connector.ts
/**
 * The routes of `krhomebase-ai-connector` (ai.krhomebase.com; repository patch 159, API patch 135; plan
 * `docs/24_AI_Connector_Plan.md`), kept apart from `index.ts` so the tests can run them without Cloudflare.
 *
 * | Route | Answer |
 * |---|---|
 * | `GET /`, `GET /connector` | The setup page (`setupPage.ts`) |
 * | `GET /health-check` | `{ status, version, protocol, service, meta }`: the API track this Worker was built from |
 * | `GET /skill`, `GET /skill.zip` | The skill (`skill.ts`); `/skills` and `/skill.md` answer the same as `/skill` |
 * | `POST /mcp` | The MCP server (`mcp.ts`); `GET` and `DELETE` answer 405 (no streams, no sessions) |
 * | `GET /openapi.json` | The ChatGPT Actions document (`actions.ts`) |
 * | `/actions/*` | The ChatGPT Actions |
 *
 * Only `/mcp` and `/actions/*` reach the API, after the rate check; a body over 100 KB is refused (413). Everything else
 * is 404. No reply sets a cookie.
 */

import apiPackage from '../../api/package.json'
import { handleAction, isActionPath, openApiDocument } from './actions.ts'
import { callerOf, json, refuse, requestIdOf, withinRate, type ConnectorEnv } from './forward.ts'
import { handleMcp } from './mcp.ts'
import { setupPageHtml } from './setupPage.ts'
import { skillResponse, skillZipResponse } from './skill.ts'

/** The API track this Worker belongs to (`AGENTS_01`), read from `apps/api/package.json` when it is bundled. */
export const CONNECTOR_TRACK = { version: String(apiPackage.version), patchNum: String(apiPackage.patchNum), patchDate: String(apiPackage.patchDate) }

/** The version reported to AIs and on the page: `1.2.0 patch 135`. */
export const CONNECTOR_VERSION = `${CONNECTOR_TRACK.version} patch ${CONNECTOR_TRACK.patchNum}`

/** Largest request body taken, in bytes (a note is 4,000 characters at most). */
export const MAX_BODY_BYTES = 100_000

/**
 * Handles one request.
 *
 * @param request - The incoming request.
 * @param env - The `API` binding, the rate limiter and the version metadata.
 * @returns The reply.
 */
export async function handleConnectorRequest(request: Request, env: ConnectorEnv): Promise<Response> {
  const requestId = requestIdOf(request)
  const url = new URL(request.url)
  const path = url.pathname.length > 1 ? url.pathname.replace(/\/+$/, '') : url.pathname
  const origin = url.origin

  if (request.method === 'GET' && (path === '/' || path === '/connector')) {
    return new Response(setupPageHtml(origin, CONNECTOR_VERSION), { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache', 'x-request-id': requestId, 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'" } })
  }
  if (request.method === 'GET' && path === '/health-check') {
    return json(200, { status: 'ok', version: CONNECTOR_TRACK.version, protocol: 1, service: 'krhomebase-ai-connector', meta: { worker: 'krhomebase-ai-connector', track: 'api', ...CONNECTOR_TRACK, deploymentId: env.CF_VERSION_METADATA?.id ?? null, deployedAt: env.CF_VERSION_METADATA?.timestamp ?? null } }, requestId)
  }
  if (request.method === 'GET' && (path === '/skill' || path === '/skills' || path === '/skill.md')) return skillResponse(requestId)
  if (request.method === 'GET' && path === '/skill.zip') return skillZipResponse(requestId)
  if (request.method === 'GET' && path === '/openapi.json') return json(200, openApiDocument(origin, CONNECTOR_VERSION), requestId)

  const isMcp = path === '/mcp'
  if (!isMcp && !isActionPath(path)) return refuse(404, 'NOT_FOUND', 'Nothing here. The setup page is at /connector.', requestId)
  if (isMcp && request.method !== 'POST') return refuse(405, 'METHOD_NOT_ALLOWED', 'This MCP server answers POST only (no event stream, no sessions).', requestId, { allow: 'POST' })
  const length = Number(request.headers.get('content-length') ?? '0')
  if (Number.isFinite(length) && length > MAX_BODY_BYTES) return refuse(413, 'PAYLOAD_TOO_LARGE', 'The request body is larger than 100 KB.', requestId)

  const caller = callerOf(request, requestId)
  if (!(await withinRate(env, caller))) return refuse(429, 'RATE_LIMITED', 'Too many calls. Wait a minute and try again.', requestId, { 'retry-after': '60' })
  return isMcp ? handleMcp(request, env, caller, CONNECTOR_VERSION) : handleAction(request, env, caller)
}
