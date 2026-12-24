# KR Homebase Tool Kit: Changes

<small>Version 2.3</small><br>
<small>Updated Dec 24, 2026 2:29pm</small>

Each release of the kit, newest first. The kit's version is in its `package.json`, in `TOOL_SDK_VERSION` (`@krhomebase/tool-sdk/version`) and in the file names (`krhomebase-tool-sdk-<version>.tgz`, `krhomebase-sdk-<version>.zip`). The bridge between a tool and KR Homebase is protocol 1 in every release so far; a tool built with an earlier kit can still connect. From 1.4.0 on, each call has a number; see 1.4.0.

## Next release (not released yet)

**Changed (action needed only for a tool that uses one of these calls)**

- **`POST /v1/leads/{leadId}/conversion` is call 2.** A lead's WorkStream entries stay on the lead; they no longer move to the client. The client gets one entry that names the lead, and the lead's open tasks. `movedWorkstreamEntries` is always 0.
- **`POST /v1/leads`, `PATCH /v1/leads/{leadId}` and `POST /v1/contacts` are call 2.** A tool cannot set a lead's status to `proposal`: KR Homebase sets it when a proposal is sent.
- **`PATCH /v1/clients/status` is call 2.** It refuses some changes while a proposal is out.
- The kit's code is the same as in 1.5.0; only the numbers changed.

## 1.5.0 (Dec 23, 2026)

**Changed (action needed)**

- **The health route must say which kit your tool was built with.** `healthDocument(tool)` now answers `meta.compatibility.toolKit` (this kit's version) beside `status`, `version` and `protocol`. KR Homebase refuses a health answer without it ("The health route does not say which tool kit the plugin was built with"), so a tool that is not rebuilt cannot be opened once KR Homebase requires it. Rebuild your `/health-check` file with this kit and deploy it. Guide section 5.3.
- `healthDocument(tool, meta)` takes the tool's own facts as an optional second argument; they are kept beside `compatibility` and cannot replace it. If your health route spreads `healthDocument(tool)` and then writes its own `meta`, pass that `meta` as the argument instead.
- `ToolHealthDocument` has the required `meta` (`ToolHealthMeta`).
- The call numbers are the same as in 1.4.1 and 1.4.2.

## 1.4.2 (Dec 23, 2026)

**Changed**

- **The guide is current for a tool's time entries** (section 6.1). It now describes what KR Homebase and the sandbox already accept: `Expense Recovery` entries (quantity in `hours`, unit cost in `rate`, the amount their product), and work or costs a flat fee includes, named with `includedInRef` (the fee's `bcid`, or the `entryKey` of a fee saved earlier in the same batch; amount 0.00 and `Not Billable`). It also lists the refusal `VALIDATION_INCLUDED_FEE_NOT_FOUND` (section 8), says how to read covered entries in the billing record (call 2), and names the sandbox's sample fee `BCSBX03`.
- Nothing else. The code and the call numbers are the same as in 1.4.1, so a tool built with 1.4.1 does not need to be rebuilt.

## 1.4.1 (Dec 23, 2026)

**Changed**

- **`GET /v1/billing/clients/{clientId}` is call 2.** The billing record now holds Flat Fee Work: a time entry with `includedIn` is work, or a cost, covered by that flat fee. It is saved at amount 0 and never billed, but keeps its hours and rate as its value. A fee carries `includedHours`, `includedValue` and `includedExpenses`. `timeEntries[].kind` may be `Expense Recovery` (quantity in `hours`, unit cost in `rate`). An invoice may carry `includedWorkView` and `includedWorkOmitted`. **Before you list call 2:** if your tool totals hours or values, or treats every Time entry as billable time, leave the entries with `includedIn` out. Then change the number in your list. A tool still listing 1 keeps working for now, but KR Homebase's check before a deploy names it as a tool that would stop.
- The kit's code is the same as in 1.4.0; only the numbers (`TOOL_CALLS`, `tool-calls.json`) changed.

## 1.4.0 (Dec 3, 2026)

**Added**

