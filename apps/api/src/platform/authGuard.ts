// file: apps/api/src/platform/authGuard.ts
/**
 * The sign-in middleware. It runs before every route and enforces the `access` each route declared with
 * `defineRoute()`:
 *
 *  - `'public'`: nothing to check; `session` is set to null.
 *  - `'signed-in'`: the request must carry a live session cookie, else 401 `UNAUTHENTICATED`.
 *  - `{ roles }`: as above, and the session's role must be listed, else 403 `FORBIDDEN`.
 *  - `permission` (optional, any non-public route): after the role check, the person's role sets must grant
 *    `<resource>.<action>`, else 403 `PERMISSION_REQUIRED` (see `permissionDenied`).
 *
 * A route is found by matching the request's method and matched path against `routeRegistry`. A route that
 * is not in the registry cannot exist (every route is declared with `defineRoute()`), and an unknown
 * address falls through to the not-found reply.
 *
 * The cookie token is checked with the Session Worker (`sessionClient.ts`). When that check cannot be made
 * (worker down, secret wrong), the reply is 503 `SESSION_VALIDATION_UNAVAILABLE`, not 401, so a broken
 * deployment is not mistaken for a signed-out person.
 *
 * Outside tools (docs/05_Outside_Tools.md) add two more checks, both against the route's `toolAccess`:
 *
 *  - **Frame call (path A):** the request carries the header `x-kr-tool-id` as well as the session cookie.
 *    After the session check, the tool must exist and be active, the person's role and login email must be on the
 *    tool's lists, and the route must be open to the tool (`toolAccess`). Refusals are 403 `TOOL_FORBIDDEN`.
 *  - **Server call (path B):** the request arrived through `krhomebase-external-api` (header
 *    `x-kr-gateway: external-api`, which the web app strips from browser requests). No cookie is read. A
 *    route that is not public needs `Authorization: Bearer <token>` from `POST /v1/tools/token`; a missing,
 *    unknown or expired token is 401 `TOOL_TOKEN_INVALID`. The tool must be active with the server path on,
 *    the caller's address must be on the tool's list (when it has one), and the token must carry the route's
 *    permission. A route without `toolAccess` refuses every server call, public or not.
 *
 * Every tool call is written to `workspace_tool_audit` after the route answers (method, path, status, no bodies). The
 * deployed API also judges the tool by the list of calls it was opened with (`toolCallCheck.ts`, stage 6): while KR
 * Homebase stops plugins, before the call (a paused or stopped tool is refused); while it only watches, after the reply.
 * When the database binding is missing, tool calls get 503 `TOOLS_UNAVAILABLE`.
 */

import type { Context, MiddlewareHandler, Next } from 'hono'
import { getCookie } from 'hono/cookie'
import { TOOL_GATEWAY_HEADER, TOOL_GATEWAY_VALUE, TOOL_ID_HEADER, type RoutePermission, type SessionUser } from '@krhomebase/contracts'
import { accessAllows } from '../features/auth/rules.ts'
import { permissionQueriesFor } from '../features/permissions/queries.ts'
import { isAuthorized } from '../features/permissions/rules.ts'
import { toolQueriesFor, type ToolQueries } from '../features/tools/queries.ts'
import {
  bearerToken,
  hashToolSecret,
  ipAllowed,
  scopeAllows,
  TOOL_DEVELOPER_PERMISSION,
  toolRefusal,
  type ToolCaller,
  type ToolViewer,
} from '../features/tools/rules.ts'
import { routeRegistry, type RegisteredRoute, type RouteMeta } from './defineRoute.ts'
import { failure } from './envelope.ts'
import { logLine } from './log.ts'
import { isDevelopmentServer } from './runtime.ts'
import { readAuthSettings } from './settings.ts'
import { validateSession, type SessionCheck } from './sessionClient.ts'
import { TOOL_CHECK_WORDS, actOnDecision, callCheckMode, decideToolCall } from './toolCallCheck.ts'
import type { AppEnv } from './types.ts'

/** The visitor's address, from the headers Cloudflare sets. Used only as a hash. */
export function clientIp(headers: Headers): string | null {
  return headers.get('cf-connecting-ip') ?? headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? null
}

/** The paths Hono matched for this request (the route patterns, not the URL). */
export function matchedPathsOf(c: Context<AppEnv>): string[] {
  return c.req.matchedRoutes.filter((r) => r.method !== 'ALL').map((r) => r.path)
}

