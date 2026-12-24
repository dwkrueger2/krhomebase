// file: packages/contracts/src/tools.ts
import { z } from 'zod'
import { checkToolIcon } from './toolIcon.ts'

/**
 * Outside tools: programs written by other developers that appear as items in the left menu and draw
 * their own screen in the KRH-Workspace, inside a sealed frame loaded from their own web address.
 *
 * Two ways a tool reaches the API:
 *  - **Frame path (path A).** The tool runs in the browser, inside the frame. It never sees a cookie or a key.
 *    It asks the host page, and the host page calls the API with the signed-in person's session and the
 *    header `x-kr-tool-id`. The API allows the call only when the tool was granted the route's permission
 *    AND the person's role may use the tool.
 *  - **Server path (path B).** The tool's own server trades its client id and client secret for a short-lived
 *    access token (`POST /v1/tools/token`) and calls the API through the `krhomebase-external-api` Worker
 *    with `Authorization: Bearer <token>`. The token carries only the permissions the super admin granted.
 *
 * Only a super admin registers, changes or removes a tool. The developer guide is
 * `packages/tool-sdk/README.md`; the design and the security model are in `docs/05_Outside_Tools.md`.
 */

/**
 * Every permission a super admin can grant a tool. A route opens itself to tools by naming one of these
 * (`toolAccess` in `defineRoute`). A permission with no route yet grants nothing until that route exists.
 * `:read` lets a tool look; `:write` lets it create, change or delete.
 */
export const ToolScopes = [
  'contacts:read',
  'contacts:write',
  'leads:read',
  'leads:write',
  'workstream:read',
  'workstream:write',
  'tasks:read',
  'tasks:write',
  'timekeeping:read',
  'timekeeping:write',
  'billing:read',
  'billing:write',
  'matters:read',
  'matters:write',
  'documents:read',
  'documents:write',
  'reports:read',
  // Homebase Feedback (requests about KR Homebase itself, plan 12): the developer list, one request, status and notes.
  'homebase-feedback:read',
  'homebase-feedback:write',
  'tool-registration:read',
] as const
export const ToolScope = z.enum(ToolScopes).describe('A permission granted to an outside tool, in the form <area>:<read|write>.')
export type ToolScope = z.infer<typeof ToolScope>

/**
 * Permitted users (migration 073; plain emails since repository patch 80, Nov 23, 2026). The contract holds no list of
 * addresses: it is published to outside developers (the kit's API reference is built from it). The API checks each
 * email against the KR Homebase accounts in the database (`TOOL_PERMITTED_USER_UNKNOWN`), and the registration form
 * offers the accounts the API lists (`GET /v1/tools/permitted-user-choices`).
 */
export const TOOL_PERMITTED_USERS_MAX = 50
export const ToolPermittedUserEmail = z.string().trim().toLowerCase().max(254).email()
  .describe('A sign-in email of a KR Homebase account, in lowercase.')
export const ToolPermittedUsers = z.array(ToolPermittedUserEmail).max(TOOL_PERMITTED_USERS_MAX)
  .refine((emails) => new Set(emails).size === emails.length, 'Choose each permitted user once.')
  .describe('The exact sign-in emails allowed to open this registered tool and make frame calls. Each must be an active KR Homebase account.')
export type ToolPermittedUserEmail = z.infer<typeof ToolPermittedUserEmail>
export type ToolPermittedUsers = z.infer<typeof ToolPermittedUsers>

/** One account the super admin may add to a tool's permitted users. */
export const ToolPermittedUserChoice = z.object({
  email: z.string().describe("The account's sign-in email, in lowercase."),
  name: z.string().describe("The person's name, or the email when the account has no person record."),
  isDeveloper: z.boolean().describe('True when the account holds developer_tools read now (Internal Developer or Super Admin role set).'),
})
export type ToolPermittedUserChoice = z.infer<typeof ToolPermittedUserChoice>

/** The accounts a registration may permit, for the registration form. */
export const ToolPermittedUserChoicesData = z.object({
  users: z.array(ToolPermittedUserChoice).describe('Every active KR Homebase account, by name.'),
  defaultEmails: z.array(z.string()).describe('The permitted users a new registration gets when none are chosen: the active accounts that hold developer_tools read.'),
})
export type ToolPermittedUserChoicesData = z.infer<typeof ToolPermittedUserChoicesData>

