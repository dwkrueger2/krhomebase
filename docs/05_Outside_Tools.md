# Outside Tools: Design, Security and Operation
<small>Version 2.16</small><br>
<small>Updated Dec 23, 2026 6:01pm</small>

**Names** (the requester, Dec 3, 2026): KR Homebase's screens call these **Plugins**, and the left menu lists them under **Tools**, a heading that folds and opens no screen. The code, the routes, the addresses and the technical documents keep "outside tool".

**Headline:** other developers can add a tool to the left menu without a redeploy. A super admin registers the tool's address and grants it permissions. KR Homebase shows the tool in a sealed frame, in the workspace or popped out. The tool reaches data only through KR Homebase, and only within its grant.

**Status (Nov 9, 2026):** built in repository patch 16, API patch 6 and web patch 508. Not deployed. Steps are in section 7.

**The developer guide is `packages/tool-sdk/README.md`.** It ships inside the kit file given to developers. This document is for people working on KR Homebase itself.

**Kit releases (Nov 20, 2026):** the kit is its own version track (1.1.0 is its first release) and is published to the private GitHub repository `dwkrueger2/krhomebase-sdk` with `pnpm release:tool-sdk -PublishTo D:\Repos\krhomebase-sdk`. GitHub decides who may download it. The process: `packages/tool-sdk/AGENTS.md`, "Releasing the kit to developers".

---

## 1. Terms

| Term | Meaning here |
|---|---|
| Outside tool | A web page hosted by another developer and listed in the KR Homebase menu. |
| Frame | An `<iframe>`: a page shown inside another page. The tool's frame is sandboxed, meaning the browser limits what it may do. |
| Origin | Scheme, host and port of an address, for example `https://tool.example.com`. Browsers enforce rules per origin. |
| Host page | The KR Homebase page around the frame: the main window, or the pop-out window. |
| Bridge | The message exchange (`postMessage`) between the tool and the host page. |
| Client id | The tool's public id (`krt_...`). Not a secret. |
| Client secret | The tool server's password (`krts_...`). Shown once, stored only as a SHA-256 hash. |
| Access token | A 15-minute pass (`krtt_...`) the tool server gets with its secret. Stored only as a hash. |
| Permission (scope) | What a tool may do, as `<area>:read` or `<area>:write`. List: `ToolScopes` in `packages/contracts/src/tools.ts`. |
| `toolAccess` | A field on a route's `defineRoute()` that opens the route to tools (`'any'` or one permission). |

## Permitted users (repository patch 73, migration 073; plain emails since repository patch 80)

Each registration has a `permitted_users` JSON column containing exact sign-in email addresses. **No list of addresses is written in code or in the contract** (the requester, Nov 23, 2026, repository patch 80): the contract is published to outside developers (the kit's API reference is built from it), and kit 1.2.0's reference showed three staff emails because the contract held them as a fixed list. Now a permitted user is a plain email string, and the API checks each one on every save against the active KR Homebase accounts in the database (`user.is_active = 1`, `account_status = 'active'`); anything else is refused with 422 `TOOL_PERMITTED_USER_UNKNOWN`, the unknown emails in `details.emails`. The form's **Add a user** list comes from the same read (`GET /v1/tools/permitted-user-choices`, super admin: every active account by name, and the default ones). A new registration that names no users gets the active accounts that hold `developer_tools` read (the Internal Developer or Super Admin role set; the rule of the Homebase Feedback list's developer mark). On Nov 23, 2026 that is four accounts, one more than the three of the old fixed list; the super admin removes a chip to narrow it. `apps/api/src/features/tools/tools.test.ts` fails if any email address appears in `apps/api/openapi/openapi.json`. The Outside Tools form places **Permitted users** directly under **Roles**; selected addresses appear as removable chips (a saved address that is no longer an active account is marked red, and the API refuses to save it). An empty list denies everyone. This is a second gate in addition to role, local/developer visibility and permissions. It applies to the menu, tool health route and every frame API call, including super admins.

For a tool that has its own sign-in (such as Google OpenID Connect), its server may read only its own list using `GET /v1/tools/permitted-users`. The route requires server access and the `tool-registration:read` scope, uses the tool's own bearer token, returns no-store data, and does not permit frame access or reads of another registration. The SDK exposes `ServerClient.getPermittedUsers()`. The tool must fail closed if the request is refused or unavailable. Changing a registration list applies immediately to frame checks and to the next standalone sign-in/session validation.

## Sandbox only (repository patch 80, migration 080)

A third Shown option, **Sandbox only** (the requester, Nov 23, 2026). Why: Hello KRH, the kit's sample, asks for `contacts:read`, `matters:read`, `tasks:read` and `tasks:write` only for its sandbox tests; before this option only the tool's own code kept it off real data. Now it is KR Homebase's rule.

- **Column:** `workspace_tool.sandbox_only` (0 or 1, default 0; migration 080). Contract: `sandboxOnly` on `ToolRegistration`, `ToolCreateBody` (default false) and `ToolUpdateBody`.
- **What it does:** `toolRefusal` (`apps/api/src/features/tools/rules.ts`) refuses the tool to everyone, right after the active check, with `tool_sandbox_only`: no menu entry, its health check answers 404 as if it did not exist, and every frame call is refused (403 `TOOL_FORBIDDEN`). The token route gives it no access token, and the server gate (`platform/authGuard.ts`) refuses any token it still holds; ticking the box also ends its tokens at once.
- **How to see it run:** it is never in the menu. **Open in sandbox** beside the tool (Outside tools; Dec 3, 2026) makes a sandbox secret and opens the sandbox's page with the values filled in. They travel after the `#` of the address, which is never sent to a server; the page clears them at once and waits for Open tool. The tool itself never sees the secret: it lets the sandbox page stand in for KR Homebase.
- **What still works:** the **Sandbox secret** button. The sandbox (`krhomebase-sandbox-api`) has only made-up data, so the tool can be built and tested there with any permissions and can never reach live data.
- **Form:** the box sits in the Shown row beside Local development only and Developers only (`data-kr-element="tool-sandbox-only"`, with a tooltip); the tool list tags such a tool **sandbox only**.
- **Kit:** `sandboxOnly: true` in `defineTool` asks for it, and the registration sheet prints it on its `Shown:` line (in the next kit release; not in 1.2.0).
- **Tests:** `toolVisibility.test.ts` (the rule, and the menu, health check, frame call, token and late token through the API).