- **The calls your tool uses.** Every call open to tools has a number (all start at 1), raised when a change could break an older tool. List the calls and numbers in `defineTool` (`calls`) and serve the list at `/tool-calls.json` (`callsDocument(tool)`, `TOOL_CALLS_PATH`). The registration sheet prints it. Guide section 5.4.
- `connectToHost` and `createServerClient` take `calls`: a call that is not on the list is answered `CALL_NOT_LISTED` and never sent.
- **The `krh-tool-calls` command** compares your list with the installed kit or a newer release, and says what changed.
- `@krhomebase/tool-sdk/calls`: the numbers, `toolCallOf` and `compareToolCallList`. The release's `api-reference/tool-calls.json` holds the same numbers.

**Changed**

- Nothing else. `calls` is optional, and a tool with no list works as before. **Add the list now:** KR Homebase will later refuse a tool with no list.

## 1.3.2 (Dec 3, 2026)

**Changed**

- KR Homebase and the sandbox accept a tool's `Time` entry with 0 hours and a 0 amount as `Delay Bill` too, not only as `Not Billable`, so a no-charge call or text can go on an invoice at $0.00. Guide section 6.1.
- The screen where the super admin registers a tool is now called **Plugins** (it was "Outside tools").
- The kit's code is the same as in 1.3.0. A tool built with an earlier kit does not need to be rebuilt.

## 1.3.1 (Dec 3, 2026)

**Changed**

- KR Homebase and the sandbox accept a tool's `Time` entry with 0 hours and a 0 amount when it is `Not Billable` (a no-charge call or text). Guide section 6.1. The kit's code is the same as in 1.3.0.

## 1.3.0 (Dec 3, 2026)

**Added**

- **`billing:write`** works now (it was listed but opened nothing). A tool may save Time & Fees entries one at a time, with tracking, list its own batches, and delete its own entries that are not on an invoice. Frame only. Entries may be Delay Bill, Bill Next Invoice or Not Billable; never Billed. Guide section 6.1.
- `environment` in `GET /v1/tools/context` (`ToolContext.environment`): `live`, `development` or `sandbox`, so a tool can say when it shows sample data.
- `frameAncestors(tool)` in `@krhomebase/tool-sdk/manifest`: the frame header for the addresses your tool trusts. The registration sheet prints those addresses too (`Trusts (hostOrigins):`).
- `GET /v1/workstream/{wsid}/comments` is open to tools with `workstream:read`. Writing comments stays closed.
- The server client has `requestTimeoutMs` (30 seconds unless you set it).
- The guide names Hello KRH as the framework sample (section 10), and how to open a KR Homebase screen in a new tab (section 4).
- `sandboxOnly` in `defineTool`: ask the super admin to tick **Sandbox only**, so KR Homebase treats the tool as not there (`tool_sandbox_only`) while its sandbox secret keeps working. The registration sheet prints it on its `Shown:` line.

**Changed**

- **The server client never throws.** A refused token, a network failure (`NETWORK_FAILED`) and a time-out (`REQUEST_TIMEOUT`) answer `{ ok: false, ... }` with the code, the details and the request id. If your server catches `TOKEN_REFUSED` errors, check `reply.ok` instead. `getAccessToken()` still throws, now a `ToolTokenError` with `code`, `reason` and `requestId`. A bad secret is not asked for twice.
- **The API reference is current** (64 routes) and replaces 1.2.0's, which was out of date on 27 routes. What changed in KR Homebase since 1.2.0:
  - **Tasks:** a task can belong to a WorkStream entry (`entry`; `workstreamWsid` on create) and an entry can have several tasks. A task for a client also makes a WorkStream entry when the tool holds `workstream:write` too. Descriptions may hold bold words, links and tags (`descriptionHtml`; `description` always holds the plain words). Giving a task another client or matter moves its entry, and needs `workstream:write` (`TASK_ENTRY_NOT_ALLOWED`).
  - **WorkStream:** entries carry `tasks` (with `tasks:read`), `commentCount` and a date that is locked when KR Homebase wrote the entry itself (`WORKSTREAM_DATE_LOCKED`); lists take more filters (`enteredByUserId`, `assignedUserId`, `mentionsUserId`, `from`, `to`, `openTasks`); notes are cleaned when saved and when answered.
  - **Bill to:** a matter, an invoice and a payment may name who is billed or who paid when that is not the client (`billTo`, `payerName`). The work and the account stay the client's.
  - **Contacts and leads:** a new contact or lead may take an address, a second phone, a website and a duplicate check (`CONTACT_POSSIBLE_DUPLICATE`); contacts carry their matters, related businesses and photo.
  - **Feedback:** a request's `kind` may be changed.