/** Finds the declared route that matched this request, or null when none matched. */
function registeredRoute(method: string, matchedPaths: string[]): RegisteredRoute | null {
  const wanted = method.toLowerCase() === 'head' ? 'get' : method.toLowerCase()
  for (const path of matchedPaths) {
    const normalized = path.replace(/:([A-Za-z]+)/g, '{$1}')
    const found = routeRegistry.find((r) => r.config.method === wanted && r.config.path.replace(/:([A-Za-z]+)/g, '{$1}') === normalized)
    if (found) return found
  }
  return null
}

/** Finds the declared facts (`access`, `toolAccess`, `permission`) for the route that matched this request, or null when none matched. */
export function declaredRoute(method: string, matchedPaths: string[]): RouteMeta | null {
  return registeredRoute(method, matchedPaths)?.meta ?? null
}

/** The call being made, by the name the tool's list uses (`GET /v1/contacts/{contactId}`), or null. */
function calledName(c: Context<AppEnv>): string | null {
  const route = registeredRoute(c.req.method, matchedPathsOf(c))
  return route?.meta.toolAccess ? `${route.config.method.toUpperCase()} ${route.config.path}` : null
}

/** The request's execution context, or null (most tests send none). */
export function executionContextOf(c: Context<AppEnv>): Context<AppEnv>['executionCtx'] | null {
  try {
    return c.executionCtx
  } catch {
    return null
  }
}

/**
 * Checks the tool's list of calls (stage 6, `toolCallCheck.ts`), on the deployed API only. While KR Homebase stops
 * plugins the call waits for the verdict, and a paused or stopped tool gets 403 `TOOL_FORBIDDEN`. While it only
 * watches, the verdict is worked out after the reply (`waitUntil`), and nothing is refused; without an execution
 * context (most tests) it is skipped.
 *
 * @returns The refusal, or a function to call once the route answered.
 */
async function checkToolCalls(c: Context<AppEnv>, queries: ToolQueries, tool: { id: string; origin: string }, openedBy: string): Promise<{ refused: Response | null; after: () => void }> {
  const none = { refused: null, after: () => {} }
  if (isDevelopmentServer(c.env)) return none
  const requestId = c.get('requestId')
  const called = calledName(c)
  const mode = await callCheckMode(queries)
  if (mode === 'stop') {
    const reason = await actOnDecision(queries, tool.id, await decideToolCall(queries, tool, openedBy, called, requestId), mode, requestId)
    return reason ? { refused: failure(c, 403, 'TOOL_FORBIDDEN', TOOL_CHECK_WORDS[reason], { reason }), after: () => {} } : none
  }
  const context = executionContextOf(c)
  if (!context) return none
  return { refused: null, after: () => context.waitUntil(decideToolCall(queries, tool, openedBy, called, requestId).then((decision) => actOnDecision(queries, tool.id, decision, mode, requestId))) }
}

/** Records one tool call after the route answered. Never throws: a failed audit write is logged, not shown. */
async function auditToolCall(c: Context<AppEnv>, queries: ToolQueries, tool: ToolCaller, userId: string | null): Promise<void> {
  try {
    await queries.insertAudit({
      id: crypto.randomUUID(),
      toolId: tool.toolId,
      channel: tool.channel,
      userId,
      method: c.req.method,
      path: c.req.path,
      status: c.res.status,
      requestId: c.get('requestId'),
      createdAt: new Date().toISOString(),
    })
  } catch (error) {
    logLine('TOOL_AUDIT:write_failed', c.get('requestId'), { reason: error instanceof Error ? error.message.slice(0, 80) : 'unknown' })
  }
}

/**
 * Path B: a request forwarded by `krhomebase-external-api` for a tool server. Checks the bearer token and
 * the route's `toolAccess`; never reads a cookie.
 */