/** The latest SDK archive stored in R2; the ZIP itself is served by the adjacent download route. */
export const ToolSdkData = z.object({
  version: z.string().describe('The stored tool kit semantic version.'),
  fileName: z.string().describe('The versioned ZIP file name.'),
  size: z.number().int().nonnegative().describe('The ZIP size in bytes.'),
  uploadedAt: z.string().describe('When the ZIP was uploaded to R2, as an ISO timestamp.'),
}).describe('Metadata for the latest tool kit archive stored in KR Homebase.')
export type ToolSdkData = z.infer<typeof ToolSdkData>

/** The R2 latest pointer written alongside a versioned SDK archive. */
export const ToolSdkPointer = z.object({
  version: z.string().describe('The semantic version of the ZIP.'),
  fileName: z.string().describe('The ZIP file name.'),
  key: z.string().describe('The versioned R2 key below tool-sdk/.'),
}).describe('The latest tool kit version pointer stored in R2.')
export type ToolSdkPointer = z.infer<typeof ToolSdkPointer>

/** Icons a tool may show in the menu. The same names as the menu icons in apps/web (KRHomebaseIcon). */
export const ToolIconNames = [
  'dashboard',
  'leads',
  'contacts',
  'matters',
  'billing',
  'tasks',
  'accounts',
  'documents',
  'communications',
  'reports',
  'settings',
  'attendance',
  // KR Homebase's default tool icon (an orange diamond): used when a tool serves no icon of its own.
  'tool',
] as const
export const ToolIcon = z.enum(ToolIconNames).describe('Icon drawn beside the tool in the left menu.')
export type ToolIcon = z.infer<typeof ToolIcon>

/** Whether a tool appears and may call the API. A disabled tool is hidden and every call it makes is refused. */
/**
 * Dashboard widgets (Settings and Dashboard plan, section 5, stage 3). The same definition serves KR Homebase's own
 * widgets and outside tools' widgets; `packages/tool-sdk/src/types.ts` writes it out again (the kit has no
 * dependencies) and `contractSync.test.ts` there keeps the two equal.
 */
export const WidgetSizes = ['small', 'medium', 'wide'] as const
export const WidgetSize = z.enum(WidgetSizes).describe('Card size on the Dashboard: small and medium take one column, wide takes two.')

export const WidgetRequirement = z.object({
  resource: z.string().describe('Permission resource, for example attendance.'),
  action: z.enum(['create', 'read', 'update', 'delete']).describe('Permission action.'),
})
export type WidgetRequirement = z.infer<typeof WidgetRequirement>

export const WidgetDefinition = z.object({
  id: z.string().regex(/^[a-z][a-z0-9-]{1,47}$/).describe('Stable id, lowercase with dashes; the card is data-kr-id="dashboard-widget-<id>".'),
  title: z.string().min(1).max(40).describe('Card title.'),
  description: z.string().max(200).describe('One line shown in User Settings → Dashboard.'),
  size: WidgetSize,
  defaultEnabled: z.boolean().describe('Shown for someone who has not chosen yet.'),
  defaultOrder: z.number().int().min(0).max(1000).describe('Place on the Dashboard before the person reorders it; lower comes first.'),
  requires: WidgetRequirement.optional().describe('Permission the person needs before the widget is offered.'),
  refreshSeconds: z.number().int().min(15).max(3600).optional().describe('How often the widget refreshes its data.'),
})
export type WidgetDefinition = z.infer<typeof WidgetDefinition>

export const ToolStatus = z.enum(['active', 'disabled']).describe('active: shown and allowed to call the API. disabled: hidden, and every call is refused at once.')
export type ToolStatus = z.infer<typeof ToolStatus>

/** Where a call came from: the frame (path A), the tool's server (path B), or a super admin changing the registration. */
export const ToolChannel = z.enum(['frame', 'server', 'admin']).describe('frame: the tool in the browser. server: the tool server through external-api. admin: a super admin changed the registration.')
export type ToolChannel = z.infer<typeof ToolChannel>

/** The id the API gives a tool when it is registered (`krt_` and 24 letters or digits). Public; it is not a secret. */
export const ToolClientId = z
  .string()
  .regex(/^krt_[A-Za-z0-9_-]{16,64}$/)
  .describe('The tool client id given at registration, for example krt_Ab12Cd34Ef56Gh78Ij90Kl12. Public, not a secret.')

