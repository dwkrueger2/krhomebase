import { createRoute, type RouteConfig } from '@hono/zod-openapi'
import { CommonErrorCodes, ErrorEnvelope, type Access, type RoutePermission, type ToolScope } from '@krhomebase/contracts'

/**
 * The facts every route must state. Leaving one out is a type error, and the contract tests
 * fail if a route is not registered here. This replaces the old hand-kept api-contract.json.
 */
export type RouteMeta = {
  /** Business area, for example 'clients' or 'billing'. Becomes the documentation group. */
  feature: string
  /** One plain sentence: what this route does. */
  summary: string
  /** Who may call it. */
  access: Access
  /** Feature-specific error codes this route can return (common codes are added automatically). */
  errors: readonly string[]
  /** What it changes or triggers: tables written, emails sent, outside services called. Use ['None'] for read-only. */
  sideEffects: readonly string[]
  /**
   * Optional. Opens the route to outside tools: `'any'` for every registered tool, or one permission
   * (for example `'contacts:read'`) that the tool must have been granted. Left out, the route is closed to
   * every tool. A tool call must still pass `access`: a frame call carries the person's session, and a
   * server call (no person) is allowed on `signed-in` routes only through this field. See docs/05_Outside_Tools.md.
   */
  toolAccess?: 'any' | ToolScope
  /**
   * Required with `toolAccess`, and only then: the call's number for outside tools, 1 when it is first opened. Raised
   * by one when a tool built for the call as it was could break or save the wrong data, with an entry in
   * `toolCallChanges.ts` (API patch 96). `test/toolCalls.test.ts` checks it.
   */
  callNumber?: number
  /** Optional channel limit for tools; omitted means both the frame and server paths. */
  toolChannels?: readonly ('frame' | 'server')[]
  /**
   * Optional. The fine-grained permission a signed-in person needs, for example `{ resource: 'contacts',
   * action: 'read' }`, granted by their role sets (old `isAuthorized`). Checked after `access`. A route whose
   * rule has an exception (for example "or your own contact") leaves this out and checks in the handler.
   */
  permission?: RoutePermission
}

export type RegisteredRoute = {
  meta: RouteMeta
  config: RouteConfig
}

/** Every route defined with defineRoute(), in definition order. Used by the tests and the OpenAPI file. */
export const routeRegistry: RegisteredRoute[] = []

const errorResponse = (description: string) => ({
  description,
  content: { 'application/json': { schema: ErrorEnvelope } },
})

export function defineRoute<R extends RouteConfig & RouteMeta>(spec: R) {
  const { feature, summary, access, errors, sideEffects, toolAccess, callNumber, toolChannels, permission, ...rest } = spec
  const meta: RouteMeta = { feature, summary, access, errors, sideEffects, ...(toolAccess ? { toolAccess } : {}), ...(callNumber ? { callNumber } : {}), ...(toolChannels ? { toolChannels } : {}), ...(permission ? { permission } : {}) }

  const hasInput = Boolean(rest.request)
  const roleText =
    access === 'public' ? 'Public (no sign-in).' : access === 'signed-in' ? 'Any signed-in user.' : `Roles: ${access.roles.join(', ')}.`
  const description = [
    roleText,
    ...(permission ? [`Permission: ${permission.resource}.${permission.action}.`] : []),
    `Side effects: ${sideEffects.join('; ')}.`,
    toolAccess
      ? `Outside tools: ${toolAccess === 'any' ? 'any registered tool' : `tools granted ${toolAccess}`}${toolChannels ? ` (${toolChannels.join(' and ')} channel${toolChannels.length === 1 ? '' : 's'} only)` : ''}.`
      : 'Outside tools: not allowed.',
    ...(toolAccess && callNumber ? [`Call number: ${callNumber}.`] : []),
    `Error codes: ${[...(hasInput ? ['VALIDATION_FAILED'] : []), ...(access === 'public' ? [] : ['UNAUTHENTICATED', 'FORBIDDEN']), ...(permission ? ['PERMISSION_REQUIRED', 'PERMISSIONS_UNAVAILABLE'] : []), ...errors, 'INTERNAL_ERROR'].join(', ')}.`,
  ].join('\n\n')

  const autoErrors = {
    ...(hasInput ? { 422: errorResponse('The request did not match the contract (VALIDATION_FAILED).') } : {}),
    ...(access === 'public'
      ? {}
      : { 401: errorResponse('Not signed in (UNAUTHENTICATED).'), 403: errorResponse('Signed in but not allowed (FORBIDDEN).') }),
    500: errorResponse('Unexpected server error (INTERNAL_ERROR).'),
  }

  const config = {
    ...rest,
    summary,
    description,
    tags: [feature],
    responses: { ...autoErrors, ...rest.responses },
  } as unknown as R

  const route = createRoute(config)
  routeRegistry.push({ meta, config })
  return route
}

export { CommonErrorCodes }