async function serverToolGate(c: Context<AppEnv>, next: Next, route: RouteMeta | null) {
  const requestId = c.get('requestId')
  if (!route) return next()
  if (route.toolChannels && !route.toolChannels.includes('server')) {
    return failure(c, 403, 'TOOL_FORBIDDEN', 'This route is available to outside tools in the signed-in frame only.', { reason: 'tool_channel_not_allowed', availableChannels: route.toolChannels })
  }
  const open = scopeAllows(route.toolAccess, [])
  if (!open.ok && open.reason === 'route_not_open_to_tools') {
    return failure(c, 403, 'TOOL_FORBIDDEN', 'This route is not open to outside tools.', { reason: open.reason })
  }
  // The token route is public: it is where the token comes from.
  if (route.access === 'public') return next()

  const token = bearerToken(c.req.header('authorization'))
  if (!token) return failure(c, 401, 'TOOL_TOKEN_INVALID', 'Send Authorization: Bearer <access token>.', { reason: 'token_missing' })
  const queries = toolQueriesFor(c.env)
  if (!queries) return failure(c, 503, 'TOOLS_UNAVAILABLE', 'Outside tools are not available right now.')

  const stored = await queries.findToken(await hashToolSecret(token))
  if (!stored) return failure(c, 401, 'TOOL_TOKEN_INVALID', 'The access token is not valid.', { reason: 'token_invalid' })
  if (new Date(stored.expiresAt).getTime() <= Date.now()) {
    return failure(c, 401, 'TOOL_TOKEN_INVALID', 'The access token has ended. Ask for a new one.', { reason: 'token_expired' })
  }
  const tool = await queries.findToolById(stored.toolId)
  if (!tool) return failure(c, 401, 'TOOL_TOKEN_INVALID', 'The access token is not valid.', { reason: 'token_invalid' })
  if (tool.status !== 'active') return tool.stoppedAt ? failure(c, 403, 'TOOL_FORBIDDEN', TOOL_CHECK_WORDS.tool_stopped, { reason: 'tool_stopped' }) : failure(c, 403, 'TOOL_FORBIDDEN', 'This tool is turned off.', { reason: 'tool_disabled' })
  // A sandbox-only tool (migration 080) reaches the tool sandbox only; a token it still holds opens nothing here.
  if (tool.sandboxOnly) return failure(c, 403, 'TOOL_FORBIDDEN', TOOL_REFUSAL_WORDS.tool_sandbox_only, { reason: 'tool_sandbox_only' })
  if (!tool.serverAccessEnabled) return failure(c, 403, 'TOOL_FORBIDDEN', 'Server access is turned off for this tool.', { reason: 'server_access_disabled' })
  // A local-only tool (migration 058) does not exist for the deployed API, on this path too.
  if (tool.localOnly && !isDevelopmentServer(c.env)) {
    return failure(c, 403, 'TOOL_FORBIDDEN', 'This tool is for local development only.', { reason: 'tool_local_only' })
  }
  if (!ipAllowed(tool.serverIpAllowlist, clientIp(c.req.raw.headers))) {
    return failure(c, 403, 'TOOL_FORBIDDEN', 'This address may not call for this tool.', { reason: 'ip_not_allowed' })
  }
  const allowed = scopeAllows(route.toolAccess, stored.scopes)
  if (!allowed.ok) return failure(c, 403, 'TOOL_FORBIDDEN', 'The access token lacks the permission this route needs.', { reason: allowed.reason, needs: route.toolAccess })

  const checked = await checkToolCalls(c, queries, tool, 'server')
  if (checked.refused) return checked.refused

  const caller: ToolCaller = { toolId: tool.id, clientId: tool.clientId, label: tool.label, channel: 'server', scopes: stored.scopes }
  c.set('tool', caller)
  logLine('TOOL_GATE:server_allowed', requestId, { clientId: tool.clientId, path: c.req.path })
  await next()
  await auditToolCall(c, queries, caller, null)
  checked.after()
}

/** The sentence for each reason a person may not use a tool (`toolRefusal`). */
const TOOL_REFUSAL_WORDS: Record<NonNullable<ReturnType<typeof toolRefusal>>, string> = {
  tool_disabled: 'This tool is turned off.',
  tool_sandbox_only: 'This tool may use the tool sandbox only; it cannot reach KR Homebase.',
  tool_local_only: 'This tool is for local development only.',
  role_not_allowed: 'Your role may not use this tool.',
  developers_only: 'This tool is for developers only.',
  user_not_allowed: 'Your login is not permitted for this tool.',
}

/**
 * Who is asking and where, for `toolRefusal` (the menu, the health check and the frame gate use it). Whether the
 * person holds `developer_tools` read is asked only when `needsDeveloperCheck` is true (a developers-only tool is in
 * question), so other tools cost no permission read. When the permissions cannot be read the answer is no, logged.
 *
 * @param c - The request (its bindings and request id).
 * @param session - The checked session.
 * @param needsDeveloperCheck - True when at least one tool in question is developers-only.
 */