/**
 * The roles a tool can be shown to: the values `user.role` may hold (its CHECK list in docs/Schema_9.0). A person
 * holds one; a tool is shown to anyone whose role is on its list (any one of them). `super_admin` is always on the
 * list: the API adds it to every saved list (the requester, Nov 14, 2026).
 */
export const ToolRoleNames = ['super_admin', 'attorney', 'paralegal', 'staff', 'billing', 'client', 'external_cpa'] as const

/** Role names, as stored on the user account (for example `super_admin`, `staff`). */
const RoleName = z.enum(ToolRoleNames).describe('A role name as stored on user accounts, for example staff or super_admin.')

/**
 * A tool's own menu icon: SVG text of the "tool icon" type (`checkToolIcon` in `toolIcon.ts`: viewBox 0 0 24 24,
 * shapes only, fill and stroke none, currentColor, a hex color or a KR theme color, comments removed, at most 4000
 * characters). Stored as the standard text `checkToolIcon` writes.
 */
export const ToolIconSvg = z
  .string()
  .max(4000)
  .superRefine((value, context) => {
    const icon = checkToolIcon(value)
    if (!icon.ok) context.addIssue({ code: 'custom', message: icon.problem })
  })
  .describe('The menu icon of the tool: an SVG with viewBox="0 0 24 24", only g, path, circle, ellipse, rect, line, polyline and polygon, fill and stroke none, currentColor, a hex color (#e45e25) or a KR theme color (var(--kr-theme-orange)). Comments are removed.')

/** The route every tool must answer on its own origin (the kit's `TOOL_HEALTH_PATH`): `{ status, version }`. */
export const TOOL_HEALTH_PATH = '/health-check'

/** The route where a tool serves the list of KR Homebase calls it uses (the kit's `TOOL_CALLS_PATH`, kit 1.4.0). */
export const TOOL_CALLS_PATH = '/tool-calls.json'

/** The route where every tool serves its own menu icon (the kit's `TOOL_ICON_PATH`), a "tool icon" SVG. */
export const TOOL_ICON_PATH = '/tool-icon.svg'

/** An IPv4 or IPv6 address the tool server calls from. Ranges are not supported. */
const IpAddress = z
  .string()
  .trim()
  .min(2)
  .max(45)
  .regex(/^[0-9A-Fa-f:.]+$/)
  .describe('One IPv4 or IPv6 address the tool server calls from. Ranges are not supported.')

/**
 * The address of the tool's screen. Must be https, except http://localhost or http://127.0.0.1 for a developer
 * testing on their own computer. Its origin (scheme, host and port) is where the frame is allowed to load from
 * and the only origin whose messages the host page accepts.
 */
export const ToolEntryUrl = z
  .string()
  .trim()
  .max(500)
  .url()
  .describe('Full address of the tool screen, for example https://intake-tool.example.com/app. Its origin is the only place the frame may load from.')

/**
 * Two visibility options (repository patch 58, the requester, Nov 17, 2026; migration 058). They narrow who sees a
 * tool beyond its role list; the API applies them to the menu, the tool's health check and every call it makes.
 */
export const ToolLocalOnly = z
  .boolean()
  .describe('True: shown and usable only while KR Homebase runs on a development computer (pnpm dev, a localhost address). The deployed app treats the tool as not there.')
export const ToolDevelopersOnly = z
  .boolean()
  .describe('True: shown and usable only by people who hold developer_tools read (the Internal Developer role set; Super Admin holds every permission), whatever their role.')

/**
 * Sandbox only (repository patch 80, the requester, Nov 23, 2026; migration 080): the tool is built and tested against
 * the tool sandbox's made-up data only. Live KR Homebase treats it as not there for everyone, super admins included.
 */
export const ToolSandboxOnly = z
  .boolean()
  .describe('True: the tool may use the tool sandbox only. KR Homebase treats it as not there: no menu entry, no access token, and every call refused (tool_sandbox_only). Its sandbox secret still works.')

/**
 * Show Tool (repository patch 105, the requester, Dec 3, 2026; migration 105): whether the tool may be in the left menu.
 * False hides it from everyone's menu, super admins included. It is not an off switch (`status` is): calls, server
 * access and the sandbox secret keep working.
 */
export const ToolShowInMenu = z
  .boolean()
  .describe('False: the tool is in nobody\'s left menu, super admins included. It is not switched off: its calls, server access and sandbox secret keep working (status disabled is the off switch).')

