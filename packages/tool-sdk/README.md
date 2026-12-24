# KR Homebase Tool Kit: Developer Guide
<small>Version 3.1</small><br>
<small>Updated Dec 23, 2026 6:01pm</small>

**Who this is for:** a developer building an outside tool for KR Homebase without access to the KR Homebase code.

**Kit version:** 1.4.2 (`TOOL_SDK_VERSION` in `@krhomebase/tool-sdk/version`). What changed in each release: `CHANGELOG.md`.

**What you build:** a web page you host yourself. A KR Homebase super admin adds it to the left menu. When someone opens it, KR Homebase shows your page in its workspace inside a sealed frame, and in its own window when the person pops it out. Your page reads and writes KR Homebase data only through this kit and only within the permissions the super admin granted.

---

## 0. Getting access

KR Homebase is private. Nothing about a tool is self-service: a KR Homebase super admin gives you the kit, registers your tool and grants what it may do.

1. **Get the kit.** The kit lives in the private GitHub repository `dwkrueger2/krhomebase-sdk`. Ask the super admin to give your GitHub account access. Once you have it, the repository's front page names the current version, and `releases/krhomebase-sdk-<version>.zip` holds the kit file (`krhomebase-tool-sdk-<version>.tgz`), this guide, `CHANGELOG.md`, the API reference (section 6) and the example tool. Without access, GitHub shows "Page not found"; that is GitHub hiding a private repository, not a broken link.
2. **Build and test on your own computer, against the tool sandbox** (sections 3 to 5 and 9). The sandbox answers every route open to tools with made-up sample data, so you never touch live data while you build. It needs a **sandbox secret** from the super admin (step 4).
3. **Send the registration sheet.** `registrationSheet(tool)` prints what the super admin types in: the label, description, version, your address, the roles and Shown options you suggest, the permissions you need and whether your own server will call KR Homebase. It holds no secret; email or chat is fine.
4. **The super admin registers the tool** in KR Homebase (Settings → Application Settings → Plugins → **Register tool**) and presses **Check health**, which reads your `/health-check` (section 5.3). KR Homebase then issues the tool's identity:

| Issued | What it is | How you get it |
|---|---|---|
| Client id (`krt_...`) | The tool's public name in KR Homebase. Not a secret. | The super admin sends it. It never changes. |
| Permissions | What the super admin ticked. It may be fewer than you asked for. | The super admin tells you. |
| Client secret (`krts_...`), server path only | The password your **server** uses to get 15-minute access tokens (section 7). | Shown **once**, on the super admin's screen, when **Server access** is ticked. The super admin sends it to you by a private channel (a password manager share, not plain email). KR Homebase keeps only a hash, so a lost secret cannot be shown again: ask for a new one. |
| External API address, server path only | Where your server calls. | The super admin sends it. |
| Sandbox secret (`krsbx1_...`) and the sandbox address | Opens the tool sandbox's sample data only (section 9), with your tool's permissions; never KR Homebase data. Works for 30 days. | The super admin presses **Sandbox secret** on your tool and sends it with the address. The tool may stay turned off in KR Homebase meanwhile. |

5. **A frame tool needs no key.** In the frame (path A), KR Homebase vouches for your page: your registered address plus the signed-in person. Nothing secret ever goes into your web page.
6. **Replacing the secret.** The super admin presses **New secret** and chooses how long the old one keeps working: 0, 24 or 72 hours (0 also ends the old tokens at once). Put the new secret in your server's secret store within that time.
7. **When you change your tool:** raise `version` in `defineTool` (the health route reports it). A new address, new permissions or a new role list are changes the super admin makes; send a new registration sheet. Turning a tool off, or removing it, ends its access at once.
8. **New kit versions** appear in the repository. Read `CHANGELOG.md` before you update. A new permission always comes with a new kit version.

## 1. How it works

| | Frame path (path A) | Server path (path B) |
|---|---|---|
| Runs | In the browser, inside the KR Homebase frame | On your own server, with no person present |
| Proves who it is | The KR Homebase page vouches for it: the signed-in person's session plus your tool id | Your client id and client secret, traded for a 15-minute access token |
| May do | What the super admin granted your tool **and** the person's role allows | What the super admin granted your tool |
| Kit entry | `@krhomebase/tool-sdk/frame` | `@krhomebase/tool-sdk/server` |
| Needs a secret | No | Yes, kept on your server only |

Most tools need only the frame path.

## 2. What you get from the super admin

| Item | Example | Secret? |
|---|---|---|
| Client id | `krt_Ab12Cd34Ef56Gh78Ij90Kl12` | No |
| KR Homebase address (your `hostOrigins`) | `https://krhomebase.com` | No |
| Permissions granted | `contacts:read` | No |
| Server path only: client secret | `krts_...` | **Yes.** Shown once. |
| Server path only: external API address | `https://<address the super admin gives you>` | No |
| Server path only: `tool-registration:read` permission | Required only when your server must read its registration's permitted email list | No |
| Sandbox secret, and the sandbox address | `krsbx1_...`, `https://krhomebase-sandbox-api.dankrueger.workers.dev` | **Yes**, but it opens sample data only. Ends after 30 days. |