export async function toolViewerFor(c: Context<AppEnv>, session: SessionUser, needsDeveloperCheck: boolean): Promise<ToolViewer> {
  const viewer: ToolViewer = { email: session.email, role: session.role, developmentServer: isDevelopmentServer(c.env), isDeveloper: false }
  if (!needsDeveloperCheck) return viewer
  const queries = permissionQueriesFor(c.env)
  if (!queries) return viewer
  try {
    viewer.isDeveloper = await isAuthorized(queries, session.userId, TOOL_DEVELOPER_PERMISSION.resource, TOOL_DEVELOPER_PERMISSION.action)
  } catch (error) {
    logLine('TOOL_GATE:developer_check_failed', c.get('requestId'), { reason: error instanceof Error ? error.message.slice(0, 80) : 'unknown' })
  }
  return viewer
}

/**
 * Path A: a browser call the host page made for a tool in a frame. The session was already checked; this
 * adds the tool's role list and permissions.
 */
async function frameToolGate(c: Context<AppEnv>, next: Next, route: RouteMeta, session: SessionUser, clientId: string) {
  if (route.toolChannels && !route.toolChannels.includes('frame')) {
    return failure(c, 403, 'TOOL_FORBIDDEN', 'This route is not available to outside tools in the signed-in frame.', { reason: 'tool_channel_not_allowed', availableChannels: route.toolChannels })
  }
  const queries = toolQueriesFor(c.env)
  if (!queries) return failure(c, 503, 'TOOLS_UNAVAILABLE', 'Outside tools are not available right now.')
  const tool = await queries.findToolByClientId(clientId)
  if (!tool) return failure(c, 403, 'TOOL_FORBIDDEN', 'No such tool.', { reason: 'tool_unknown' })
  const refusal = toolRefusal(tool, await toolViewerFor(c, session, tool.developersOnly))
  if (refusal === 'tool_disabled' && tool.stoppedAt) return failure(c, 403, 'TOOL_FORBIDDEN', TOOL_CHECK_WORDS.tool_stopped, { reason: 'tool_stopped' })
  if (refusal) return failure(c, 403, 'TOOL_FORBIDDEN', TOOL_REFUSAL_WORDS[refusal], { reason: refusal })
  const allowed = scopeAllows(route.toolAccess, tool.scopes)
  if (!allowed.ok) return failure(c, 403, 'TOOL_FORBIDDEN', 'This tool lacks the permission this route needs.', { reason: allowed.reason, needs: route.toolAccess ?? null })
  const checked = await checkToolCalls(c, queries, tool, session.userId)
  if (checked.refused) return checked.refused

  const caller: ToolCaller = { toolId: tool.id, clientId: tool.clientId, label: tool.label, channel: 'frame', scopes: tool.scopes }
  c.set('tool', caller)
  await next()
  await auditToolCall(c, queries, caller, session.userId)
  checked.after()
}

/**
 * The fine-grained check (`permission` in `defineRoute()`), after the role check. Uses the person's role sets
 * and overrides (features/permissions). 403 `PERMISSION_REQUIRED` names the missing key; 503
 * `PERMISSIONS_UNAVAILABLE` when the database cannot be read. A server call from an outside tool has no
 * person, so this check does not apply to it: the tool's own permissions (`toolAccess`) decide.
 */
async function permissionDenied(c: Context<AppEnv>, permission: RoutePermission, userId: string): Promise<Response | null> {
  const queries = permissionQueriesFor(c.env)
  if (!queries) return failure(c, 503, 'PERMISSIONS_UNAVAILABLE', 'Permission checks are not available right now.')
  try {
    if (await isAuthorized(queries, userId, permission.resource, permission.action)) return null
  } catch (error) {
    logLine('AUTH_GUARD:permission_check_failed', c.get('requestId'), { reason: error instanceof Error ? error.message.slice(0, 80) : 'unknown' })
    return failure(c, 503, 'PERMISSIONS_UNAVAILABLE', 'Permission checks are not available right now.')
  }
  const key = `${permission.resource}.${permission.action}`
  logLine('AUTH_GUARD:permission_denied', c.get('requestId'), { permission: key })
  return failure(c, 403, 'PERMISSION_REQUIRED', `You need the ${key} permission.`, { permission: key })
}