/**
 * What can be wrong with a tool's list of calls (API patch 99). Every one but `list_not_read` stops the tool while KR
 * Homebase checks tools (stage 6, API patch 100, docs/05_Outside_Tools.md, section 4a); `list_not_read` pauses it when
 * no good list it may use is kept.
 */
export const ToolCallProblemKinds = ['no_list', 'list_not_read', 'number_changed', 'call_closed', 'call_unknown', 'call_not_listed'] as const
export const ToolCallProblemKind = z
  .enum(ToolCallProblemKinds)
  .describe(
    'no_list: the tool serves no list. list_not_read: it did not answer now. number_changed: a call has another number than the tool was built for. call_closed: a listed call is closed to tools. call_unknown: there is no such call. call_not_listed: the tool made a call that is not on its list.',
  )
export type ToolCallProblemKind = z.infer<typeof ToolCallProblemKind>

export const ToolCallProblem = z.object({
  problem: ToolCallProblemKind,
  call: z.string().nullable().describe('The call, for example GET /v1/contacts/{contactId}; null when the problem is the whole list.'),
  listed: z.number().int().nullable().describe('The number on the list of the tool, or null.'),
  current: z.number().int().nullable().describe('The number of the call now, or null when it is not open to tools.'),
  what: z.array(z.string()).describe('What changed, or why the list was not read, in plain words.'),
})
export type ToolCallProblem = z.infer<typeof ToolCallProblem>

/** A tool registration as a super admin sees it. Never includes the client secret or its hash. */
export const ToolRegistration = z.object({
  id: z.string().describe('Id of the registration row.'),
  clientId: ToolClientId,
  label: z.string().describe('Words shown in the left menu.'),
  description: z.string().describe('One-line purpose, shown as the menu tooltip.'),
  icon: ToolIcon,
  iconSvg: z.string().nullable().describe('The icon the tool serves at /tool-icon.svg, as read and checked at its last save; null when it has none (the built-in icon is shown).'),
  menuOrder: z.number().int().describe('Position among the outside tools in the menu; lower comes first.'),
  origin: z.string().describe('Origin of the tool screen (scheme, host and port), taken from entryUrl.'),
  entryUrl: z.string().describe('Full address of the tool screen.'),
  allowedRoles: z.array(z.string()).describe('Roles that see the tool in the menu and may use it.'),
  permittedUsers: ToolPermittedUsers.describe('Exact sign-in emails allowed to see and use this tool.'),
  localOnly: ToolLocalOnly,
  developersOnly: ToolDevelopersOnly,
  sandboxOnly: ToolSandboxOnly,
  showInMenu: ToolShowInMenu,
  scopes: z.array(ToolScope).describe('Permissions granted to the tool.'),
  status: ToolStatus,
  serverAccessEnabled: z.boolean().describe('True when the tool server may get access tokens (path B).'),
  serverIpAllowlist: z.array(z.string()).describe('When not empty, the only addresses the tool server may call from.'),
  hasSecret: z.boolean().describe('True when a client secret exists. The secret itself is shown only once, when it is made.'),
  secretCreatedAt: z.string().nullable().describe('When the current client secret was made (ISO time), or null.'),
  previousSecretValidUntil: z.string().nullable().describe('Until when the secret replaced last still works (ISO time), or null.'),
  createdAt: z.string().describe('When the tool was registered (ISO time).'),
  updatedAt: z.string().describe('When the registration last changed (ISO time).'),
  stoppedAt: z.string().nullable().describe('When KR Homebase shut the tool down because the calls it uses changed (ISO time), or null. Turning it back on clears it (stage 6, API patch 100).'),
  stoppedBecause: z.array(ToolCallProblem).describe('Why KR Homebase shut it down; empty when it did not.'),
})
export type ToolRegistration = z.infer<typeof ToolRegistration>

export const ToolIdParams = z.object({
  toolId: z.string().min(1).max(64).describe('Id of the registration row.'),
})
export type ToolIdParams = z.infer<typeof ToolIdParams>