## Show Tool (repository patch 105, migration 105)

The checkbox **Show Tool**, first in the Shown row (the requester, Dec 3, 2026), for test tools that should not be in the menu.

- **Column:** `workspace_tool.show_in_menu` (0 or 1, default 1). Contract: `showInMenu` on `ToolRegistration`, `ToolCreateBody` (default true) and `ToolUpdateBody`.
- **Unticked:** the tool is in nobody's menu, super admins included. Only the menu route reads it.
- **It is not an off switch.** Calls, server access, the Sandbox secret and Open in sandbox keep working. **Status: disabled** is the off switch.
- **Form and list:** `data-kr-element="tool-show-in-menu"`; the list tags such a tool **not shown**. The kit has no field for it: it is the super admin's choice.
- **Test:** `toolVisibility.test.ts`.

## 2. The two paths

```text
Path A: tool in the browser (no secret)

  Tool page (its own origin, in a sandboxed frame)
     │ postMessage krh:request          ▲ krh:response
     ▼                                   │
  Host page (krhomebase.com)  components/shell/toolHost.ts
     │ fetch /api/v1/...  cookie + x-kr-tool-id      lib/toolRelay.ts
     ▼
  krhomebase-web ──service binding──▶ krhomebase-api   session check, then tool check (authGuard.ts)

Path B: tool server (client secret)

  Tool server ──https──▶ krhomebase-external-api    rate limit, safe headers only, adds x-kr-gateway
                              │ service binding
                              ▼
                         krhomebase-api   bearer token check, then tool check (authGuard.ts)
```

## 3. Security model

**Who may register.** Only `super_admin`. The registration routes declare `access: { roles: ['super_admin'] }`, and the API refuses everyone else (403). The screen is shown only to a super admin, but the API is the protection. No registration route has `toolAccess`, so a tool can never change its own grant.

**Who sees a tool.** The super admin ticks roles from the fixed list of roles an account can hold (`ToolRoleNames` in contracts, the `user.role` CHECK list). A person sees the tool when their role is **any one** of them (`toolUsableBy`). `super_admin` is always on the list (the requester, Nov 14, 2026): the API adds it to every saved list (`withSuperAdmin`), `toolUsableBy` honours it for rows saved earlier, and the form shows it ticked, grey and locked. A frame call still needs the person's own permission for each route.

**Shown options narrow it.** Migration 058 adds `local_only` and `developers_only`; migration 080 adds `sandbox_only`; migration 073 adds `permitted_users`, the JSON list of exact sign-in emails (see "Permitted users" above for the default). The registration form shows the permitted addresses as removable chips directly below Roles; removing every chip denies everyone. This email check also applies to super admins. **Local development only**: shown and usable only while the API runs under `pnpm dev` (`KR_APP_BASE_URL` a localhost address, `isDevelopmentServer` in `apps/api/src/platform/runtime.ts`); the deployed API treats the tool as absent. **Developers only**: shown and usable only by people who hold `developer_tools` read. **Sandbox only** (repository patch 80, migration 080; the requester, Nov 23, 2026): the tool may use the tool sandbox only, and KR Homebase treats it as not there for everyone, super admins and development servers included (see "Sandbox only" below). `toolRefusal` checks active state, sandbox-only, local-only, role, developers-only and permitted email for the menu, health check and every frame call. The server path has no person, so the role and email list do not restrict server calls; route scopes and server settings do.