/** The visitor's session cookie, or null. */
function sessionTokenOf(c: Context<AppEnv>): string | null {
  const settings = readAuthSettings(c.env)
  // Cookie name is a plain setting; read it without needing every other setting to be present.
  const cookieName = settings.ok ? settings.settings.sessionCookieName : (c.env?.KR_SESSION_COOKIE_NAME?.trim() || 'kr_session')
  return getCookie(c, cookieName) ?? null
}

/** Checks already started, by request. Never shared between requests: a Worker may not wait on another request's work. */
const startedChecks = new WeakMap<Request, Promise<SessionCheck>>()

/** Asks who this is (or joins the check this request started); null when the check is not set up here. */
function checkSession(c: Context<AppEnv>, token: string): Promise<SessionCheck> | null {
  const started = startedChecks.get(c.req.raw)
  if (started) return started
  if (!c.env?.SESSION_WORKER || !c.env.KR_SESSION_WORKER_SECRET) return null
  return validateSession({
    fetcher: c.env.SESSION_WORKER,
    secret: c.env.KR_SESSION_WORKER_SECRET,
    token,
    requestId: c.get('requestId'),
    userAgent: c.req.header('user-agent') ?? null,
    ip: clientIp(c.req.raw.headers),
  })
}

/**
 * Starts the session check without waiting (API patch 83): the deploy lock calls it while it waits for the database, so
 * the two waits overlap. `signInGuard` then shares the same check; nothing is allowed or refused here.
 */
export function startSessionCheck(c: Context<AppEnv>): void {
  const access = declaredRoute(c.req.method, matchedPathsOf(c))?.access
  if (!access || access === 'public' || c.req.header(TOOL_GATEWAY_HEADER)) return
  const token = sessionTokenOf(c)
  const check = token ? checkSession(c, token) : null
  if (!check) return
  startedChecks.set(c.req.raw, check)
  // Said by whoever waits for it; here only so a failure is not "unhandled".
  check.catch(() => undefined)
}

export const signInGuard: MiddlewareHandler<AppEnv> = async (c, next) => {
  c.set('session', null)
  c.set('tool', null)
  const route = declaredRoute(c.req.method, matchedPathsOf(c))
  // Path B: forwarded by external-api for a tool server. Never falls back to the cookie.
  if (c.req.header(TOOL_GATEWAY_HEADER) === TOOL_GATEWAY_VALUE) return serverToolGate(c, next, route)

  const access = route?.access
  const toolClientId = c.req.header(TOOL_ID_HEADER)?.trim()
  if (!route || !access || access === 'public') {
    // A frame call to a public route is still limited to routes open to tools.
    if (route && toolClientId && !route.toolAccess) {
      return failure(c, 403, 'TOOL_FORBIDDEN', 'This route is not open to outside tools.', { reason: 'route_not_open_to_tools' })
    }
    return next()
  }

  const requestId = c.get('requestId')
  const token = sessionTokenOf(c)
  if (!token) return failure(c, 401, 'UNAUTHENTICATED', 'Sign in to continue.', { reason: 'missing_session_cookie' })

  const check = await checkSession(c, token)
  if (!check) {
    logLine('AUTH_GUARD:not_configured', requestId)
    return failure(c, 503, 'SESSION_VALIDATION_UNAVAILABLE', 'Sign-in checks are not available right now.')
  }
  if (!check.valid) {
    logLine('AUTH_GUARD:rejected', requestId, { reason: check.reason, unavailable: check.unavailable })
    if (check.unavailable) return failure(c, 503, 'SESSION_VALIDATION_UNAVAILABLE', 'Sign-in checks are not available right now.')
    return failure(c, 401, 'UNAUTHENTICATED', 'Sign in to continue.', { reason: check.reason })
  }
  if (!accessAllows(access, check.session)) return failure(c, 403, 'FORBIDDEN', 'Your role may not use this route.')
  if (route.permission) {
    const denied = await permissionDenied(c, route.permission, check.session.userId)
    if (denied) return denied
  }

  c.set('session', check.session)
  // Path A: the host page is calling for a tool in a frame.
  if (toolClientId) return frameToolGate(c, next, route, check.session, toolClientId)
  return next()
}