/** What a super admin enters to register a tool. */
export const ToolCreateBody = z.object({
  label: z.string().trim().min(1).max(40).describe('Words shown in the left menu (up to 40 characters).'),
  description: z.string().trim().max(200).default('').describe('One-line purpose, shown as the menu tooltip.'),
  icon: ToolIcon.default('tool').describe('Built-in icon shown when the tool serves no icon of its own at /tool-icon.svg.'),
  menuOrder: z.number().int().min(0).max(9999).default(100).describe('Position among the outside tools; lower comes first.'),
  entryUrl: ToolEntryUrl,
  allowedRoles: z.array(RoleName).min(1).max(20).describe('Roles that see and may use the tool (any one of them). The API always adds super_admin.'),
  permittedUsers: ToolPermittedUsers.optional().describe('The exact sign-in emails allowed to use the tool, each an active KR Homebase account. Left out: the active accounts that hold developer_tools read. Empty: nobody.'),
  localOnly: ToolLocalOnly.default(false),
  developersOnly: ToolDevelopersOnly.default(false),
  sandboxOnly: ToolSandboxOnly.default(false),
  showInMenu: ToolShowInMenu.default(true),
  scopes: z.array(ToolScope).max(ToolScopes.length).default([]).describe('Permissions to grant. Empty means the tool can learn only who is using it.'),
  serverAccessEnabled: z.boolean().default(false).describe('True to let the tool server get access tokens (path B). A client secret is made and shown once.'),
  serverIpAllowlist: z.array(IpAddress).max(20).default([]).describe('Optional: the only addresses the tool server may call from.'),
})
export type ToolCreateBody = z.infer<typeof ToolCreateBody>

/** Changes to a registration. Every field is optional; a field that is left out keeps its value. */
export const ToolUpdateBody = z.object({
  label: z.string().trim().min(1).max(40).optional().describe('New menu words.'),
  description: z.string().trim().max(200).optional().describe('New one-line purpose.'),
  icon: ToolIcon.optional(),
  menuOrder: z.number().int().min(0).max(9999).optional().describe('New menu position.'),
  entryUrl: ToolEntryUrl.optional(),
  allowedRoles: z.array(RoleName).min(1).max(20).optional().describe('New list of roles (any one of them sees the tool). The API always adds super_admin.'),
  permittedUsers: ToolPermittedUsers.optional(),
  localOnly: ToolLocalOnly.optional(),
  developersOnly: ToolDevelopersOnly.optional(),
  sandboxOnly: ToolSandboxOnly.optional(),
  showInMenu: ToolShowInMenu.optional(),
  scopes: z.array(ToolScope).max(ToolScopes.length).optional().describe('New list of permissions. Replaces the old list.'),
  status: ToolStatus.optional(),
  serverAccessEnabled: z.boolean().optional().describe('Turn the server path on or off. Turning it off ends every access token at once.'),
  serverIpAllowlist: z.array(IpAddress).max(20).optional().describe('New address list. Empty allows any address.'),
})
export type ToolUpdateBody = z.infer<typeof ToolUpdateBody>

export const ToolRegistrationData = z.object({
  tool: ToolRegistration.describe('The registration.'),
})
export type ToolRegistrationData = z.infer<typeof ToolRegistrationData>

/** Registration-specific users returned only to the registered tool's server path. */
export const ToolPermittedUsersData = z.object({
  emails: ToolPermittedUsers.describe('Exact email addresses currently permitted to use this tool; an empty list denies all users.'),
})
export type ToolPermittedUsersData = z.infer<typeof ToolPermittedUsersData>

/** Reply to registering a tool. `clientSecret` is shown this once and never again. */
export const ToolCreatedData = z.object({
  tool: ToolRegistration.describe('The new registration.'),
  clientSecret: z.string().nullable().describe('The client secret, shown only in this reply. Null when the server path is off.'),
})
export type ToolCreatedData = z.infer<typeof ToolCreatedData>

export const ToolListData = z.object({
  tools: z.array(ToolRegistration).describe('Every registered tool, in menu order.'),
})
export type ToolListData = z.infer<typeof ToolListData>

export const ToolDeletedData = z.object({
  deleted: z.literal(true).describe('Always true. The registration and its access tokens are gone; its audit rows are kept.'),
})
export type ToolDeletedData = z.infer<typeof ToolDeletedData>

/** Making a new client secret. The old one can keep working for a short overlap so the tool server can switch. */
export const ToolSecretRotateBody = z.object({
  keepPreviousForHours: z.number().int().min(0).max(72).default(24).describe('Hours the old secret keeps working (0 to 72). 0 ends it at once.'),
})
export type ToolSecretRotateBody = z.infer<typeof ToolSecretRotateBody>