**The tool's own icon.** A tool serves its own menu icon at `/tool-icon.svg` as SVG text of the "tool icon" type (`checkToolIcon`, written out in both `packages/tool-sdk/src/toolIcon.ts` and `packages/contracts/src/toolIcon.ts`, kept equal by the kit's sync test): `viewBox="0 0 24 24"`, only shape elements, only drawing attributes, `fill` and `stroke` `none`, `currentColor`, a hex color or a KR theme color (`var(--kr-theme-orange)`; the requester, Nov 15, 2026), comments allowed and removed, no text, styles, scripts, links, images, declarations or entities, at most 4000 characters without comments. The API reads and checks it on every registration save and stores the standard form beside the fallback icon name (default `tool`, KR Homebase's orange diamond) in the `icon` column (`<name> <svg ...>`; no migration). The web app checks it again and draws it from the checked elements with React (`components/ui/ToolSvgIcon.client.tsx`), never as HTML; a refused icon falls back to the built-in one.

**The health route and the icon route.** Every tool must answer `GET <origin>/health-check` with `{ "status": "ok", "version": "<tool version>", "meta": { "compatibility": { "toolKit": "<kit version>" } } }` and may add `"protocol": 1` (the kit's `healthDocument`). **The kit version is required** since API patch 149 and kit 1.5.0 (the requester, Dec 23, 2026: "let's put toolkit version in that compatibility. Let's make that a requirement"): an answer without it fails, Plugins shows the kit beside the version (**Check health**, **Details**), and the check before a deploy names an active tool without it as one that would stop, and a tool on an older kit in a note. The kit version is information; what keeps a tool working is still its call numbers (section 4a). and should serve its menu icon at `GET <origin>/tool-icon.svg`. The API reads both (`apps/api/src/platform/toolHealth.ts`), never the browser: only those fixed paths on the registered origin, `https` only, no redirects, no cookies, 5 seconds and 4096 bytes at most; a good health answer is reused for 60 seconds per Worker instance, a failure never; a `localhost` origin is not read (`not_checked`). Routes: `POST /v1/tools/registrations/health-check` (super admin, the form's **Check health**, with the raw answer for its **Details** dialog and the icon found; it does not block saving) and `GET /v1/tools/menu/{clientId}/health` (a person who may open the tool). The menu does not wait for it: `ExternalToolFrame` draws the frame at once and asks in the background; when the answer is `failed`, it replaces the frame with a notice (the problem, **Try again**, **Open anyway**). The icon is read again on every registration save and stored; the super admin never types it.

**Where a tool may be hosted.** The super admin enters the tool's address (the entry URL). The API keeps its origin. The address must be `https`, except `http://localhost` or `http://127.0.0.1` for testing. It must have no user name or password in it, and must not be this app's own origin (`KR_APP_BASE_URL`). That last rule matters: the frame is given `allow-scripts allow-same-origin`, which is safe only when the tool's origin differs from the app's.

**Path A (frame).**
1. The frame loads only the registered address. The sandbox allows scripts, forms, new tabs, downloads and the tool's own storage. It blocks changing the KR Homebase page's address and browser alert boxes. `allow=""` blocks camera, microphone and location, and the frame sends no referrer.
2. The host page accepts a message only when the browser reports it came from that frame's window and from the registered origin. The browser sets both values, so a page cannot fake them. Replies go only to that origin.
3. The host page checks the method and the path (`/v1/` only; no `..`, `//` or `\`). It then calls the API with the person's cookie and `x-kr-tool-id`. The tool never sees the cookie.
4. The API checks the session first, as it does for every call. It then checks that the tool exists and is active, that it is not local only on a deployed server, that the person's role and exact login email are on the registration lists, that a developers-only tool's person holds `developer_tools` read, and that the route's `toolAccess` is `'any'` or a permission the tool was granted. **A tool never sees more than the person using it.**
5. Another site cannot make the browser send the cookie with `x-kr-tool-id`. The cookie is `SameSite=Lax`, so the browser does not send it on another site's background requests, and a custom header from another site needs a CORS permission (cross-site request permission) that KR Homebase never gives.
6. **Host tools on their own domain, not on a `krhomebase.com` subdomain.** Browsers treat a subdomain as the same site, so a `SameSite=Lax` cookie would travel with its requests. The CORS rule above still blocks them, but a separate domain keeps two guards instead of one.

**Path B (server).**
1. The tool server trades its client id and secret for an access token at `POST /v1/tools/token`. A wrong secret and an unknown client id get the same answer, so the reply does not reveal which client ids exist. Secrets are compared in constant time.
2. The token carries the granted permissions, or fewer when the server asks for fewer. It lasts 15 minutes.
3. Only requests from `krhomebase-external-api` may use a bearer token. That Worker adds `x-kr-gateway: external-api`. The web app strips that header from every browser request (`apps/web/app/api/[...path]/route.ts`), and the API has no public address, so nothing else can set it.
4. Gateway requests never read a cookie. The gateway forwards only `accept`, `content-type`, `authorization`, `user-agent` and `x-request-id`, and removes `Set-Cookie` from replies.
5. The API checks the token, the tool (active, server access on, not local only on a deployed server), the caller's IP address (when the tool has an address list) and the route's permission.
6. **Rate limit:** about 120 calls a minute per token (or per address for the token request), counted per Cloudflare location.
7. On the server path, `toolAccess` is the only gate. A route's `access` roles do not apply, because there is no person. Open a route to tools only after deciding what a tool server may do there with no person present.

**Why the shared-key idea was changed.** The proposal was a shared key accepted only from certain domains. A key in browser code is public. A domain check holds only inside browsers, because a script outside a browser can claim any domain. So path A uses no key: trust comes from the registered origin and the person's session. The key (the client secret) exists only on path B, on the tool's server.

**Ending access.**
- Turning a tool off ends every call at once, on both paths.
- Turning server access off ends its tokens.
- Changing its permissions ends its tokens, so a token never carries a permission that was removed.
- A new secret can let the old one work for 0, 24 or 72 hours; 0 also ends the old tokens.
- Removing a tool deletes it and its tokens and keeps its activity record.

**Records.** Every tool call (both paths) and every super-admin change is written to `workspace_tool_audit`: channel, user (frame and admin rows only), method or action, path, status, request id and time. No request or reply bodies are written. The super admin sees the latest 200 rows per tool.

**What this does not protect against.**
- A tool that misuses data it was rightly given, for example by copying it elsewhere. Grant the fewest permissions that work, and register only developers the firm trusts.
- A tool page that is itself broken into. Turn the tool off.

## 4. What is open to tools today

- `GET /v1/tools/context` (`toolAccess: 'any'`). It tells the tool who is calling.
- `GET /v1/tools/permitted-users` (`tool-registration:read`, server path only). It returns only the current permitted-email list for the calling registration; callers must fail closed when the API or grant is unavailable.
- Homebase Feedback (Nov 14, 2026, the requester's choice): `GET /v1/homebase-feedback` and `GET /v1/homebase-feedback/{number}` (`homebase-feedback:read`), `PATCH /v1/homebase-feedback/{number}` and `POST /v1/homebase-feedback/{number}/notes` (`homebase-feedback:write`). The person's own permission (`developer_tools`) still applies on the frame path. The first tool to use them is `workers/feedback-viewer`, built with only the kit as a test of it; what it found about the kit is in its `README.md`.
- Approved Nov 21, 2026, all candidate GET routes are open. `contacts:read`: `GET /v1/contacts` and `GET /v1/contacts/{contactId}` (the latter includes full SSN and date of birth); `matters:read`: `GET /v1/clients` and `GET /v1/clients/{clientId}/matters`; `leads:read`: `GET /v1/leads` and `GET /v1/leads/{leadId}`; `tasks:read`: `GET /v1/tasks`, `GET /v1/tasks/{taskId}` and `GET /v1/tasks/{taskId}/notes`; `workstream:read`: `GET /v1/workstream`, `/v1/workstream/feed` and `/v1/workstream/{wsid}`; `billing:read`: all eight existing GET routes under `/v1/billing/`, including billing records, stored billing emails and PDFs, pay links and Stripe card-payment configuration; `timekeeping:read`: `GET /v1/timekeeping/team-status`, `/time-card`, `/clock-state` and `/employees`.

The following writes are open **only on the signed-in frame path**; existing person-specific roles, feature permissions and audit identity still apply. Server-path calls to these routes are refused even when a token contains the scope, because the server path has no person.

- `contacts:write`: `POST /v1/contacts`, `PATCH /v1/contacts/{contactId}` and `PATCH /v1/clients/status`.
- `matters:write`: `POST /v1/clients/{clientId}/matters`, `PATCH /v1/matters/{matterId}`, `GET /v1/matters/{matterId}/delete-check` and `DELETE /v1/matters/{matterId}`. The delete route still requires a super-admin viewer.
- `leads:write`: `POST /v1/leads`, `PATCH /v1/leads/{leadId}` and `POST /v1/leads/{leadId}/conversion`.
- `tasks:write`: `POST /v1/tasks`, `PATCH /v1/tasks/{taskId}`, `PUT /v1/tasks/{taskId}/assignees` and `POST /v1/tasks/{taskId}/notes`.
- `workstream:write`: `POST /v1/workstream`, `PATCH /v1/workstream/{wsid}`, `POST /v1/workstream/{wsid}/move`, `DELETE /v1/workstream/{wsid}` and `POST /v1/workstream/email`. Email preview and recipient helpers remain closed; email sending retains its existing role check.
- `timekeeping:write`: `PUT /v1/timekeeping/team-status`, clock-in, clock-out, missed-clock-out, punch create/update/void, time events, approval and reopen routes. Frame calls retain the employee's own/team/all Attendance checks.

- `billing:write` (the requester, Dec 3, 2026): `POST /v1/billing/clients/{clientId}/time-entries`, `DELETE /v1/billing/clients/{clientId}/time-entries/{entryId}`, `GET /v1/billing/time-entry-batches` and `GET /v1/billing/time-entry-batches/{batchId}`. See "Time entries written by tools" below. Every other billing write stays closed to tools.
- `workstream:read` also opens `GET /v1/workstream/{wsid}/comments` (Dec 3, 2026). Adding, changing and deleting comments stay closed.

`documents:write` remains `TBD`: the only existing document write route is `POST /v1/employee-documents` for private employee HR files, which is excluded; there is no general documents-write route. `documents:read` and `reports:read` remain `TBD` because no matching business routes are open.

Frame calls still require the signed-in person's route roles, fine-grained permission and existing own/team/all checks. Server calls have no person: route `access` roles and person permissions do not apply; `toolAccess` and the token's granted scope are the gate. Server handlers do not impersonate a person. In timekeeping, own/team/all are frame-person rules only; the server scope grants the tool a read-all view. A server time-card request must supply `employeeId`; `GET /clock-state` has no employee parameter and returns an empty no-person state with `canClock: false`.

**SDK download:** `GET /v1/tools/sdk` reports metadata from `DOCUMENTS` R2 `tool-sdk/latest.json` and its versioned ZIP; `GET /v1/tools/sdk/download` downloads the ZIP. These routes have no `toolAccess` and are limited to super admins and people with `developer_tools` read. Release preparation prints owner-run R2 upload commands; see `packages/tool-sdk/AGENTS.md`, "Storing a kit ZIP in KR Homebase".

Each business area opens its routes when it is built, by adding `toolAccess: '<area>:read'` or `'<area>:write'` to `defineRoute()`. `toolChannels: ['frame']` restricts write routes to signed-in frame calls. `tool-registration:read` is a server-only exception for a tool server to read its own registration's permitted-user list. A new permission is added to `ToolScopes` (contracts) and the kit's `TOOL_SCOPES` together; SDK source changes go through the separate distribution handoff and do not rebuild a released kit version. The generated `apps/api/openapi/openapi.json` describes the route's permission and any channel limit.

### Time entries written by tools (the requester, Dec 3, 2026)

The requester's choice: a tool uses the same route a person's save uses, one call per entry, with enough identification for the tool to track, retry, report and delete its own entries. Invoices and locked entries stay out of reach. Shapes and rules: `packages/contracts/src/toolBilling.ts`.

- **Identification.** Each entry carries a batch key, an entry key, its row number, and the name and SHA-256 of the file it came from. The file itself is never sent or kept. The entry's id is worked out from the tool, the batch key and the entry key, so the database itself refuses a second copy: a retry after a lost reply answers the entry already saved (`created: false`). No other tool can reach the same id.
- **Validation.** `toolTimeEntryProblem` (shared by the API and the sandbox): Delay Bill, Bill Next Invoice or Not Billable only; a real date; a description, category and staff member; a Time entry's amount equals hours times rate; 0 hours (a no-charge call or text) only as Delay Bill, which waits for an invoice at $0.00, or as Not Billable, a record only. The API adds: the client's own matter, an active staff account, and a batch that stays with one client and one file. 422 `VALIDATION_TOOL_ENTRY_REFUSED` names the field.
- **Own deletes.** A tool deletes only entries it saved (403 `VALIDATION_TOOL_ENTRY_NOT_OWN`), and only while they are on no invoice (409 `VALIDATION_BILLED_TIME_ENTRY_LOCKED`).
- **History.** The two batch routes answer only the calling tool's own batches. They also tell how many entries were saved, still exist, were deleted (in the tool or in Billing) and are on an invoice.
- **Where it is kept.** Columns that already existed, so there is no migration: `import_batch` (one row a batch; `source_system` is `tool:<client id>`; `notes` holds the client, the batch key and two counts) and `time_entry.source_system`, `source_record_id`, `import_batch_id`, `source_row_number`. The audit row is the entry's usual one, plus the tool and batch. The uploaded file is in no table and no log.
- **Frame only,** so the person's own billing role applies, and the audit names them.
- **Tests:** `apps/api/src/features/billing/toolEntries.test.ts`.

### The environment

`GET /v1/tools/context` answers `environment`: `live`, `development` (`pnpm dev`, which uses the live database) or `sandbox`, so a tool can tell the person which one they are in.

## 4a. Keeping tools safe when KR Homebase changes (the requester, Dec 3, 2026)

**The decision.** A tool that a KR Homebase change makes unsafe is shut down, the whole tool, the moment the change goes live. A super admin turns it on again after its developer fixes it. A tool with no list of the calls it uses, or that makes a call not on its list, is refused too.

**How.** Every call open to tools has a number. A change that could make an older tool fail or save the wrong data raises the number. A tool's list names the numbers it was built for; when they do not match, the tool is refused. There is one live API: staying on an old kit does not keep a tool on the old API.

| Change | Result |
|---|---|
| A new optional field, column or call; a rule made looser | Tools keep running |
| Something a call uses removed or renamed; a rule made stricter; a new required field; a field's meaning changed; not sure | The number goes up; tools built for the old number stop |

**The stages.**

1. **Number the calls. Built (repository patch 110, API patch 96).** `callNumber` on all 64 calls, the record `apps/api/openapi/tool-calls.json` with the tables each call uses, the log `apps/api/src/platform/toolCallChanges.ts`, and checks that fail on an unsettled change. Nothing is refused yet. Rules for programmers: `apps/api/AGENTS.md`, "Call numbers".
2. **Lists in the kit (1.4.0). Built (repository patch 111, API 97, web 645, kit 12); released when the requester uploads it.** A developer lists the calls and numbers a tool uses (`calls` in `defineTool`) and serves them at `<tool origin>/tool-calls.json`. The kit refuses a call that is not listed before it is sent (`CALL_NOT_LISTED`), and the command `krh-tool-calls` compares the list with a kit. Developers: guide section 5.4. Two choices: the numbers are typed by hand, so a newer kit can never approve an old tool by itself; and the list has its own route, because KR Homebase reads at most 4096 bytes of `/health-check`. KR Homebase does not read the route yet (stage 5).
3. **Lists for today's tools. Built and live for both tools in use (repository patch 112, Bulk Billing Entry 7; deployed Dec 3, 2026).** Made from each tool's code and compared with its recorded calls (`workspace_tool_audit`, read Dec 3, 2026).

   | Registered tool | Calls | List |
   |---|---|---|
   | KRH FB Viewer, and FBV (Local) | 5 | Written. A test compares it with the code. |
   | Bulk Billing Entry (live and sandbox copies) | 7 | Written. |
   | Hello KRH (turned off) | 8 | Not written. Done in a session in `D:\Repos\krhomebase-sdk`. |
   | Chat Scraper Tool (turned off) | none found | Not written; built on kit 1.0.0. Needs a newer kit and a list before it is turned on. |
4. **The check before a deploy. Built (repository patch 113, API patch 98).** `pnpm deploy:hot`, `deploy:warn` and `deploy:api` run it before the API is uploaded; `pnpm deploy:check-tools` runs it alone. It only reads.

   | It compares | With |
   |---|---|
   | The calls of the code in this folder | The live API's calls: the live version's deploy message names its commit, and git holds that commit's record |
   | Each active tool's `/tool-calls.json` | The new numbers. A tool with no list is judged by the calls KR Homebase recorded for it |
   | Waiting migrations (files not in `kr_schema_migration`) | The live tables: each is tried on an empty copy, in memory. It finds removed or renamed tables and columns, and stricter rules |

   | Answer | Hot deploy, `deploy:api` | Warn deploy |
   |---|---|---|
   | Safe | Goes on | Goes on |
   | Tools would stop (named) | Refused: use the warn deploy | Asks the requester to type `STOP TOOLS` |
   | Not sure, or the check failed | Refused, unless `-DeployUnchecked` | The same |

   Left out: tools that are turned off, sandbox only, or on a developer's computer. The deploy check shuts nothing down: a super admin turns off the named tools by hand, or stage 6 stops each one at its next call. After a deploy with `-AllowDirty` the next check is not sure, because the live code is not in git.
5. **Watch first. Live (repository patch 114, API patch 99, web patch 646; migration 114 applied and deployed Dec 3, 2026).** KR Homebase records which tools it would stop, and stops none. Since stage 6 the list is no longer read after every call (below).

   | Part | What it does |
   |---|---|
   | After each tool call (deployed API only) | Reads the tool's `/tool-calls.json` (remembered for 5 minutes; a failed read for 1) and compares it with the calls open now. This runs after the reply was sent, so nobody waits |
   | `workspace_tool_watch` | One row per tool, finding and call, with the first and last time seen. The same finding is written at most every 10 minutes per API copy |
   | `workspace_tool_call_list` | One row per tool: the last good list, its address and when it was read. Written after each real reading, at most every 5 minutes per API copy; an older reading never replaces a newer one. A tool moved to another address is not judged by its old address's list |
   | Plugins screen | A badge in Status (`calls ok`, `would stop`, `list not read`, `not checked`) and a **Calls** button that says why, and which good list is kept. Route: `GET /v1/tools/call-watch` (super admin, closed to tools) |

   | Finding | Would stop the tool |
   |---|---|
   | `no_list`: the tool has no list | Yes |
   | `number_changed`: a call's number is not the listed one | Yes |
   | `call_closed`, `call_unknown`: a listed call is closed, or does not exist | Yes |
   | `call_not_listed`: it made a call that is not on its list | Yes |
   | `list_not_read`: the tool did not answer just then | Not by itself. The tool is judged by its last good list, if one is kept (the requester, Dec 3, 2026) |

   Not judged: a tool on a developer's computer, and calls under `pnpm dev`. The rule is one function, `judgeNowOrSaved` (`apps/api/src/platform/toolCallWatch.ts`); stage 6 uses the same one.
6. **Turn it on. Built (repository patch 115, API patch 100, web patch 647, migration 115); it goes live as Watch only.** The requester's decisions (Dec 4, 2026):

   | When | What KR Homebase does |
   |---|---|
   | A person opens a tool (the frame's health check) | Reads its list fresh and keeps it as that person's list (`workspace_tool_open_list`), so their calls are judged by the version their browser loaded |
   | A tool's server gets a token | The same, kept as the list of `server` |
   | A tool makes a call | Judges it by the opener's kept list (else the last good list). No list is read while that list is fine |
   | The kept list says stop, or nothing is kept | Reads the list fresh once before acting, so a tool updated a moment ago is not stopped by its old list |

   | Found after that fresh read | Verdict |
   |---|---|
   | The fresh list is fine | Allowed; the fresh list is kept |
   | The fresh list says stop (a changed, closed or unknown call, a call not on it, or no list) | **Stopped**: status disabled, its tokens deleted, the reason saved (`workspace_tool.stopped_at`, `stopped_because`) and an audit row. Only a super admin turns it back on; the screen warns first but does not block |
   | The list cannot be read, and the kept list says stop, or nothing is kept | **Paused**: its calls are refused until the list can be read again. No super admin is needed |

   - **The switch** (Plugins screen, "Plugin calls"; `PUT /v1/tools/call-check`, super admin, saved in the `lookup` row `lk_kr_tool_call_check`): **Watch only** records the verdicts and refuses nothing, as stage 5; **Stop plugins** acts on them. No row means Watch only. Stop plugins is refused (409) until migration 115 is applied.
   - **What a person sees:** the plugin window says "{plugin} is stopped" or "{plugin} is paused" (with Check again) instead of the plugin; the Plugins screen shows "stopped by KR Homebase" with the reason. A refused call answers 403 `TOOL_FORBIDDEN` with reason `tool_stopped` or `tool_calls_not_read`.
   - **Not judged:** a tool on a developer's computer, and anything under `pnpm dev`.
   - The code: `apps/api/src/platform/toolCallCheck.ts` (`verdictOf`, `decideToolCall`, `decideToolOpening`, `actOnDecision`), called from `authGuard.ts` and the menu health and token routes.

**What no check can see:** a field whose meaning changed, or a rule made stricter in code. A person raises that number. The deploy check also does not see changed rows (for example a `lookup` row), tables reached through another Worker, a change to the page that frames a tool, or `pnpm --dir apps/api run deploy`, which skips it.

## 5. Where the code is

| Part | Location |
|---|---|
| Shapes, permission list, header names | `packages/contracts/src/tools.ts` |
| Developer kit and guide | `packages/tool-sdk/` (`README.md`, `src/frame.ts`, `src/server.ts`, `src/defineTool.ts`, `src/protocol.ts`, `examples/hello-tool/`) |
| Registration, menu, token, context and permitted-user routes | `apps/api/src/features/tools/` (`routes.ts`, `rules.ts`, `queries.ts`, `tools.test.ts`) |
| Tool checks on every request | `apps/api/src/platform/authGuard.ts` |
| Watching which tools would stop (stage 5) | `apps/api/src/platform/toolCallWatch.ts`, `toolCallList.ts`; `apps/web/features/tools/components/ToolCallWatchList.client.tsx` |
| Stopping and pausing tools, the switch (stage 6) | `apps/api/src/platform/toolCallCheck.ts`; the switch and notices in `OutsideToolsAdmin.client.tsx` and `ExternalToolFrame.client.tsx` |
| `toolAccess` field | `apps/api/src/platform/defineRoute.ts` |
| Server-path door | `apps/external-api/` (`src/gateway.ts`, `kr-external-api-wrangler.jsonc`) |
| Menu, frame, host bridge | `apps/web/components/shell/` (`navigation.ts`, `ExternalToolFrame.client.tsx`, `toolHost.ts`, `ApplicationShell.client.tsx`) and `apps/web/lib/toolRelay.ts` |
| Super-admin screen | `apps/web/features/tools/components/OutsideToolsAdmin.client.tsx` (under Settings, Application Settings) |
| Tables | `docs/Schema_9.0/migrations/Migration_Patch016_11_09_workspace_tools.sql`, Shown options: `Migration_Patch058_11_17_tool_visibility.sql`, `Migration_Patch080_11_23_tool_sandbox_only.sql` and `Migration_Patch105_12_03_tool_show_in_menu.sql`, permitted users: `Migration_Patch073_11_21_tool_permitted_users.sql`, watching: `Migration_Patch114_12_03_tool_watch.sql`, stopping: `Migration_Patch115_12_04_tool_call_check.sql` |

## 6. Tables

| Table | Holds |
|---|---|
| `workspace_tool` | One row per tool: client id, menu text, origin and address, roles and permissions (JSON lists), the Shown options `local_only` and `developers_only` (0 or 1, migration 058), `sandbox_only` (0 or 1, migration 080) and `show_in_menu` (0 or 1, migration 105), the permitted users (JSON list of emails, migration 073), status, server access, IP list, secret hashes, and when and why KR Homebase stopped it (`stopped_at`, `stopped_because`, migration 115). |
| `workspace_tool_token` | Server-path tokens: hash, tool, permissions, end time. Old rows are deleted when a new token is issued. |
| `workspace_tool_audit` | Calls and changes, no bodies. No foreign key, so rows outlive a removed tool. |
| `workspace_tool_watch` | What watching found (migration 114, section 4a, stage 5): tool, finding, call, the two numbers, first and last time seen. Rows go with a removed tool. |
| `workspace_tool_call_list` | The last good list of calls (migration 114): tool, address, kit version, the calls (JSON), when read. The row goes with a removed tool. |
| `workspace_tool_open_list` | The list read when each person opened the tool, or its server got a token (migration 115): tool, opener (user id or `server`), address, kit version, the calls (JSON), when read. Rows go with a removed tool. |

The API reads and writes these tables directly through its `krhomebase` D1 binding (`queries.ts`), not through the crud Worker. The crud Worker's table registry knows only the baseline tables. The API tests run the real migration file against an in-memory SQLite database (`apps/api/test/fakes.ts`).

## 7. Putting it live (the requester)

Run these in order from `D:\Repos\krhomebase`. Claude does not run them.

```powershell
$Repo = "D:\Repos\krhomebase"
$Db   = "krhomebase"
$Sql  = Join-Path $Repo "docs\Schema_9.0\migrations\Migration_Patch016_11_09_workspace_tools.sql"
Set-Location $Repo

# 1. Tables (writes to the live database)
pnpm.cmd exec wrangler d1 execute $Db --remote --file $Sql
pnpm.cmd exec wrangler d1 execute $Db --remote --command "SELECT name FROM sqlite_schema WHERE name LIKE 'workspace_tool%' ORDER BY name;"

# 2. API, then the external-api Worker, then the web app
pnpm deploy:api
pnpm deploy:external
pnpm build:web
pnpm deploy:web
```

3. Choose the server-path address, for example `tools-api.krhomebase.com`. Add it as a Custom Domain to `krhomebase-external-api` in the Cloudflare dashboard (Workers & Pages, the Worker, Settings, Domains & Routes), and record it in `docs/04_Deployed_Architecture.md`. Until then, path B is not reachable; path A works without it.
4. Build the release for developers: `pnpm release:tool-sdk -PublishTo D:\Repos\krhomebase-sdk` (the kit file, the guide, the changes, the API reference of the routes open to tools and the example, zipped and copied into the SDK repository's clone), then commit and push that clone, and give each developer's GitHub account access to the repository.
5. Register a test tool under Settings, Application Settings, Outside tools.

## 7a. Dashboard widgets

Added with Settings and Dashboard stage 3 (`docs/08_Settings_Dashboard_Plan.md`, section 5).

- **One definition** for KR Homebase's own widgets and outside widgets: `WidgetDefinition` and `defineWidget` in `packages/tool-sdk` (`src/types.ts`, `src/defineWidget.ts`), with the same shape in `packages/contracts/src/tools.ts` (`WidgetDefinition`, `WidgetSizes`), kept equal by the kit's sync test. A tool's manifest may list `widgets`.
- **Protocol additions** (version stays 1): display mode `widget` in `krh:init`, and `krh:set-height` from the frame (40 to 2000 pixels; the parser clamps it). The host (`apps/web/components/shell/toolHost.ts`) ignores the height for now.
- **Security:** an outside widget will run in the same sandboxed frame as a tool page (`TOOL_FRAME_SANDBOX` unchanged), with the same origin check and the same API relay, so it can do nothing a tool page cannot. A widget's `requires` only decides whether it is offered; every call it makes is still checked.
- **Not done:** registering outside widgets in KR Homebase (the `workspace_tool` row has no widget list) and drawing them on the Dashboard. Until then, the registration sheet lists them so the super admin knows they exist.

## 7b. The tool sandbox (the requester, Nov 23, 2026)

A separate Worker, `krhomebase-sandbox-api` (`apps/sandbox-api`), lets an outside developer build and test a tool with **no live data and no internal developer**. It answers every route open to tools with made-up sample data (one invented firm in `apps/sandbox-api/src/sampleWorld.ts`) and saves nothing. It has no database, bucket, key store or service binding, and no link to `krhomebase-api` (`src/isolation.test.ts`).

- **Frame tools:** the sandbox's host page (`GET /` on the sandbox's address) opens the tool in a frame with KR Homebase's `sandbox` attribute and answers the bridge as KR Homebase does (protocol 1), with a light or dark sample theme and a log of every message. The tool adds the sandbox's origin to `hostOrigins` and `frame-ancestors`.
- **Tool servers:** `POST /v1/tools/token` on the sandbox's address with the client id and the sandbox secret, then `/v1/...` with the token, exactly as on the server path. Write routes are refused there as they are in KR Homebase (`tool_channel_not_allowed`).
- **Sandbox secrets:** a super admin makes one on the Outside Tools screen (**Sandbox secret**, `POST /v1/tools/registrations/{toolId}/sandbox-secret`). It carries the tool's permissions at that moment and whether it permits anyone (a flag, never an email: since repository patch 80 the sandbox's `GET /v1/tools/permitted-users` answers its own made-up `example.com` staff), ends after 30 days, is shown once, and is recorded in the tool's Activity (`SANDBOX_SECRET`). It is signed with the secret `KR_TOOL_SANDBOX_SECRET` (the API and the sandbox only) and never stored; format in `packages/contracts/src/toolSandbox.ts`. It opens sample data only: it is useless against KR Homebase, and a real client secret is useless against the sandbox.
- **Held to the API:** `apps/sandbox-api/src/compliance.test.ts` (part of `pnpm check`) compares the sandbox with `apps/api/openapi/openapi.json`: the same routes open to tools, the same permission and channel limit, the same request bodies, replies that match the reference's schemas, and refusal codes the API lists. Opening, closing or changing a tool route fails `pnpm check` until the sandbox follows.
- **Go-live (the requester):** make one random value and set it as `KR_TOOL_SANDBOX_SECRET` on both Workers (`wrangler secret put`), deploy the API (the new route), then `pnpm deploy:sandbox`. The address is `TOOL_SANDBOX_ADDRESS` in the contracts (its `workers.dev` host until a Custom Domain is chosen).

## 8. Open items

- **Protected information (future enhancement; the requester, Nov 23, 2026).** `contacts:read` includes the full SSN and date of birth (`GET /v1/contacts/{contactId}`), on both paths; a tool server with that permission can read them for every contact. Outside tools will need this data, and today every tool developer is inside the firm, so it stays as it is for now. The suggested change: an **express permission to share protected information** (for example `contacts:protected`), separate from `contacts:read`, that the super admin ticks on purpose; without it, tool calls get the masked values (last four digits) the browser cache keeps. The same reasoning applies beyond SSNs: `workstream:read` hands over client communications and `billing:read` the financial record. In the end every permission is a decision to **trust the tool**, so the registration form's warnings and "Outside Tools: README First" (`docs/help-docs/05_Outside-Tools-README-First.md`, shown in a dialog on the Outside Tools screen) are the safeguard until then.
- **Keep tool permissions close (the requester, Nov 23, 2026).** Grant outside tools as few permissions as they need, and keep the deployment of outside tools and their permissions under tight control, until someone is assigned squarely to outside-tool security.
- **Tool review before going live (discussed Nov 23, 2026; not decided).** A code review and an automated (AI) check a tool must pass before registration help as an entry gate, but cannot bind code the developer hosts and can change later, and a leaked secret stays leaked. The controls that hold regardless are enforced by KR Homebase: less data per permission, frame tools over server tools, the server address list, refused calls in the audit, and volume warnings.

- **Page security settings:** the app sends no `Content-Security-Policy` yet. A `frame-src` list made from the registered origins would add a second guard on where frames may load from.
- **Audit retention:** `workspace_tool_audit` grows without limit. Decide how long to keep rows.
- **Schema documentation:** done in repository patch 139: `docs/Schema_9.0` was built from the live database and shows every `workspace_tool*` column and table, `permitted_users` included.
- **Built-in tools as packages:** each built-in menu item becomes its own `packages/tools/<name>` package declared with `defineTool` (agreed in principle; not started).
- **Kit delivery:** decided Nov 20, 2026: a release zip in the private GitHub repository `dwkrueger2/krhomebase-sdk` (`pnpm release:tool-sdk`). On a personal GitHub account every person given access can also push; a GitHub organization (free) allows read-only access. A private package registry can replace the zip later.
- **Routes for tools:** see the approved route list in section 4. `documents:read/write` and `reports:read` remain closed and are marked TBD in the registration form. The employee HR upload is excluded from `documents:write`. The kit's next release needs a refreshed API reference for the newly opened routes; do not rebuild released kit 1.1.0.
- **Protocol theme updates:** `krh:init` sends the theme once. A tool left open while the person changes theme keeps its old colors. Consider a `krh:theme` protocol message in a later kit release; report only, not implemented.
- **SDK R2 uploads:** `scripts/Release-ToolSdk.ps1` now prints the versioned ZIP and `latest.json` commands targeting `krhomebase-media-dev/tool-sdk/`; the requester reviews and runs them. The API serves only the pointer's validated `tool-sdk/` key.
- **Server path address:** `krhomebase-external-api` still has no Custom Domain (`docs/04_Deployed_Architecture.md` section 7), so a tool server (path B) cannot reach KR Homebase yet; the frame path works.
- **Tool signing keys (decided Nov 14, 2026: not now).** The idea: each tool holds a private key, its public key is stored at registration, and KR Homebase checks a signed nonce on the health route. Not built, because HTTPS to the registered origin already stops a plain man in the middle; a key would only add protection against a takeover of the tool's domain or hosting, and even then would not prove the page a person's browser loads; and every tool would need a server and key handling, ruling out static tools. If it comes back, consider signing the tool page itself or stricter pinning of the tool's address instead.
- **Health in the tools list:** the Outside tools screen checks a tool only on request (the form's Check health). A health column filled in the background, or a recorded last result, could follow.
- **Outside Dashboard widgets:** store a tool's widget list at registration, return it with the menu, and draw each in a sandboxed widget frame on the Dashboard, honoring `krh:set-height` (section 7a).