The super admin needs from you: the label, description, version, your page's address (the entry URL), the roles it is for, the permissions you need, and whether you need the server path. `registrationSheet()` (section 5) prints this list, with your health and icon routes.

## 3. Install

The kit is delivered as a file, `krhomebase-tool-sdk-1.4.2.tgz`, inside the release zip (section 0). Copy it into your project and install it:

```powershell
pnpm add ./krhomebase-tool-sdk-1.4.2.tgz
```

`npm install ./krhomebase-tool-sdk-1.4.2.tgz` works too. The kit has no other dependencies. It ships JavaScript modules with TypeScript types.

| Import | Use |
|---|---|
| `@krhomebase/tool-sdk/frame` | `connectToHost`: your page in the browser |
| `@krhomebase/tool-sdk/server` | `createServerClient`: your server |
| `@krhomebase/tool-sdk/manifest` | `defineTool`, `registrationSheet`, `healthDocument`, `checkToolIcon` |
| `@krhomebase/tool-sdk/types` | Shared types and the lists of permissions and icons |
| `@krhomebase/tool-sdk/version` | `TOOL_SDK_VERSION`, the kit's version |
| `@krhomebase/tool-sdk/calls` | The calls open to tools and their numbers (section 5.4) |

The kit also installs one command, `krh-tool-calls` (section 5.4).

## 4. Your page in the frame (path A)

```ts
import { connectToHost } from '@krhomebase/tool-sdk/frame'
import type { ToolContext } from '@krhomebase/tool-sdk/types'

const host = await connectToHost({ hostOrigins: ['https://krhomebase.com'] })

const who = await host.api.get<ToolContext>('/v1/tools/context')
if (who.ok) console.log(who.data.user?.displayName)
else console.log(who.error.code, who.error.message)
```

- `connectToHost` waits for KR Homebase to answer (10 seconds by default). It throws `NOT_IN_FRAME` when your page is opened on its own, and `HOST_DID_NOT_ANSWER` when no trusted KR Homebase page answered.
- `host.api.get / post / put / patch / delete` call the KR Homebase API. Paths start with `/v1/`. Every call resolves to `{ ok: true, data, requestId, status }` or `{ ok: false, error: { code, message, details }, requestId, status }`. A refusal never throws.
- `host.mode` is `workspace` or `popout`.
- `host.setTitle('...')` sets the words in the pop-out window's title.
- `host.setDirty(true)` while your page holds unsaved work; `false` once it is saved. KR Homebase then warns before the window closes and asks before the person logs out. When KR Homebase ends the session itself (server maintenance, the idle limit), it leaves without asking: save as you go.
- `host.theme` holds the KR Homebase colors and fonts as `--kr-theme-*` values. They are already applied to your page's root element, so `color: var(--kr-theme-text)` matches KR Homebase. Pass `applyTheme: false` to skip that. They follow the person's light or dark theme. Always give a fallback (`var(--kr-theme-text, #1b2330)`), because your page draws before the values arrive.