export const ToolSecretData = z.object({
  clientSecret: z.string().describe('The new client secret, shown only in this reply.'),
  previousSecretValidUntil: z.string().nullable().describe('Until when the old secret still works (ISO time), or null when it ended at once.'),
})
export type ToolSecretData = z.infer<typeof ToolSecretData>

/** One recorded call or change. Holds no request or reply bodies. */
export const ToolAuditEntry = z.object({
  id: z.string().describe('Id of the audit row.'),
  channel: ToolChannel,
  userId: z.string().nullable().describe('Signed-in person for frame and admin rows; null for server calls.'),
  method: z.string().describe('HTTP method, or the admin action (CREATE, UPDATE, ROTATE_SECRET, DELETE).'),
  path: z.string().describe('API path called, without the query.'),
  status: z.number().int().describe('Reply status code.'),
  requestId: z.string().describe('Request id, to match the API logs.'),
  createdAt: z.string().describe('When it happened (ISO time).'),
})
export type ToolAuditEntry = z.infer<typeof ToolAuditEntry>

export const ToolAuditData = z.object({
  entries: z.array(ToolAuditEntry).describe('The most recent entries, newest first (at most 200).'),
})
export type ToolAuditData = z.infer<typeof ToolAuditData>

/**
 * A tool as the left menu needs it. Only active tools the signed-in person may use are listed: their role is on the
 * tool's list, and the tool's local-only and developers-only options allow them (`toolRefusal` in the API).
 */
export const ToolMenuItem = z.object({
  clientId: ToolClientId,
  label: z.string().describe('Words shown in the left menu.'),
  description: z.string().describe('Tooltip text.'),
  icon: ToolIcon,
  iconSvg: z.string().nullable().describe('The icon the tool serves at /tool-icon.svg (checked), or null for the built-in icon.'),
  menuOrder: z.number().int().describe('Position among the outside tools.'),
  origin: z.string().describe('The only origin the frame may load from and whose messages the host accepts.'),
  entryUrl: z.string().describe('Address loaded in the frame.'),
  scopes: z.array(ToolScope).describe('Permissions the tool was granted (shown to the person for transparency).'),
})
export type ToolMenuItem = z.infer<typeof ToolMenuItem>

export const ToolMenuData = z.object({
  tools: z.array(ToolMenuItem).describe('Tools the signed-in person may use, in menu order.'),
})
export type ToolMenuData = z.infer<typeof ToolMenuData>

/**
 * The server path's token request. The idea is OAuth 2.0's client-credentials grant, written in this API's
 * JSON form and reply envelope (camelCase), so it is not a standard OAuth form post. The SDK sends it for you.
 */
export const ToolTokenBody = z.object({
  grantType: z.literal('client_credentials').describe('Always client_credentials.'),
  clientId: ToolClientId,
  clientSecret: z.string().min(20).max(200).describe('The client secret shown once at registration or rotation.'),
  scopes: z.array(ToolScope).max(ToolScopes.length).optional().describe('Optional: ask for fewer permissions than were granted. Left out, the token carries every granted permission.'),
})
export type ToolTokenBody = z.infer<typeof ToolTokenBody>

export const ToolTokenData = z.object({
  accessToken: z.string().describe('Send as Authorization: Bearer <accessToken>. Keep it on the server.'),
  tokenType: z.literal('Bearer').describe('Always Bearer.'),
  expiresIn: z.number().int().describe('Seconds until the token ends (900).'),
  scopes: z.array(ToolScope).describe('Permissions the token carries.'),
})
export type ToolTokenData = z.infer<typeof ToolTokenData>

/** Where an answer came from (the requester, Dec 3, 2026), so a tool can say when it shows sample data. */
export const ToolEnvironments = ['live', 'development', 'sandbox'] as const
export const ToolEnvironment = z
  .enum(ToolEnvironments)
  .describe('live: the deployed KR Homebase. development: KR Homebase on a development computer, which uses the live database. sandbox: the tool sandbox, made-up data, nothing is saved.')
export type ToolEnvironment = z.infer<typeof ToolEnvironment>