- The API reference lists a permitted user as a plain email string (`ToolPermittedUsersData.emails`); it no longer names any address. The kit's `ToolPermittedUsersData` was already `string[]`.
- A sandbox secret carries no email, only whether the tool permits anyone: in the sandbox, `getPermittedUsers()` answers the sandbox's own made-up staff (`example.com`), or an empty list. A sandbox secret made before this change is refused as outdated; ask for a new one.

## 1.2.0 (Nov 23, 2026)

**Added**

- **The tool sandbox.** Test a tool against made-up sample data, with no KR Homebase data and no internal developer. The super admin gives you a **sandbox secret** (`krsbx1_...`, 30 days) for your tool. A frame page opens in the sandbox's host page; a server uses `createServerClient` with the sandbox address and the sandbox secret. Guide section 9 is rewritten around it; sections 0 and 2 name the sandbox secret.
- `getPermittedUsers()` on the server client, with the new `tool-registration:read` permission (server path only): a server reads its own registration's permitted emails (`ToolPermittedUsersData`). An empty list means nobody may use the tool; treat a failed reply as no access.
- The API reference in the release zip lists every route open to tools (59), including the contacts, client and matter, leads, tasks, WorkStream, billing and attendance routes opened on Nov 21, 2026.
- The guide says how to read your own grant (`GET /v1/tools/context`), and its error section lists `tool_channel_not_allowed`, `tool_local_only`, `developers_only` and the token reasons.

**Changed**

- The WorkStream permission is `workstream:read` / `workstream:write` (it was `communications:read` / `communications:write`, which no route ever accepted). Stored grants under the old names are ignored, never converted.
- Write routes are open to tools in the signed-in frame only; a server call to one is refused with `tool_channel_not_allowed`.
- The example tool trusts the sandbox in `hostOrigins` and no longer asks for **Local development only**.
- The guide lists the open routes from the zip's own API reference instead of an internal document, and says plainly that the server path address is not published yet.

**Not in this release**

- A `krh:theme` protocol message: the host still sends the theme once in `krh:init`, so an open tool keeps its old colors after the person changes theme.

## 1.1.0 (Nov 20, 2026): the first release to the krhomebase-sdk repository

**Added**

- `TOOL_SDK_VERSION` (`@krhomebase/tool-sdk/version`): the kit's version, for a tool to report which kit it was built with.
- `defineTool` takes `localOnly` and `developersOnly`: a tool can ask for KR Homebase's **Local development only** and **Developers only** options, and `registrationSheet` prints them on a new `Shown:` line. They are requests; the super admin decides.
- The guide (`README.md`) gains section 0, **Getting access** (how to get the kit, how KR Homebase registers a tool and issues its client id and secret, how a secret is replaced), the list of KR Homebase theme colors a tool may use (section 4), and the API reference that ships beside the kit (section 6).
- The release zip carries an **API reference** that lists only the routes open to tools (`api-reference/API-REFERENCE.md` and `api-reference/openapi-tools.json`).

**Changed**

- `checkToolIcon` accepts what KR Homebase accepts since Nov 15, 2026: hex colors, KR Homebase theme colors (`var(--kr-theme-orange)`, with an optional hex fallback) and `<!-- -->` comments. A 1.0.0 kit refused these icons although KR Homebase showed them.
- The setDirty notes in the guide: KR Homebase asks before a person logs out with unsaved work, and leaves without asking when it ends the session itself.

**Fixed**

- The API reference wrote two route patterns with a regular expression flag in the text (`.../i`); it now writes them as plain patterns.

## 1.0.0 (Nov 9, 2026)

The first kit, sent as a file: the frame bridge (`connectToHost`), the server client (`createServerClient`), `defineTool`, `registrationSheet`, `healthDocument`, `checkToolIcon`, `defineWidget` and the shared types.