| Use | `--kr-theme-*` names you may rely on |
|---|---|
| Text | `text`, `text-muted`, `text-inverse` (on a dark or colored fill) |
| Surfaces | `shell-surface` (the page), `card-surface`, `muted-surface`, `panel-background` |
| Lines | `line` |
| Signal colors | `orange` (KR Homebase's accent and the Save Changes button), `teal`, `accent`, `brand-primary`, `danger`, `success`, `warning` |
| Buttons | `button-primary-background`, `button-primary-hover-background`, `button-secondary-background` |
| Tables | `table-heading-light`, `table-heading-dark`, `table-row-background-1`, `table-row-background-2`, `table-row-hover`, `table-row-selected` |
| Type | `font-body`, `font-display`, `font-size-base`, `font-size-small`, `font-size-bigger`, `font-size-title` |

Other `--kr-theme-*` values may arrive too; they belong to single KR Homebase screens and may change without notice.

### Pop-out

The person can pop your tool out into its own window and close it again. Each time, KR Homebase loads your page again in the new place: in the main window's workspace, or in the pop-out window. **Your page starts fresh after every move.** Save work as you go, or keep it in your own storage, and use `setDirty` so the person is warned before closing unsaved work.

### What the frame allows

Your page runs from its own address, sealed off from KR Homebase. It may run scripts, use forms, open new tabs, download files and use its own cookies and storage. It may **not** change the KR Homebase page's address, show `alert`, `confirm` or `prompt` boxes (draw your own dialogs), or use the camera, microphone or location. Do not count on the clipboard: browsers may refuse `navigator.clipboard` in the frame, so also select the text so the person can press Ctrl+C. It never sees the KR Homebase session.

**The frame header.** If your page sends `X-Frame-Options`, remove it: KR Homebase cannot show the page. Send this header instead, so only the addresses you trust can frame your page: `Content-Security-Policy: ${frameAncestors(tool)}` (`frameAncestors` is in `@krhomebase/tool-sdk/manifest`; it reads your `hostOrigins`). A KR Homebase on a developer's own computer is `http://localhost:3011`.

**Opening a KR Homebase screen.** Your page may open a KR Homebase address in a new tab (`<a target="_blank" rel="noopener">`), built from `host.hostOrigin`. A client's Time & Fees is `<hostOrigin>/?section=billing:<clientId>&billingTab=time-fees`.

### Dashboard widgets

A tool may also offer small cards for the KR Homebase Dashboard. Describe each with `defineWidget` (also in `@krhomebase/tool-sdk/manifest`) and list them in `defineTool({ ..., widgets: [...] })`:

```ts
import { defineWidget } from '@krhomebase/tool-sdk/manifest'

export const openIntakes = defineWidget({
  id: 'open-intakes',          // lowercase with dashes; the card is data-kr-id="dashboard-widget-open-intakes"
  title: 'Open Intakes',       // up to 40 characters
  description: 'Intake forms still missing answers.',
  size: 'medium',              // small, medium (one column) or wide (two columns)
  defaultEnabled: false,       // shown before the person chooses?
  defaultOrder: 50,            // 0 to 1000; lower comes first
  requires: { resource: 'contacts', action: 'read' }, // optional
  refreshSeconds: 120,         // optional, 15 to 3600
})
```

A widget's page is your entry URL opened in display mode `widget` (`host.mode === 'widget'`). Keep it small, and call `host.setHeight(pixels)` (40 to 2000) when its content changes so the card fits. **Today KR Homebase lists outside widgets on the registration sheet only; drawing them on the Dashboard comes later.** Each person chooses their own widgets and order in Settings → User Settings → Dashboard.

## 5. Describe your tool

```ts
import { defineTool, registrationSheet } from '@krhomebase/tool-sdk/manifest'

export const tool = defineTool({
  name: 'intake-helper',
  label: 'Intake Helper',
  description: 'Checks new intake forms for missing answers.',
  version: '1.0.0',                  // reported by your health route (section 5.3)
  entryUrl: 'https://intake-helper.example.com/app',
  hostOrigins: ['https://krhomebase.com'],
  scopes: ['contacts:read'],
  roles: ['staff', 'paralegal'],     // optional suggestion (section 5.2)
  localOnly: false,                  // optional request: shown only under a local KR Homebase (section 5.2)
  developersOnly: false,             // optional request: shown only to KR Homebase developers (section 5.2)
  sandboxOnly: false,                // optional request: the tool sandbox only, never live data (section 5.2)
  icon: 'documents',                 // optional built-in fallback (section 5.1); left out: the default tool icon
  serverAccess: false,
  calls: { 'GET /v1/contacts': 1 },  // the calls it uses (section 5.4)
})

console.log(registrationSheet(tool)) // send this text to the super admin
```

`defineTool` checks the values and throws on the first problem. It grants nothing. Only the super admin grants permissions, and KR Homebase checks them on every call.

**Your address (entry URL)** must be `https`. `http://localhost` and `http://127.0.0.1` are allowed while testing. Your page may be loaded only from that address's origin (scheme, host and port), and KR Homebase listens only to messages from that origin. If the address changes, the super admin must change it in KR Homebase.

**Every tool serves two fixed routes on its origin** (static files are enough):

| Route | Serves | Section |
|---|---|---|
| `GET /health-check` (`TOOL_HEALTH_PATH`) | JSON `{ "status": "ok", "version": "1.0.0", "meta": { "compatibility": { "toolKit": "1.5.0" } } }` (required) | 5.3 |
| `GET /tool-icon.svg` (`TOOL_ICON_PATH`) | The tool's menu icon, a "tool icon" SVG (recommended) | 5.1 |

### 5.1 Your menu icon: `/tool-icon.svg`

Serve your tool's own menu icon at `GET <your origin>/tool-icon.svg`. KR Homebase reads it each time the super admin saves your registration (and shows it when they press **Check health**); nobody pastes it. Without one, or when it breaks the rules below, KR Homebase shows your `icon` fallback, or its default tool icon (an orange diamond) when you name none.

The icon must be of the **tool icon** type, which `checkToolIcon` (in `@krhomebase/tool-sdk/manifest`) checks; run it on your file in a test:

| Rule | Value |
|---|---|
| Root | One `<svg>` with `viewBox="0 0 24 24"`. `xmlns` may be given; `width` and `height` are dropped. |
| Elements | Only `g`, `path`, `circle`, `ellipse`, `rect`, `line`, `polyline`, `polygon`; at most 48. |
| Attributes | Shape positions (`d`, `cx`, `cy`, `r`, `rx`, `ry`, `x`, `y`, `width`, `height`, `x1`, `y1`, `x2`, `y2`, `points`) and `fill`, `stroke`, `stroke-width` (0 to 6), `stroke-linecap`, `stroke-linejoin`, `fill-rule`, `clip-rule`, `opacity`. |
| Colors | `fill` and `stroke` are `none`, `currentColor`, a hex color (`#e45e25`, `#fff`, or the 4- and 8-digit forms with transparency) or a KR Homebase theme color (`var(--kr-theme-orange)`, optionally with a hex fallback: `var(--kr-theme-orange, #e45e25)`). `currentColor` takes the menu's color (light, dark, selected) and is the usual choice. A theme color follows the light and dark themes. A hex color stays the same in every theme and on a selected row, so check that it reads on both. |
| Comments | `<!-- ... -->` comments are allowed anywhere and are **removed**: KR Homebase stores and draws the icon without them. They still count toward the 4096 bytes as served. |
| Not allowed | Text (draw letters as strokes), `style`, `class`, `id`, scripts, event attributes, links, images, declarations (`<?xml`, `<!DOCTYPE`), an unclosed comment, entities (`&...;`), single quotes. |
| Size | At most 4000 characters without comments, and 4096 bytes as served. |

Draw like the KR Homebase menu icons: a 24 by 24 grid, strokes of about 1.8, round caps and joins, about 2px clear at the edges. The example tool's `public/tool-icon.svg` is one.

### 5.2 Roles

Every KR Homebase account holds one role: `super_admin`, `attorney`, `paralegal`, `staff`, `billing`, `client` or `external_cpa` (`TOOL_ROLES` in `@krhomebase/tool-sdk/types`). The super admin ticks the roles your tool is for; a person holding **any one** of them sees it in the menu. `super_admin` is always included. `roles` in `defineTool` is your suggestion and is printed on the registration sheet. A frame call still needs the person's own permission for each route, whatever their role.

**Shown options.** Two boxes narrow who sees a tool beyond its roles. **Local development only** shows it only while KR Homebase runs on a developer's computer (`pnpm dev`); use it for a copy at a `localhost` address, because a local KR Homebase and the deployed one share the same tool list. **Developers only** shows it only to people who hold KR Homebase's Internal Developer permission. Ask for them with `localOnly: true` and `developersOnly: true` in `defineTool`; the sheet prints them on its `Shown:` line. A third box, **Sandbox only**, keeps the tool to the tool sandbox (section 9): KR Homebase treats it as not there for everyone (no menu entry, no access token, every call refused with `tool_sandbox_only`), while its sandbox secret keeps working. Ask for it with `sandboxOnly: true` while you build and test, especially when you ask for permissions only for your sandbox tests.

### 5.3 The health route: `/health-check` (required)

Every tool must answer `GET <your origin>/health-check` (`TOOL_HEALTH_PATH`) with JSON, no redirect, within 5 seconds and in at most 4096 bytes:

```json
{ "status": "ok", "version": "1.0.0", "protocol": 1, "meta": { "compatibility": { "toolKit": "1.5.0" } } }
```

`status` must be `ok` and `version` (1 to 40 characters) is your tool's version. `protocol` is optional; when given, it must be the bridge version KR Homebase speaks (1). **`meta.compatibility.toolKit` is required** (since kit 1.5.0): the kit version your tool was built with, for example `1.5.0`. KR Homebase refuses an answer without it, so the tool cannot be opened, and shows the kit on its Plugins screen. `healthDocument(tool)` (`@krhomebase/tool-sdk/manifest`) returns exactly this from your `defineTool` values and the installed kit; write it to a static file at build time, or answer it from your server. To report facts of your own (your mode, your deployment), pass them as the second argument, `healthDocument(tool, { mode: 'live' })`: they go into `meta` beside `compatibility`, which they can never replace. Do not write `{ ...healthDocument(tool), meta: {...} }`: that drops the kit version. Rebuild the static file whenever you move to a new kit. KR Homebase reads it from its own server (so no CORS header is needed):

- when the super admin presses **Check health** while registering (it must say "Answers, version ..."; **Details** shows your raw answer);
- each time a person opens your tool. The menu does not wait for it. If the answer is missing or different, KR Homebase shows a notice in place of your tool ("<label> is not answering", the problem, **Try again** and **Open anyway**). A good answer is reused for about a minute.

A `localhost` address is not read (the KR Homebase server cannot reach your computer); it counts as "not checked" and your tool loads.

### 5.4 The calls your tool uses: `/tool-calls.json`

KR Homebase keeps changing, and an old tool must never save wrong data. So every call has a **number**. When a change could make an older tool fail or save the wrong thing, the number goes up. Changes a tool can ignore (a new optional field, a looser rule) do not raise it.

**List every call your tool uses, with the number you built it for:**

```ts
import { callsDocument, defineTool } from '@krhomebase/tool-sdk/manifest'

export const tool = defineTool({
  // ...
  calls: { 'GET /v1/contacts': 1, 'POST /v1/leads': 1 }, // {} when it uses none
})
```

1. Write names as the API reference does: `GET /v1/contacts/{contactId}`, with the braces. The numbers are in `api-reference/tool-calls.json`.
2. Pass the list to the kit: `connectToHost({ hostOrigins, calls: tool.calls })`, and `createServerClient({ ..., calls: tool.calls })` on a server. A call you forgot is then refused on your own computer, as `CALL_NOT_LISTED`, with the line to add. The server client's own token call needs no line.
3. Serve the list at `GET <your origin>/tool-calls.json`, as JSON: `JSON.stringify(callsDocument(tool))`. Write the file when you build, beside `/health-check`. Include the calls of your page and of your server.

**Never copy new numbers without reading what changed.** The kit does not fill them in for you, on purpose: the number is your word that the tool was checked against that version of the call.

**Before moving to a newer kit, or when KR Homebase announces a change,** compare your list:

```powershell
# With the kit you have installed
pnpm exec krh-tool-calls public/tool-calls.json
```

```powershell
# With a newer release, before you install it
pnpm exec krh-tool-calls public/tool-calls.json --against ../krhomebase-sdk-1.5.0/api-reference/tool-calls.json
```

It also reads your live tool: give it `https://your-tool.example.com/tool-calls.json`.

| It says | Do this |
|---|---|
| Every call is up to date | Nothing |
| `FIX` | Read what changed, fix the tool, test it in the sandbox, then write the new number |
| `CLOSED` | Stop using the call |
| `UNKNOWN` | Correct the name, or use a newer kit |
| `OLDER` | Use a newer kit |

It ends with 0 (all up to date), 1 (something to fix) or 2 (could not compare), so your own checks can use it.

**What comes next.** KR Homebase refuses nothing for this yet. Later it will stop a whole tool that has no list, uses a call that is not on its list, or has an old number, from the moment the change goes live. A super admin turns it on again once it is fixed. Staying on an old kit does not keep an old call working: there is only one live KR Homebase.

## 6. Permissions

A permission is `<area>:read` (look) or `<area>:write` (create, change, delete). Ask for the fewest that work.

`contacts`, `leads`, `workstream`, `tasks`, `timekeeping`, `billing`, `matters`, `documents`, `homebase-feedback` (each `:read` and `:write`), `reports:read`, and `tool-registration:read` (server path only). A new permission comes with a new version of this kit.

- A route accepts tools only when KR Homebase opened it to them. **The API reference in the release zip** lists only those routes: `api-reference/API-REFERENCE.md` (to read: each route, the permission it needs, its parameters and its body) and `api-reference/openapi-tools.json` (the same routes as an OpenAPI 3.1 file, for a type generator). Each route's description ends with a line `Outside tools: ...` naming the permission it needs.
- **Routes open to tools today:** `GET /v1/tools/context` (any tool), `GET /v1/tools/permitted-users` (`tool-registration:read`, server path only, and only this registration's list), the Homebase Feedback routes, and the approved contacts, client/matters, leads, tasks, WorkStream, billing and timekeeping routes, every one listed in `api-reference/API-REFERENCE.md` in the release zip. WorkStream comments may be read (`workstream:read`) but not written. Frame calls retain the person's authorization checks. Server calls have no person and use the route's granted scope; time-card calls name an employee, while server clock-state returns no person's clock.
- **Check your grant yourself:** `GET /v1/tools/context` answers the permissions your call may use (`tool.scopes`), on both paths and in the sandbox, so you need not ask the super admin.
- A frame call also needs the person to be allowed: KR Homebase applies both your permissions and the person's role and login email. The super admin chooses permitted emails from the firm's KR Homebase accounts; an empty list denies everyone.

### 6.1 Saving Time & Fees entries (`billing:write`)

A tool with `billing:write` may save time, flat-fee and expense entries, one call each, see the ones it saved, and delete them. **Frame only**, so the signed-in person's own billing rights apply. It cannot mark an entry Billed, change an entry, or touch invoices, payments or trust.

| Call | What it does |
|---|---|
| `POST /v1/billing/clients/{clientId}/time-entries` | Save one entry. |
| `DELETE /v1/billing/clients/{clientId}/time-entries/{entryId}` | Delete one of your own entries that is not on an invoice. |
| `GET /v1/billing/time-entry-batches` (`?clientId=`, `?fileSha256=`) | Your own batches, newest first. |
| `GET /v1/billing/time-entry-batches/{batchId}` | One batch, with the entries that still exist. |

Every entry you save carries `tracking`:

```ts
const reply = await host.api.post('/v1/billing/clients/' + clientId + '/time-entries', {
  matterId, date: '2026-11-02', description: 'Drafted the will.', activityCategory: 'Drafting',
  kind: 'Time', hours: 1.5, rate: 200, amount: 300, billingStatus: 'Delay Bill', staffId,
  tracking: {
    batchKey,                 // one new UUID for each batch
    entryKey: 'row-1',        // different for every entry of the batch
    rowNumber: 1, rowCount: 24,
    fileName: 'entries.json', // the name only: the file itself is never sent
    fileSha256,               // SHA-256 of the file, so you can see whether it was used before
  },
})
// reply.data: { id, bcid, created, batchId }
```

- **Send it again when you are not sure.** After a time-out you cannot know whether the entry was saved. Send the same entry with the same `batchKey` and `entryKey`: if it was saved, KR Homebase answers that entry with `created: false` and saves nothing. You can also pick up an interrupted batch this way (the list gives its `batchKey`).
- **Retry** `BRIDGE_TIMEOUT`, `BILLING_UNAVAILABLE`, `RATE_LIMITED` and any HTTP 5xx. Other refusals need a change first.
- **Rules:** `billingStatus` is `Delay Bill`, `Bill Next Invoice` or `Not Billable`; the description, activity category and staff member are required; the date is a real day; hours are 24 or less, the rate 10,000 or less and the amount 1,000,000 or less, each with at most two decimals. By `kind`:

| `kind` | `hours` | `rate` | `amount` |
|---|---|---|---|
| `Time` | Above zero. A no-charge call or text may have 0 hours and a 0 amount, as `Delay Bill` (it waits for an invoice, at $0.00) or as `Not Billable` (a record only), never as `Bill Next Invoice`. | The hourly rate | Hours times rate, to the cent |
| `Flat Fee Service` | 0, unless `internalTimeTracked` is true | Any; KR Homebase saves 0 | The fee |
| `Expense Recovery` (filing fees, postage, printing, travel) | The quantity, above zero | The unit cost, above zero | Quantity times unit cost, to the cent. Never `internalTimeTracked`. |

  A broken rule is `VALIDATION_TOOL_ENTRY_REFUSED`, and `details.field` names the field. Read the client's matters, staff and rates from `GET /v1/billing/clients/{clientId}` (`billing:read`).
- **Work and costs a flat fee includes.** Time worked under a flat fee, or a cost the fee covers, is saved under that fee: it keeps its hours and rate as its value, but it is never billed and never goes on an invoice (the fee is billed). Name the fee in `includedInRef`, with exactly one of:
  - `{ bcid: 'BC4K9QW' }`, a flat fee already saved on the same matter (Billing shows its BCID; your own saved fee's reply gives it);
  - `{ entryKey: 'row-1' }`, a flat fee saved earlier in the same batch. Save a batch's fees before the work under them.

  A `Time` entry with `includedInRef` is Flat Fee Work, an `Expense Recovery` a covered cost. Send its hours (an expense's quantity) above zero, an amount of 0.00 and `Not Billable`; the rate (an expense's unit cost) is kept as its value, and a `Time` entry's rate of 0 is filled with the staff member's standard rate. A `Flat Fee Service` is never included in a fee. A fee that is not a flat fee of the entry's matter, or an entry key that names no fee saved before, is `VALIDATION_INCLUDED_FEE_NOT_FOUND` (`details.field` is `includedInRef`). Never send `includedIn` (an id: people's saves use it).

  ```ts
  // 2.5 hours of work under the flat fee saved earlier in this batch as row-1
  { matterId, date: '2026-11-03', description: 'Met with the client about the trust.', activityCategory: 'EP Work',
    kind: 'Time', hours: 2.5, rate: 0, amount: 0, billingStatus: 'Not Billable', staffId,
    includedInRef: { entryKey: 'row-1' },
    tracking: { batchKey, entryKey: 'row-2', rowNumber: 2, rowCount: 24, fileName: 'entries.json', fileSha256 } }
  ```

- **Reading the record (call 2 since kit 1.4.1).** In `GET /v1/billing/clients/{clientId}`, an entry with `includedIn` is work or a cost covered by that fee, at amount 0. Leave those entries out when you total hours or values, or count billable time. Each flat fee carries `includedHours`, `includedValue` and `includedExpenses`; an `Expense Recovery` entry's `hours` is a quantity, never time.
- **Not undoable.** Saving a batch cannot be taken back in one step; tell the person before they start. Entries on an invoice can no longer be deleted (`VALIDATION_BILLED_TIME_ENTRY_LOCKED`).
- **In the sandbox** nothing is saved, so the history always shows the one sample batch, and an `entryKey` in `includedInRef` is taken as named. The sample flat fee `BCSBX03` (client `cl_sbx_901`, matter `mat_sbx_901_1`) takes `includedInRef: { bcid: 'BCSBX03' }`; any other BCID is refused. An entry whose description contains `[sandbox fail]` is refused, to try your failure report.

## 7. Your server (path B)

**Not reachable yet:** KR Homebase's external API address for tool servers has not been published, so a server cannot call KR Homebase itself today. Build and test your server against the sandbox (section 9): it answers `POST /v1/tools/token` and the routes the same way. The super admin sends the real address once it exists.

```ts
import { createServerClient } from '@krhomebase/tool-sdk/server'

const kr = createServerClient({
  baseUrl: process.env.KR_EXTERNAL_API_URL!,     // from the super admin
  clientId: process.env.KR_TOOL_CLIENT_ID!,
  clientSecret: process.env.KR_TOOL_CLIENT_SECRET!,
})

const who = await kr.get('/v1/tools/context') // who.data.channel === 'server', who.data.user === null
const permitted = await kr.getPermittedUsers() // requires tool-registration:read; returns only this registration's list
```

When your server needs the emails currently permitted for its registration, grant `tool-registration:read` and call `kr.getPermittedUsers()`. It returns only this registration's list. Treat a failed reply as denied access; do not fall back to a local allowlist or allow the user through.

- **Calls never throw** (since kit 1.3.0). A refused token, a network failure and a time-out answer `{ ok: false, error, requestId, status }`, as in the frame. Only `getAccessToken()` throws (`ToolTokenError`, with `code`, `reason` and `requestId`). Each call waits `requestTimeoutMs` (30 seconds unless you set it).
- The client fetches a 15-minute access token on the first call, keeps it until a minute before it ends, and fetches a new one when needed. Its `scopes` option asks for fewer permissions than were granted.
- **Keep the client secret on your server only.** Use a secret store or an environment setting. Never put it in a browser page, the frame page, a log or a code repository.
- Calls are limited to about 120 a minute per token. Over the limit, the reply is `RATE_LIMITED` (HTTP 429); wait a minute.
- The super admin may also limit your server to a list of IP addresses.
- `getPermittedUsers()` reads the current allowed-email list for this tool's own registration. It requires server access and the `tool-registration:read` grant, and does not expose another tool's registration. Use it when the tool has its own sign-in; fail closed if the call fails.
- **New secret.** When the super admin makes a new secret, the old one usually keeps working for 24 hours. Switch to the new one in that time.

## 8. Errors

| Code | Means | What to do |
|---|---|---|
| `TOOL_FORBIDDEN` | A check failed. `details.reason` says which. | See the reasons below. |
| `TOOL_TOKEN_INVALID` | Server path: no token, wrong token, ended token, or wrong client id or secret. | The server client retries once on its own. Check the id and secret. |
| `UNAUTHENTICATED` | Frame path: the person is no longer signed in. | Ask them to sign in to KR Homebase again. |
| `TOOL_CALLER_REQUIRED` | A route for tools was called without a tool. | Call it through the kit. |
| `TOOL_GATEWAY_REQUIRED` | The token was requested from the wrong address. | Use the external API address. |
| `RATE_LIMITED` | Too many calls. | Wait a minute. |
| `VALIDATION_FAILED` | The body did not match what the route expects. | `details` lists the fields. |
| `BRIDGE_TIMEOUT`, `BRIDGE_CLOSED`, `BAD_PATH` | Made by the kit: no answer, disconnected, or a path outside `/v1/`. | Check the path; reload the tool. |
| `NETWORK_FAILED`, `REQUEST_TIMEOUT` | Made by the kit's server client: KR Homebase could not be reached, or did not answer in time. | Try again later. |
| `VALIDATION_TOOL_ENTRY_REFUSED`, `VALIDATION_TOOL_ENTRY_NOT_OWN`, `VALIDATION_TOOL_BATCH_MISMATCH` | A time entry broke a rule, is not one your tool saved, or reuses a batch key for another client or file. | Section 6.1. |
| `VALIDATION_INCLUDED_FEE_NOT_FOUND` | `includedInRef` names no flat fee of the entry's matter (or no fee saved earlier in the batch). | Section 6.1. |
| `VALIDATION_BILLED_TIME_ENTRY_LOCKED` | The entry you tried to delete is on an invoice. | Leave it; section 6.1. |

`details.reason` for `TOOL_FORBIDDEN`: `tool_unknown`, `tool_disabled`, `role_not_allowed` (the person's role may not use the tool), `user_not_allowed` (the person's email is not on the registration, or the list is empty), `developers_only` (the tool is shown only to Internal Developers), `tool_sandbox_only` (registered as Sandbox only: use the tool sandbox), `tool_local_only` (registered as Local development only: it works only in a KR Homebase run with `pnpm dev`), `route_not_open_to_tools`, `scope_not_granted` (`details.needs` names the permission), `tool_channel_not_allowed` (the route works on the other path only: write routes only in the frame, `GET /v1/tools/permitted-users` only from a server; `details.availableChannels` names it), `server_access_disabled`, `ip_not_allowed`.

`details.reason` for `TOOL_TOKEN_INVALID`: `token_missing`, `token_invalid`, `token_expired`, `secret_invalid`; in the sandbox also `secret_expired` and `sandbox_secret_outdated` (ask the super admin for a new sandbox secret).

Every reply has a `requestId`. Include it when you report a problem; it matches the KR Homebase logs.

## 9. Testing: the tool sandbox

The **tool sandbox** is a separate KR Homebase service that answers every route open to tools with made-up sample data: one invented firm whose contacts, client accounts, matters, leads, tasks, WorkStream entries, billing and time cards point at each other, so the ids you get from a list open the record. It has no KR Homebase data at all. Writes answer as if they were saved, but nothing is saved; every reply carries the header `x-kr-sandbox`. Its routes, permissions, request checks, reply shapes and refusals follow KR Homebase's own, and KR Homebase's tests fail whenever the two differ.

You need the tool's client id and a **sandbox secret** from the super admin (section 0), and the sandbox address, `https://krhomebase-sandbox-api.dankrueger.workers.dev`.

**A frame page (path A):**

1. Add the sandbox address to `hostOrigins` in `defineTool`, and, if your page sends a Content-Security-Policy, allow it in `frame-ancestors` beside `https://krhomebase.com`.
2. Serve your page, for example on `http://localhost:5173` (the sandbox can frame a `localhost` page; KR Homebase cannot).
3. Open the sandbox address in your browser. Type your page's address, the client id and the sandbox secret, choose the display mode (`workspace`, `popout`, `widget`) and the theme (light, dark), and press **Open tool**.
4. The sandbox frames your page with KR Homebase's own frame settings, answers `krh:hello` with `krh:init` and each `krh:request` from the sample data, and lists every message beside the frame. `/v1/tools/context` names a sample person; their permissions are your tool's. **Show which one you are in:** the same reply has `environment`: `sandbox` here, `live` in KR Homebase, `development` on a developer's computer (which uses the live database).

**A server (path B):** set `baseUrl` to the sandbox address and `clientSecret` to the sandbox secret in `createServerClient`; nothing else changes. `kr.getPermittedUsers()` answers the sandbox's own made-up staff (`example.com` addresses) when your tool permitted anyone when the sandbox secret was made, and an empty list when it permitted nobody. No real email is in a sandbox secret.

**What the sandbox shows that KR Homebase also does:** a permission your tool lacks is refused with `scope_not_granted`; a write from a server with `tool_channel_not_allowed`; an empty permitted-user list keeps the frame closed (`user_not_allowed`); a bad body with `VALIDATION_FAILED`. **What it does not show:** a person's own limits (the sample person may do everything your permissions allow), real dates moving on (the sample firm's "today" is fixed), and the rate limit.

When the tool works in the sandbox, host it at its https address and send the registration sheet; the super admin then opens it to people in KR Homebase.

## 10. Try the example

`examples/hello-tool` is a small working tool: it connects, asks who is using it, and shows the answer.

```powershell
$Example = "C:\path\to\hello-tool"   # copy the example folder out of the kit
Copy-Item .\krhomebase-tool-sdk-1.4.2.tgz $Example
Set-Location $Example
pnpm install
pnpm dev        # serves http://localhost:5173
```

Then open it in the sandbox (section 9) with the client id and sandbox secret the super admin gave you; the example already lists the sandbox in `hostOrigins`. Its health route and icon are `public/health-check` and `public/tool-icon.svg` (sections 5.3 and 5.1). `server-sync.mjs` shows the server path (`pnpm run sync`, with the three settings named at its top); point it at the sandbox address with the sandbox secret to try it today.

**For a framework app with its own server** (vinext or Next.js), see Hello KRH in the same repository as this kit, `hello-krhomebase/`: `HelloKRH-Web` (the frame page: `connectToHost` inside `useEffect`, the health route as a route, the frame header) and `HelloKRH-Server` (the server client in a Worker, with the secret as a Worker secret). It may still be built on an earlier kit; its own `README.md` says which.

## 11. Rules for every tool

1. Ask for the fewest permissions that work.
2. Answer the health route (section 5.3) whenever the tool can be used, and serve your icon (section 5.1).
3. Keep the client secret on your server only.
4. Show the person what your tool will change before it changes it.
5. Do not copy KR Homebase data elsewhere unless the firm has agreed to it in writing.
6. Save often. Your page restarts whenever it is popped out or back in.