/** Who is calling: the tool, and for the frame path the signed-in person. Any tool may read this. */
export const ToolContextData = z.object({
  tool: z
    .object({
      clientId: ToolClientId,
      label: z.string().describe('Menu words of the tool.'),
      scopes: z.array(ToolScope).describe('Permissions this call may use.'),
    })
    .describe('The calling tool.'),
  channel: z.enum(['frame', 'server']).describe('frame: called from the browser through the host page. server: called from the tool server.'),
  environment: ToolEnvironment,
  user: z
    .object({
      displayName: z.string().describe('Name of the person using the tool.'),
      role: z.string().describe('Role of that person.'),
      firmName: z.string().describe('Firm name.'),
    })
    .nullable()
    .describe('The signed-in person for frame calls; null for server calls.'),
})
export type ToolContextData = z.infer<typeof ToolContextData>

/** How KR Homebase found a tool's health address. */
export const ToolHealthStates = ['ok', 'failed', 'not_checked'] as const
export const ToolHealthState = z
  .enum(ToolHealthStates)
  .describe('ok: the tool answered its health address. failed: it did not, or not as the kit asks. not_checked: a local address (localhost) the API cannot reach.')

/** The tool's raw answer, for the super admin's detail view. Never stored. */
export const ToolHealthResponse = z.object({
  status: z.number().int().describe('HTTP status of the answer.'),
  contentType: z.string().nullable().describe('Its Content-Type header.'),
  body: z.unknown().describe('The answer: the parsed JSON, or its first 4096 characters as text when it is not JSON.'),
})
export type ToolHealthResponse = z.infer<typeof ToolHealthResponse>

/** The result of reading a tool's health route (`GET <origin>/health-check`). */
export const ToolHealthData = z.object({
  state: ToolHealthState,
  address: z.string().describe('The health route that was read.'),
  problem: z.string().nullable().describe('What was wrong, in plain words; null when the state is ok.'),
  version: z.string().nullable().describe('The version the tool reported, or null.'),
  toolKit: z.string().nullable().optional().describe('The tool kit the tool says it was built with (its health answer\'s meta.compatibility.toolKit, required since API patch 149), or null.'),
  checkedAt: z.string().describe('When it was read (ISO time).'),
  response: ToolHealthResponse.nullable().describe('The raw answer (super admin check only; null on the menu route or when nothing answered).'),
  calls: z
    .object({
      state: z.enum(['paused', 'stopped']).describe('paused: its list of calls could not be read, and no good list says it may run; it works again once the list is read. stopped: KR Homebase shut it down because the calls it uses changed.'),
      problems: z.array(ToolCallProblem).describe('Why.'),
    })
    .nullable()
    .optional()
    .describe('Menu route only, while KR Homebase stops plugins (stage 6): set when the plugin may not run now; null when it may. Left out elsewhere.'),
  icon: z
    .object({
      address: z.string().describe('The icon route that was read (<origin>/tool-icon.svg).'),
      svg: z.string().nullable().describe('The icon in its standard form when it passed the "tool icon" check, else null.'),
      problem: z.string().nullable().describe('Why there is no icon, in plain words; null when it passed.'),
    })
    .nullable()
    .describe('The tool icon as read with the super admin check; null on the menu route.'),
})
export type ToolHealthData = z.infer<typeof ToolHealthData>

/** One thing KR Homebase recorded while a tool was used. */
export const ToolCallWatchRecord = z.object({
  problem: z.enum([...ToolCallProblemKinds, 'ok']).describe('What was found; ok: the tool was used and nothing was wrong.'),
  call: z.string().nullable().describe('The call, or null when it is about the whole tool.'),
  listed: z.number().int().nullable().describe('The number on the list of the tool then, or null.'),
  current: z.number().int().nullable().describe('The number of the call then, or null.'),
  firstSeenAt: z.string().describe('When it was first seen (ISO time).'),
  lastSeenAt: z.string().describe('When it was last seen (ISO time).'),
})
export type ToolCallWatchRecord = z.infer<typeof ToolCallWatchRecord>

export const ToolCallWatchItem = z.object({
  toolId: z.string().describe('Id of the registration.'),
  state: z
    .enum(['ok', 'would_stop', 'not_read', 'not_checked'])
    .describe('ok: the tool would keep running. would_stop: KR Homebase would stop it. not_read: its list did not answer now, and its last good list (if any) is fine. not_checked: it runs on a computer KR Homebase cannot reach.'),
  kit: z.string().nullable().describe('The kit version on its list, or null.'),
  listedCalls: z.number().int().nullable().describe('How many calls its list has, or null when there is no list.'),
  savedList: z
    .object({
      kit: z.string().describe('The kit version on that list.'),
      calls: z.number().int().describe('How many calls that list has.'),
      readAt: z.string().describe('When that list was last read (ISO time).'),
    })
    .nullable()
    .describe('The last good list KR Homebase kept for its address; used when the list cannot be read. Null when none was kept.'),
  problems: z.array(ToolCallProblem).describe('What is wrong now: its list (or, when it cannot be read, the last good one) compared with the calls open now, and calls it made that are still not on its list.'),
  recorded: z.array(ToolCallWatchRecord).describe('What was recorded while it was used, newest first.'),
})
export type ToolCallWatchItem = z.infer<typeof ToolCallWatchItem>

/**
 * Whether KR Homebase stops plugins because of the calls they use (stage 6 of docs/05_Outside_Tools.md, section 4a; the
 * requester, Dec 4, 2026). watch: it records what it would do and stops nothing (stage 5). stop: it pauses or shuts
 * plugins down. Kept in the lookup settings row lk_kr_tool_call_check; no row means watch.
 */
export const ToolCallCheckMode = z.enum(['watch', 'stop']).describe('watch: record only, stop nothing. stop: pause or shut down a plugin whose calls changed.')
export type ToolCallCheckMode = z.infer<typeof ToolCallCheckMode>

/** The JSON in the lookup row lk_kr_tool_call_check. A missing or unknown mode reads as watch. */
export const ToolCallCheckSettings = z.object({
  schema: z.literal('kr-tool-call-check-v1').describe('Shape of this setting.'),
  mode: ToolCallCheckMode,
})
export type ToolCallCheckSettings = z.infer<typeof ToolCallCheckSettings>

/** Reads the stored setting text; anything that is not a known mode is watch. */
export function readToolCallCheckMode(text: string | null | undefined): ToolCallCheckMode {
  try {
    const value = JSON.parse(text ?? '{}') as { mode?: unknown }
    return value.mode === 'stop' ? 'stop' : 'watch'
  } catch {
    return 'watch'
  }
}

export const ToolCallCheckBody = z.object({ mode: ToolCallCheckMode }).strict()
export type ToolCallCheckBody = z.infer<typeof ToolCallCheckBody>

export const ToolCallCheckData = z.object({ mode: ToolCallCheckMode })
export type ToolCallCheckData = z.infer<typeof ToolCallCheckData>

export const ToolCallWatchData = z.object({
  mode: ToolCallCheckMode,
  checkReady: z.boolean().describe('False while migration 115 is not applied: Stop plugins cannot be chosen yet.'),
  tools: z.array(ToolCallWatchItem).describe('Every registered tool, in menu order.'),
  recording: z.boolean().describe('False while migration 114 is not applied: nothing is recorded or kept yet.'),
  checkedAt: z.string().describe('When the lists were read (ISO time).'),
})
export type ToolCallWatchData = z.infer<typeof ToolCallWatchData>

/** A health check before or after saving a registration: the tool address to check. */
export const ToolHealthCheckBody = z.object({
  entryUrl: ToolEntryUrl,
})
export type ToolHealthCheckBody = z.infer<typeof ToolHealthCheckBody>

export const ToolHealthParams = z.object({
  clientId: ToolClientId,
})
export type ToolHealthParams = z.infer<typeof ToolHealthParams>

/** Error codes the tool checks can return. `details.reason` says which check failed. */
export const ToolErrorCodes = ['TOOL_FORBIDDEN', 'TOOL_TOKEN_INVALID', 'TOOLS_UNAVAILABLE', 'TOOL_CALLER_REQUIRED', 'TOOL_GATEWAY_REQUIRED'] as const

/**
 * Header the host page adds to every call it makes for a tool in a frame (path A). Its value is the tool's
 * client id. The API then also applies the tool's permissions and role list to the call.
 */
export const TOOL_ID_HEADER = 'x-kr-tool-id'

/**
 * Header `krhomebase-external-api` adds to every request it forwards (path B), with the value
 * `TOOL_GATEWAY_VALUE`. The API accepts bearer tokens only on requests that carry it, and the web app removes
 * it from browser requests, so only the external-api Worker can set it.
 */
export const TOOL_GATEWAY_HEADER = 'x-kr-gateway'
export const TOOL_GATEWAY_VALUE = 'external-api'
