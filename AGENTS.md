# KR Homebase Agent Guide (repository root)
<small>Version 2.94</small><br>
<small>Updated Dec 24, 2026 8:41pm</small>

## Agent Guide Index

- This file is the root guide for AI agents and programmers working in this repository. Read it first.
- **Two checkouts share this guide.** `D:\Repos\krhomebase` (branch `impeccable-11-09`) is the checkout Claude Code and a Codex project "krhomebase" works in. `D:\Repos\KrhomebaseGPT` (branch `GPTWork1`) is the checkout a separate GPT (Codex) agent works in and that GPTWork1 Codex project is "KrhomebaseGPT2". "Your checkout" below means the one your session was started in. Where a guide's command sample names one checkout's path, use the path of your checkout.
- Read and follow `AGENTS_01_version-procedures.md` for version and patch procedures. It applies to nearly every task that changes a file.
- Read and follow `AGENTS_02_commit-push-procedures.md` for commit and push procedures.
- Read and follow `AGENTS_03_documentation-standards.md` for Markdown document title, version, and updated-time requirements. It applies to every task that creates or changes a `.md` file.
- Read and follow `AGENTS_04_coding-style.md` for descriptive comments, JSDoc, CSS documentation, and JSX/HTML section markers.
- Read and follow `AGENTS_05_coding-style-tailwindcss.md` for Tailwind CSS, component-local style maps, CSS boundaries, and the existing-code preservation rule.
- Read and follow `AGENTS_06_d1-migration-procedures.md` for Cloudflare D1 SQL compatibility, foreign-key ordering, migration verification, and owner-applied migration procedures. **Every migration tracks itself** (the requester, Dec 1, 2026): on every database, a migration file opens with its own `kr_schema_migration` row as a plain `INSERT`, so it is recorded when it succeeds and fails when applied a second time (AGENTS_06, "The migration log").
- Read the nearest local guide to the files you are changing as well:
  - `apps/api/AGENTS.md` for routes, tests and API documentation.
  - `apps/external-api/AGENTS.md` for the public door for outside tool servers.
  - `apps/sandbox-api/AGENTS.md` for the tool sandbox (sample data for outside developers; no database).
  - `apps/ai-connector/AGENTS.md` for the AI connector (a staff member's own Claude or ChatGPT adding WorkStream entries).
  - `apps/web/AGENTS.md` for screens.
  - `packages/contracts/AGENTS.md` for the zod descriptions shared by both.
  - `packages/tool-sdk/AGENTS.md` for the outside-tool kit (its `README.md` is the guide for outside developers).
  - `packages/documents/AGENTS.md` for the printable billing documents shared by both apps.
  - `docs/Training/AGENTS.md` for the staff training modules. Read its section 4 when you change a screen too: a module may teach that screen.
- Read `docs/00_PromptMemoryStart.md` (response header, command format, strict rules), `docs/04_Deployed_Architecture.md` (what is deployed now) and `docs/01_Architecture_Proposal.md` (why the repository is built this way).
- Read a guide before starting work of the kind it covers. When two guides disagree, the stricter rule wins and the disagreement is reported to the requester.
- **The requester.** Throughout these guides, "the requester" means the coder or prompt writer who is giving the instructions in the current session. Every decision, approval, override or hand-off that a guide reserves for a person belongs to the requester, whoever that is. A guide never means one named person.

## Hard Rules (these override any request to do otherwise)

1. **Write only in your checkout; everything else is read-only.** Change files only in the checkout your session was started in (Agent Guide Index, "Two checkouts share this guide"). The other checkout may be read when needed; never write, edit, move, delete, commit, push or change branches there. So a session in `D:\Repos\krhomebase` writes there and never in `D:\Repos\KrhomebaseGPT`, and a session in `D:\Repos\KrhomebaseGPT` writes there and never in `D:\Repos\krhomebase`. **One stated exception** (the requester, Nov 20, 2026): `D:\Repos\krhomebase-sdk`, the local clone of the private repository `dwkrueger2/krhomebase-sdk`, holds the published tool kit and, since Nov 23, 2026 (the requester), the kit's Hello World sample `hello-krhomebase/` (Hello KRH). A session in `D:\Repos\krhomebase` may write there only through `pnpm release:tool-sdk -PublishTo D:\Repos\krhomebase-sdk` (`packages/tool-sdk/AGENTS.md`); Hello KRH is developed in a session started in `D:\Repos\krhomebase-sdk` (its own `AGENTS.md`, branch `main`), which treats this checkout as read-only. (The one move of Hello KRH from `standalone-sdk-tools/` to that clone, Nov 23, 2026, was made from this checkout at the requester's direction.) Rule 5 applies there too (the requester commits and pushes). **A second stated exception** (the requester, Dec 21, 2026): a session may write its own session number into the registry at the top of `I:\My Drive\002 Claude Handoff\handoff-log.md` ("Session names" below), and nothing else in that folder. `D:\Repos\krueger-richard-website` is older source material; read only from `apps\kr-homebase` and `apps\shared` (the workers), and never write there. Never read file contents under any folder named `private`, at any depth.
2. **No secrets.** `.env*` files may be read: the requester writes them with paths to key files, not the keys themselves. If a `.env*` value looks like a real secret, stop, do not repeat it, and tell the requester. Never read `.dev.vars*` (except `.dev.vars.example`, which holds names only), key files, or the contents of any folder whose path contains `private`. Folder and file names inside `private` may be listed. Secrets belong in Cloudflare Worker secrets (set by the requester with `wrangler secret put`) or in a git-ignored `private/` folder, never in a tracked file. If a tracked file appears to contain a secret, stop and tell the requester; do not copy or summarize the value.
3. **No client data.** `snapshots\` holds database dumps with real client data. It is git-ignored. Never read, print, copy or commit a dump.
4. **Database writes are given to the requester, not run.** Read-only wrangler commands (`SELECT`, `d1 list`, `d1 info`, `d1 export`) are allowed. Any `INSERT`, `UPDATE`, `DELETE`, `DROP`, `ALTER`, `CREATE`, `--file` import or migration is written out as a command for the requester to run (see `AGENTS_06`).
5. **No commits or pushes.** Allowed git: `status`, `log`, `diff`, `show`, `branch`. Not allowed: `commit`, `push`, `merge`, `rebase`, `reset`, `checkout` of files, `stash`. The requester commits and pushes (see `AGENTS_02`).
6. **Do not use the old live database** (`krhomebase_05_2026_v5`) unless the requester names it in the prompt. The databases are `krhomebase_dev` (source, read-only) and `krhomebase` (this repository).

## Response Header - Every Response

Since Dec 21, 2026 (the requester, repository patch 168), every chat in this repository, Claude Code or GPT (Codex), uses the same header as the requester's own shared rules ("Rules 1.3" since Dec 23, 2026, kept in their claude.ai Instructions and their global `CLAUDE.md`). If a session also has those rules, it follows them once; this section only fills them in for this repository. Begin every response with these four lines, not in a code block, each label in markdown bold so it stands out (the requester, Dec 23, 2026):

```text
<square> **Session:** <name> · <where> · **Git:** <branch>, pushed / not pushed (<what is waiting>)
**Matter:** KR Homebase (KRH) · **Folder:** <working directory>
**Subject:** <main goal of the chat> · **Detail:** <current subtopic and step>
**Response time:** <YYYY-MM-DD HH:MM> · **Handoff:** logged / not logged / n/a · Rules <version> · <source>
```

For example (as typed; the reply shows the labels in bold):

```text
🟦 **Session:** H-KRH.4a Open time fees · SMOKIN_ELISA (Home) · **Git:** impeccable-11-09, not pushed (2 commits ahead)
**Matter:** KR Homebase (KRH) · **Folder:** D:\Repos\krhomebase
**Subject:** Billing, Add Open Time & Fees · **Detail:** web patch 672, waiting on deploy
**Response time:** 2026-12-21 22:40 · **Handoff:** n/a · Rules 1.3 · CLAUDE.md
```

- **Check every value.** Write "unknown" rather than guess, and "n/a" when a part does not apply.
- **The square and `<where>`** come from the computer's name (PowerShell `$env:COMPUTERNAME`), never a guess:

  | Computer | Square | `<where>` | Name letter |
  |---|---|---|---|
  | `SMOKIN_ELISA` | 🟦 | `SMOKIN_ELISA (Home)` | `H-` |
  | `DAL-OFC-04` | 🟨 | `DAL-OFC-04 (Work)` | `W-` |
  | `Hampton_Quickbooks` | 🟫 | `Hampton_Quickbooks (QB)` | `Q-` |
  | Code in the Cloud (Linux, or no C: drive) | 🟪 | `Cloud` | `C-` |
  | Any other computer | none | ask the requester which machine it is | ask |

- **Git.** Always shown in this repository, because it is a coding project (the requester, Dec 23, 2026: "if it's a coding project I need to be able to see the branch"). The branch, then "pushed" when `git status -sb` shows nothing ahead and no changed files; otherwise "not pushed" with what is waiting, for example "(3 files, 2 commits ahead)". A Claude Code session shows `impeccable-11-09` and `D:\Repos\krhomebase`; a GPT session shows `GPTWork1` and `D:\Repos\KrhomebaseGPT`.
- **Response time** (the requester, Nov 25, 2026; format changed Dec 21, 2026): the computer's local time when the response is written, read from the clock (PowerShell `Get-Date -Format 'yyyy-MM-dd HH:mm'`), never guessed or copied from an earlier response. A session that cannot read the clock writes the date alone and says "time not read".
- **Source** (end of line 4): "CLAUDE.md" when the shared rules reached the session in a `CLAUDE.md` file (this repository's `CLAUDE.md` loads this guide), "claude.ai" when they came from the requester's account Instructions, "both" when both, and "AGENTS.md" when this guide is the only place the session read them (a GPT session).
- **Handoff** says whether this session's move between computers is written in the handoff log: logged, not logged, or n/a.
- **Rules version** is the version of the requester's shared rules that the session has (1.3 since Dec 23, 2026; it goes up when the requester changes them).

`docs/00_PromptMemoryStart.md` section 1 holds the commands for these values and the PowerShell command format (every command block starts with `Set-Location` and uses `$SetLocation` for the working path).

### Session names

- **The pattern.** `<letter>-KRH.<n> <short description>`: the letter from the table above, the code `KRH` for work in this repository (the requester, Dec 23, 2026; `WEB` is the K&R website, not KR Homebase), and `<n>` the next number for `KRH` in the registry at the top of `I:\My Drive\002 Claude Handoff\handoff-log.md`. A GPT (Codex) session uses the letter `G-` instead (`G-KRH.2`), so its sessions never take a Claude number. A session that cannot read the registry writes `?` for the number.
- **Claude Code sets the title** and writes the number back to the registry at once (the one write Hard Rule 1 allows there). A session that cannot set its own title reminds the requester to rename it.
- **Forks add a letter.** `H-KRH.4a`, then `H-KRH.4b`; they take no new number. One topic per chat.

## Closing a Chat or Fork

The requester (Dec 2, 2026) may close a chat or a fork, so that nobody keeps typing in it by mistake.

1. **When.** The requester says to close this chat, session or fork ("close", "close this chat", "close the fork"), or says that the work of this fork or chat is completed. "Close" about something else (a dialog, a file, a pull request) is not this. When it is not clear, ask.
2. **The closed name.** A closed session gets an X in front of its letter: `H-KRH.4a` becomes `XH-KRH.4a`. Claude Code sets the new title; a session that cannot set it reminds the requester to rename it.
3. **What to answer.** After the four header lines, a bullet summary in plain language of the work done in this chat or fork, then bullets for anything not finished: not committed, not deployed, not tested, or set aside. Nothing new is started. A fork, side session or split-off ends with these two lines, in bold, naming the session to go back to, with nothing after them (the requester's shared rule 7; the red squares replaced the red circles on Dec 21, 2026):

   **🟥 THIS FORK'S TASKS ARE COMPLETE. 🟥**

   **THIS FORK IS CLOSED. DO NOT TYPE HERE. CONTINUE IN <parent session name>.**

   A chat that is not a fork has no session to go back to, so its lines are: **🟥 THIS CHAT'S TASKS ARE COMPLETE. 🟥** and **THIS CHAT IS CLOSED. DO NOT TYPE HERE. START A NEW CHAT.**
4. **While closed.** Do no work and read or change no files. Answer any further message with the four header lines, one sentence saying the chat is closed and how to re-open it, and the same two bold lines. The one exception is what the header needs (the clock, the computer's name and the branch).
5. **Re-opening.** Work starts again only when the requester says to re-open the chat, session or fork.

## Project Boundaries

- Do not read, search, summarize, copy, or modify the files in `./private`, `.dev.vars*`, or any key or secret file. `.env*` files may be read (rule 2) but not modified.
- Prefer project metadata, docs, source files, and package files for orientation.
- Files under `snapshots/` are never read. Their names may be listed.
- `feedback-cache/` (git-ignored) holds Homebase Feedback requests written by `scripts/Get-Feedback.ps1`. They can hold client details: read one only when the requester names its number, and never commit, copy or quote it outside the answer to that request.

## General Logging Procedures

These principles come from the old repository and still apply. In `apps/web` the shared helper is `apps/web/lib/KRUtilities.ts` (`import { L, LO } from '@/lib/KRUtilities'`), the same file name the old repository used. It works on the server and in the browser and keeps the old names (`L`, `LO`, `LC`, `LCB`, `LLine`, `LLF`). `apps/api` has no helper yet (it is on the API task list); until it does, write API diagnostics with `console.log` or `console.error` in the same shape. Do not add routine direct `console.log` calls in `apps/web` where `L` fits.

- Include a stable area name and approximate source line in every new diagnostic message using `[AREA:line]`. For example:

  ```ts
  L(`[CLIENTS_CREATE:154] failed requestId=${requestId} error=${message}`)
  ```

- The line number is a navigation aid, not a source-map guarantee. Update it when practical, but do not delay a diagnostic fix to make it exact.
- For request-backed operations, log the request lifecycle at useful boundaries: start, validated and authorized, downstream database or service-binding call, completion, and failure. Include the `requestId` whenever one is available so web logs and API logs can be matched.
- Log safe metadata such as operation names, table names, IDs and row counts. Never log passwords, tokens, private keys, session cookies, raw secrets, or unnecessary personal information. Avoid logging complete request bodies or permission payloads.
- Logging switches keep their old names so ported code needs no renaming: `KR_LOG_ENABLED=true` (or `KR_SERVER_LOG_ENABLED=true`) enables server logging; `NEXT_PUBLIC_KR_CLIENT_LOG_ENABLED=true` enables browser logging. Each switch affects only its own side. Local values go in git-ignored files (`.env.local` for `apps/web`, `.dev.vars` for `apps/api`). If expected messages do not appear, check the setting and restart the development server.
- Client components (`.client.tsx`) log in the browser, which needs browser inspection. Server logs appear in the terminal that runs `pnpm dev`.
- The old dev-log-reader PowerShell helpers (`repo-utilities/dev-log-reader`) are not ported. Until they are, read terminal output in pieces and filter it; do not paste whole logs.

## Mandatory Styling Preflight

Before creating or modifying any `.tsx`, `.css`, or `.module.css` file:

1. Read `AGENTS_04_coding-style.md`.
2. Read `AGENTS_05_coding-style-tailwindcss.md`.
3. Check whether the area already supports Tailwind. `apps/web` does (Tailwind 4, loaded from `apps/web/app/globals.css`). `apps/api` has no styling.
4. Use component-local `STYLES` and `LAYOUT_STYLES` maps for new styling.
5. Do not create a new CSS file unless an `AGENTS_05` exception applies.
6. State the styling decision in the work update before editing.

## User-Response Dialog Standard

- When application code asks the user to confirm, choose, acknowledge, or otherwise respond to a message, use a custom dialog component. Do not use browser-native `window.alert`, `window.confirm`, or `window.prompt` in `apps/web`.
- The reusable confirmation dialog is `U6ConfirmationDialog` in `apps/web/components/dialogs/U6ConfirmationDialog.client.tsx` (`import { U6ConfirmationDialog } from '@/components/dialogs/U6ConfirmationDialog.client'`). The parent screen owns its state: `open`, `busy`, `error`, and the `onCancel`, `onConfirm` and optional `onSecondary` handlers. It shows the rainbow indicator from `apps/web/components/ui/RainbowBusySpinner.client.tsx` while busy. **A new use names its marker** with `krId` (the requester, Dec 11, 2026: the shared `u6-confirmation-dialog` "does not let us know where in the code this dialog is"): `krId="DeleteAIEntries"` gives `data-kr-id="u6-confirmation-dialog-DeleteAIEntries"`. Existing uses get one when their screen is next worked on. For a specialized interaction, use the owning component's own custom `role="dialog"` implementation.
- Keep user actions explicit with labeled buttons and preserve busy and error states in the dialog.
- Do not migrate unrelated native prompts opportunistically; report them, or migrate them when the owning workflow is requested.
- **The standing order covers outside tools too.** A tool under `workers/` (and any tool built with the tool kit) never uses `alert`, `confirm` or `prompt` either; it draws its own `role="dialog"` (tool kit guide, `packages/tool-sdk/README.md` section 4, "What the frame allows").

## Unsaved Changes Standard

The requester's design principle (Nov 16, 2026): a person always knows when a form holds changes that are not saved, and is asked before they are thrown away.

1. **Dirty means different from what was saved.** A form is dirty while any field differs from the saved value, not merely after it was touched. Changing a field back makes the form clean again.
2. **The save button shows the state.** Its place is always kept (`invisible` until dirty, so nothing moves when it appears). While the form is dirty it shows, labeled **Save Changes**, as the brightest button on the form: Signal Orange (`--kr-theme-orange`) with white text (`apps/web/DESIGN.md`, Components, Buttons). A form that saves through a review step names the change beside the button instead of adding a second step.
3. **Leaving asks first.** Leaving a dirty form (another screen, another record, Back, closing its pop-out) opens the custom dialog **"Leave without saving?"** with **Leave** and **Stay**. In `apps/web`: `U6ConfirmationDialog`, with `useReportUnsavedChanges` (`components/ui/unsavedChanges.client.ts`) and the shell leave guard (`addShellLeaveGuard`). In an outside tool: its own `role="dialog"`, and `host.setDirty(true)` so KR Homebase guards leaving the tool.
4. **Never the browser's own boxes** (the User-Response Dialog Standard above). The one exception no page can avoid: closing or reloading the browser tab or window shows only the browser's own `beforeunload` warning. In `apps/web` that warning is asked for only through `useUnloadWarning` (`components/shell/useUnloadWarning.client.ts`); never add a bare `beforeunload` listener.
5. **Applies going forward.** New forms follow it; an existing form is brought in line when its workflow is changed (`AGENTS_04`, no rewrites of untouched code).
6. **Log out asks; a forced sign-out does not** (the requester, Nov 17, 2026, repository patch 60). The Log out button asks "Leave without saving?" (Leave, Stay) while any screen holds unsaved work (`useConfirmedLogout`; screens report through `useReportUnsavedChanges` or `useUnloadWarning`). When KR Homebase ends the session itself (the `pnpm deploy:warn` countdown, the idle limit, a save that ended every session), the page leaves without asking (`components/shell/forcedLeave.ts`): no warning, dialog or leave guard may stop it, because the session is already closed.

## Impeccable (the design skill)

Impeccable (`.claude/skills/impeccable`, run as `/impeccable <command>`) is a design aid. Its product record is `apps/web/PRODUCT.md` and its design record is `apps/web/DESIGN.md` (with `apps/web/.impeccable/design.json`).

1. **The AGENTS files outrank Impeccable.** When Impeccable guidance (its skill files, its quality floor, its "bans", or a design hook finding) disagrees with `AGENTS.md`, `AGENTS_01` to `AGENTS_06`, a local `AGENTS.md`, or a pattern `DESIGN.md` marks as intended, the AGENTS files and `DESIGN.md` win. Report the disagreement to the requester; do not resolve it quietly in either direction.
2. **Impeccable changes are ordinary code changes.** They follow the styling preflight above, `AGENTS_04` (keep descriptive comments, no rewrites of untouched code) and `AGENTS_05` (`STYLES` and `LAYOUT_STYLES` maps, class order, no new CSS file without an exception, `--kr-theme-*` tokens, no styling through `data-kr-*`), and they advance the version track as `AGENTS_01` requires.
3. **Keep the target narrow.** Run refinement commands (`polish`, `layout`, `typeset`, `bolder`, `distill`, `quieter`, `overdrive` and the like) on a named component or screen, not on the whole app. A change outside the named target needs the requester's approval first.
4. **Helper agents get the rules.** When Impeccable starts one of its own agents (for example the documenter, the finish reviewer or the live-mode edit applier), the instructions given to it name this section, `AGENTS_04` and `AGENTS_05`, and tell it to read them before editing.
5. **Density words mean the Density Contract.** In KR Homebase, Impeccable's words for space ("generous separation", "breathing room", "comfortable", "airy") mean one step up the Density Contract's scale in `apps/web/DESIGN.md` (Layout), never more. "Usability", "readability" and "accessibility" are not reasons for more space either: in this project usability means dense (`apps/web/PRODUCT.md`, "Accessibility: usability first"), and its density setting starts at 0.7 (`apps/web/PRODUCT.md`). A finding or a suggestion that asks for more space than the contract allows is reported, not applied.
6. **Design hook findings are advice.** Fix a finding only when it breaks an AGENTS rule or `DESIGN.md`. A finding against an intended pattern is suppressed with the narrowest `ignore-value`, with a reason that names the rule or `DESIGN.md` section, and reported. `ignore-file` and `ignore-rule` need the requester's approval.

## Current Project Shape

KR Homebase is a pnpm monorepo of three Cloudflare Workers and three shared packages. It is the migration target for the old `apps/kr-homebase`.

```text
apps/web/            Screens. Next.js on vinext, deployed as the krhomebase-web Worker. No database, no business rules.
                     Shared pieces: components/dialogs (U6ConfirmationDialog), components/ui (RainbowBusySpinner), lib/KRUtilities.ts (L), lib/api.ts (callApi).
                     Folder layout and its rules: apps/web/AGENTS.md.
apps/test/           Screens still being designed (web patch 659; apps/test/README.md). Reached from apps/web under `pnpm dev` only,
                     never built or deployed. A screen moves into apps/web when it is finished and its folder is removed.
apps/api/            API. Hono on a Cloudflare Worker (krhomebase-api). All business rules. The only code that touches D1.
apps/external-api/   krhomebase-external-api Worker: the public door for outside tool servers. Forwards to the API; no rules.
apps/sandbox-api/    krhomebase-sandbox-api Worker: the tool sandbox. Answers every route open to outside tools with made-up sample
                     data (no database, no binding to the API), with a host page for frame tools. Held to the API by pnpm check.
apps/ai-connector/   krhomebase-ai-connector Worker (ai.krhomebase.com): the door for a staff member's own Claude (MCP)
                     or ChatGPT (Actions) with their AI key. Forwards to the API; no rules (apps/ai-connector/AGENTS.md, docs/24).
packages/contracts/  zod descriptions of every request, response and error. Shared by api, external-api and web.
packages/tool-sdk/   Kit for outside tools (docs/05_Outside_Tools.md). Its README.md is the outside developers' guide. Its own version track;
                     released to the private GitHub repository dwkrueger2/krhomebase-sdk (pnpm release:tool-sdk).
packages/documents/  Printable billing documents (invoice, statement, receipt): data shapes, builders, formatters, letterhead,
                     file name rule, samples, the React templates and print-document.css (Billing parts 7a and 7b),
                     the email builders and the server render for the PDFs with its generated stylesheet (part 7c).
                     Shared by api and web (decision B1 of docs/API/Billing_Audit.md, Nov 15, 2026).
workers/             Cloudflare Workers copied from the old repository. Not part of the apps. Rules: "Workers" below and workers/Readme-workers.md.
standalone-sdk-tools/ Portable outside tools kept independent of the root workspace. Each owns its SDK snapshot, dependencies, Worker, migrations, documentation and patch list; see its AGENTS.md. Keep workers/feedback-viewer separate.
                     workers/feedback-viewer is new (not copied): the Homebase Feedback viewer, an outside tool built with only the tool kit (a test of the kit), checked by pnpm check.
docs/                Documentation: schema spaces, architecture, API notes, patch notes, help documents.
scripts/             Helper scripts: snapshot tools, the stop-port scripts and Get-Feedback.ps1. Replaces the old repo-utilities folder.
snapshots/           Git-ignored database dumps. Never read.
feedback-cache/      Git-ignored Homebase Feedback requests (Get-Feedback.ps1). Read only the number the requester names.
deploy-state/        Git-ignored: the pending and last deploy of Deploy-Krhomebase.ps1 (version ids, commit; no secrets).
```

Planned, not yet created: `packages/api-client` (generated typed client), `packages/db` (migrations, generated row types), `packages/config`, `packages/tools/<name>` (built-in tools as packages), `apps/public-inquiry`, `apps/gpt-gateway`. The public website (`apps/kr-website-public`) is not part of this repository.

### Dependency direction (enforced by review)

- `web` may import `contracts`, `tool-sdk` (the bridge protocol), `documents` and (later) `api-client`. It must not import from `apps/api`.
- `api` may import `contracts` and `documents`. It must not import from `apps/web`.
- `external-api` may import `contracts`. It must not import from either app.
- `ai-connector` may import `contracts` and `zod`, and read `apps/api/package.json` (its version track); nothing else from the apps. Like `external-api`, it reaches `api` only through its `API` service binding and sets `x-kr-gateway: ai-connector`.
- `web` reaches `apps/test` only through a lazy `@test/...` import behind `process.env.NODE_ENV === 'development'`, which the production build leaves out. `apps/test` may import `apps/web` (`@/...`) and what `web` may import; nothing else imports `apps/test`.
- `sandbox-api` may import `contracts` and `zod`, and read `apps/api/package.json` (its version track) and `packages/tool-sdk/package.json` (the kit version its health answer reports, repository patch 178); nothing else from the apps. Its tests read `apps/api/openapi/openapi.json`. It has no database, bucket, key store or service binding (`apps/sandbox-api/src/isolation.test.ts`).
- `contracts` imports nothing from the apps and nothing but `zod`.
- `documents` imports only `contracts` and `react` (a peer dependency); nothing from the apps. Its templates are pure (no hooks, no browser APIs) so they render in a Worker and in a browser.
- `tool-sdk` has no runtime dependencies (it installs on its own from a `.tgz`); `contracts` is a development-only dependency for its sync test.
- Only `apps/api` has the D1 `krhomebase` binding. `web` never queries the database.
- `api` has no public address (`workers_dev` and `preview_urls` are off). Only another Worker can call it through a service binding.
- `krhomebase-external-api` has no public address until the requester adds a Custom Domain. It reaches `api` only through its `API` service binding, and only it sets the `x-kr-gateway` header; `web` strips that header from browser requests.
- `krhomebase-crud-worker`, `krhomebase-session-worker` and `krhomebase-crud-worker-pub-inquiry` (in `workers/`) also have no public address. Only `api` calls them, through service bindings declared in `apps/api/kr-api-wrangler.jsonc` (`CRUD_WORKER`, `SESSION_WORKER`, `PUBLIC_INQUIRY_WORKER`). `web` never calls them. The public inquiry database (`kr_public_inquiry_06_2026`) is reached only through `krhomebase-crud-worker-pub-inquiry`; `api` never binds it directly.

### Development servers and ports

| Port | Used by | Started with | Stopped with |
|---|---|---|---|
| 3011 | `apps/web` standard dev port (matches the impeccable checkout) | `pnpm dev:web` or `pnpm dev` | `pnpm stop:port:3011` |
| 3031 | `apps/web` GPTWork1 concurrent dev port | `pnpm dev:branch2` | `pnpm stop:port:3031` |
| 8788 | `apps/api` standard dev port (matches the impeccable checkout) | `pnpm dev:api` or `pnpm dev` | `pnpm stop:port:8788` |
| 8789 | `apps/api` GPTWork1 concurrent dev port | `pnpm dev:branch2` | `pnpm stop:port:8789` |
| 9344 | `apps/api` standard debugger (inspector) | started with the API | `pnpm stop:port:9344` |
| 9345 | `apps/api` GPTWork1 concurrent debugger (inspector) | started with the API | `pnpm stop:port:9345` |
| 8791 | `workers/d1-workers/crud-worker` (wrangler dev) | `pnpm dev:crud` | `pnpm stop:port:8791` |
| 9340 | `crud-worker` debugger | started with it | `pnpm stop:port:9340` |
| 8792 | `workers/d1-workers/session-worker` (wrangler dev) | `pnpm dev:session` | `pnpm stop:port:8792` |
| 9341 | `session-worker` debugger | started with it | `pnpm stop:port:9341` |
| 8793 | `apps/external-api` (wrangler dev) | `pnpm dev:external` | `pnpm stop:port:8793` |
| 8794 | `apps/sandbox-api` (wrangler dev; the tool sandbox) | `pnpm dev:sandbox` | `pnpm stop:port:8794` |
| 9346 | `sandbox-api` debugger | started with it | `pnpm stop:port:9346` |
| 8795 | `apps/ai-connector` (wrangler dev; the AI connector; calls the deployed API, so live data; or, with `:local`, the API of `pnpm dev`, to test before a deploy) | `pnpm dev:ai-connector` or `pnpm dev:ai-connector:local` | `pnpm stop:port:8795` |
| 9347 | `ai-connector` debugger | started with it | `pnpm stop:port:9347` |
| 5174 | `workers/feedback-viewer` (vite dev; the Feedback Viewer tool page), or the built page with its image Worker (wrangler dev; shows the screenshots) | `pnpm dev:feedback-viewer`, or `pnpm dev:feedback-viewer:worker` | `pnpm stop:port:5174` |
| 9342 | `external-api` debugger | started with it | `pnpm stop:port:9342` |
| 9343 | Feedback Viewer image Worker debugger | started with `pnpm dev:feedback-viewer:worker` | `pnpm stop:port:9343` |
| 3001 | Not used here. The old `apps/kr-homebase` runs on it. | | `pnpm stop:port:3001` |
| 3000, 3002, 3003 | Not assigned in this repository. Kept from the old repository's scripts. | | `pnpm stop:port:3000`, `:3002`, `:3003` |

- **`pnpm dev` works on live data.** The API's D1 binding is `remote: true`, so a save made while testing locally writes the live `krhomebase` database, and the local API uses the live crud, session and GPT Workers and the live Stripe keys saved in Settings. Before reproducing a bug by clicking through a screen, say what it will write; prefer a `SELECT`, the automated tests and a test client, and never post a payment or charge a card without the requester's go-ahead.
- `pnpm stop:ports:all` first runs `stop:dev:servers`, then stops the GPTWork1 branch2 ports and local worker ports. It deliberately leaves standard ports 3011, 8788 and 9344 alone because the impeccable checkout may be using them.
- `pnpm stop:dev:servers` (`scripts/stop-dev-servers.windows.ps1`) stops every `wrangler dev` and `vite dev` started from this repository's folder, listening or not. On Windows a server can outlive the terminal or pnpm run that started it; such an orphan starts a new workerd and takes port 8788 back, so the next `pnpm dev` says "Ready" but the API never answers, or vinext refuses to start ("Another vinext dev server is already running"). Run `pnpm stop:ports:all` before `pnpm dev` when either happens.
- A `stop:port:<number>` script stops the whole dev server tree that owns the listener (the `wrangler dev` or `vite dev` above it), not only the listening process, because wrangler restarts a stopped workerd at once.
- The stop scripts end whatever process is listening on the port, including a server from another clone. The standard dev commands use web/API ports 3011 and 8788 (API inspector 9344), matching the impeccable checkout. For simultaneous GPTWork1 development, use `pnpm dev:branch2` on web/API ports 3031 and 8789 (inspector 9345). `stop:ports:all` intentionally leaves the standard ports alone.
- Record every new development port in this table in the same change that adds it, with its own `stop:port:<number>` script in the root `package.json`.
- The scripts call `scripts/stop-dev-port.windows.ps1` (Windows PowerShell). They report when nothing is listening and do not fail.

## Workers (`workers/`)

- The folder holds Workers copied from the old repository. Their `.ts`, `.mjs` and `.sql` files are unchanged copies. Do not edit one unless the requester asks for that Worker to change.
- Cloudflare names are `krhomebase-<role>`. Configuration files are named for their Worker (`crud-worker.jsonc`; the API's is `apps/api/kr-api-wrangler.jsonc`), never plain `wrangler.jsonc`. Every wrangler command and package script names its file with `--config`.
- The text `NOT_SET_REVIEW_BEFORE_USE` in a database id or bucket name means the Worker has no real target yet. Do not guess one. The requester chooses it before any deploy.
- `crud-worker` and `session-worker` go live first, with no public address (see `workers/Readme-workers.md`). Their key store is `krhomebase-public-keys` (id `f70c0ff65aa148a59bd1d598236ce1de`), owned by this repository. They are live, and `krhomebase-api` calls them through the service bindings `CRUD_WORKER` and `SESSION_WORKER` (`remote: true`, so `pnpm dev:api` uses the deployed copies). Running them locally (ports 8791 and 8792) is optional; their `.dev.vars` files are written by `scripts/Write-DevVars.ps1`. Read and write nothing in those files.
- Do not run `wrangler deploy` or `wrangler secret put`. Give the command to the requester (hard rule 4).
- **Every new Worker has a health-check route that reports its version** (the requester, Nov 18, 2026): `GET /health-check` answers its repository version (read from the track's `package.json` when it is bundled, never typed) and its deployment (a `version_metadata` binding), and the Worker is added to the IT Overview's catalog (`packages/contracts/src/it.ts`). The IT Overview (Settings → Firm IT; super admin) shows the repository's version, never Cloudflare's id, so a Worker without the route shows "Not reported". The rule and the list of Workers still without one: `docs/04_Deployed_Architecture.md`, section 8.
- `workers/` is not type checked by `pnpm check` yet, except `workers/feedback-viewer`. Say so when reporting a check result that touched another Worker there.
- `workers/feedback-viewer` (`krhomebase-feedback-viewer`, plan 12 stage F5) is written for this repository, not copied. It is a registered outside tool (path A, the frame; `docs/05_Outside_Tools.md`), built **as a separate developer would build one**: it may import only the tool kit's public entry points (`@krhomebase/tool-sdk/frame`, `/manifest`, `/types`), never `@krhomebase/contracts` or `apps/`, and it knows the API only from `openapi.json` (`src/tool.test.ts` checks the imports). Gaps found in the kit go in its `README.md`, "What this test found about the kit", not into workarounds. Static files on its `workers.dev` address; the API's tool checks plus the person's `developer_tools` permission decide what it may do. One stated exception (stage F3): `worker/imageWorker.ts` serves the screenshots for `/images/*` from the bucket `kr-homebase-feedback` (binding `FEEDBACK_STORAGE`, shared with the API), with a ticket from the API and the secret `KR_FEEDBACK_IMAGE_TICKET_SECRET` (its `README.md`, "The screenshots: a stated exception"). It is a workspace package (`pnpm-workspace.yaml`) so that `pnpm check` type checks and tests it. Go-live steps: its `README.md`.

## Important Documentation

- `docs/Schema_9.0` is the canonical current KR Homebase database schema documentation (open `index.html`). Source of truth is the database; the raw export is `docs/Schema_9.0/_source/live_schema.json`.
- `docs/Schema_Public_Inquiry_v2.0` is the canonical public inquiry schema documentation (database `kr_public_inquiry_06_2026`).
- `docs/Schema_GPT_Usage_1.1` is the canonical GPT gateway schema documentation (database `krhomebase_gpt_usage_dev`). Its migrations are in its `migrations/` folder, numbered `GPT001` upwards, and logged in that database's own `kr_schema_migration` (AGENTS_06).
- `docs/06_Contacts_Billing_Port_Plan.md` is the plan and the requester's decisions for porting Contacts Manager and Billing, including the open single-database question.
- `docs/10_WorkStream_Leads_Publishing_Plan.md` is the next port plan (Projects & Matters, WorkStream, Leads, Tasks, Front End Publishing, the Billing and Stripe checks, deploy). `docs/08_Settings_Dashboard_Plan.md` is the finished Settings port.
- `docs/11_Deployment_PromptStart.md` starts a deployment session in a new chat: the project summary, what is live, what is waiting, and the deploy process in order. `docs/12_Homebase_Feedback_Plan.md` is the plan for feedback about KR Homebase itself, with the requester's decisions (section 7.1, Nov 13, 2026; decision 3 changed Nov 14, 2026); stages F1 to F6 are built and deployed (F3 the screenshots, F4 Dev View for Internal Developers in the deployed app and Pick from page, F5 the viewer as the registered outside tool "KRH FB Viewer"; checked Nov 16, 2026). How to ask Claude about a request: "Homebase Feedback: asking Claude" below.
- `docs/13_Tool_Kit_Shortcomings_Hello_KRH.md` lists the gaps in the tool kit and the tool routes found while building Hello KRH (the kit's Hello World sample, developed in `D:\Repos\krhomebase-sdk\hello-krhomebase`), each with a prompt for this repository. It stays here: the SDK repository is readable by outside developers.
- `docs/14_Future_Low_Probability_Bugs.md` lists known problems set aside on purpose because they are unlikely (the first: FB-0028 stage 2, releasing a client account that has history; the requester, Dec 1, 2026). Moving one into a plan is the requester's decision.
- `docs/16_Date_Time_Picker_Plan.md` is the plan for one family of date and time pickers (web patch 660). It covers where dates are entered today, stages D1 to D7, and the requester's decisions of Dec 6, 2026 with the keys as built (its section 6). Stages D1 to D6 are built (web patches 661 and 662): the family lives in `apps/web/components/ui/date-time/` and every date box except Attendance's uses it (its section 7). The development page `/test/components/date-time-pickers` draws each picker with its key table.
- `docs/17_Contact_Creation_Review.md` lists every way a contact is made (six screens, sign-in, the firm profile and outside tools, all ending in `createContact` except Users and sign-in) and proposes seven stages, named by what each does (version 1.9; they were C1 to C7), to make the contact editor (`ContactDetailEditDialog`) the one form for creating and editing a contact, client, business or lead, with the requester's answers (Dec 6, 2026). Built so far: the editor's move into `apps/web` (web patch 665), the saved phone and address kinds (its section 6; API patch 110, web patch 666) stage 1, the API saving a whole new contact, with its lead, in one save (its section 7; API patch 111), and stages 2 and 3, one new-contact draft and check (`features/contacts/newContactDraft.ts`) and the editor's create dialog (`ContactCreateEditorDialog`) (its section 8; web patch 667), and stage 4, Add contact, Create new → Client or contact and Lead, and Add Lead opening that dialog, with `ContactCreateDialog` removed (its section 10; web patch 668), then Create Lead for an existing person only, a new lead's notes on the lead with "See Lead L012" on the person, and the client number in create mode (its section 11; API patch 113, web patch 669), and stage 5, the quick box asking the editor's duplicate question, with "See Lead" for a later lead and the address kind's default (its section 12; API patch 114, web patch 670), and stage 6, Add user showing the contacts that may be the new user and using the one chosen, and Google sign-in using a saved person only on the same email and name (its section 13; API patch 115, web patch 671).
- `docs/18_Training_Certification_Plan.md` is the outline (nothing built) for training and certifying staff: modules, certificates on the user or employee file, refreshers on new versions, and optionally blocking a task until a module is passed. Its section 3 holds the estate account setup notes for staff (the requester, Dec 7, 2026). Its section 4 holds the concepts for the contacts module: reading every field, a planted-mistake test, never making a duplicate (taught at least three ways) and the ways a contact is made (the requester, Dec 7, 2026).
- `docs/19_Practice_Accounts_Plan.md` is the plan for practice accounts such as client 304 "Santa Clause": a super admin's mark on a client account (`client.is_practice`, one per user, numbers 901 to 999), money always in the Stripe sandbox, emails only to staff with a notice in the Email dialog, `[PRACTICE]` and a "not a real bill" line, P-numbered invoices, the striped Practice pill, and left out of firm figures and, unless More filters asks, the WorkStream feed. The requester's answers are its section 7.1; stages 1 to 6 are built (its section 8; repository patch 155, API patch 132, web patch 698, migration 155), Reset practice account waits. The help document is `docs/help-docs/03_Practice-Accounts.md`.
- `docs/20_Voice_Notes_Plan.md` is the plan for dictation in the note editor (`RichNoteEditor`, so every composer): the browser's speech recognition on the computer only, never a server (the requester, Dec 7, 2026), chips from spoken codes, and one Tidy with AI call per note. Stages V1 to V5; stage V1 (the microphone, web patches 683 and 684) and stage V3 (Tidy with AI, the wand: API patch 122, web patch 685, repository patch 144) are built. Stage V3b (probable chips matched in the browser, Approve auto chips, the tag rematch, the firm's own instructions) is built (API patch 123, web patch 687, repository patch 146). Stage V3d (suggested tasks; their defaults become a user setting, with the User Settings section nav mocked up at `/test/user-settings`) is planned with the requester's answers of Dec 8, 2026; its Task defaults are built as a user setting, with the User Settings section nav (API patch 124, web patch 688); open questions in its section 8.
- `docs/21_WorkStream_WIP_Plan.md` is the plan for Work in Progress in the WorkStream: the note stays a note and its linked time entry is the WIP (stages W1 to W5, Dec 8, 2026; repository patch 147). Its section 5 holds the requester's answers and stage B (B002 and B003, Dec 9, 2026), built in repository patch 154, API patch 131 and web patch 697 with migration 154: one billing entry dialog with Tidy, the WIP and WIP+ buttons beside the WSID, and the WIP view.
- `docs/22_Top_Bar_Timer_Plan.md` is the top bar timer (one control, saved on the server with its notes, auto-pause, turned into a time entry or a WorkStream entry; migration 149) and fresh data (the change feed's `workstream`, `tasks` and `users` areas), with the requester's decisions of Dec 9, 2026 (repository patch 149, API patch 126, web patch 692).
- `docs/23_GPT_Failure_Tracking_Plan.md` is the plan for tracking AI requests that fail (the requester, Dec 10, 2026; repository patch 158, API patch 134, web patch 700, GPT migration GPT006): the GPT Worker checks each reply against the reply expected, retries once, keeps a failed reply with what was sent for 7 days, and writes the report; failures do not count toward the hourly limits (now 300); super admins see it in Firm Settings → Firm IT → GPT Performance Reports, with the Tidy test. Firm Settings now has two top tabs, Firm and Firm IT, each with a left nav.
- `docs/24_AI_Connector_Plan.md` is the AI connector (the requester, Dec 10, 2026; repository patch 159, API patch 135, web patch 701, migration 159): each staff member makes AI keys (User Settings → AI keys) that let their own Claude (MCP) or ChatGPT (Actions) add Email, Phone call and Note entries to a client's WorkStream through `krhomebase-ai-connector` (`apps/ai-connector`, ai.krhomebase.com), only while they are signed in; entries carry the badge "AI · <label>"; limits, a runaway stop and a wipe with a report. Sign-in is the Bearer key only, no OAuth (the requester, Dec 10, 2026). Its section 4.8 is the Skill column and Update skill (repository patch 162, API patch 138, web patch 704, migration 162): a new key and the current skill in one step, the older key ending when the new one is first used. Its section 4.9 is one label for one key, deleting a key with no entries, Show Revoked keys and the key named in every answer (repository patch 163, API patch 139, web patch 705; no migration).
- `docs/25_AI_Entry_Chips_And_Links_Plan.md` is the plan (kept up to date, the requester, Dec 11, 2026) for chips and safe links in AI WorkStream entries, built in repository patch 161, API patch 137 and web patch 703 with migration 161: Client and Matter codes as chips, up to 5 `https` links with soft checks and no safety service (its section 7), the link count and the wired list with Copy, the address that opens an entry (`/?go=workstream&goId=`), and telling a person their downloaded skill is out of date. `/test/ai-entry-links` draws the real pieces with sample data.
- `docs/26_Flat_Fee_Work_Plan.md` is the plan (the requester, Dec 21, 2026) for **Flat Fee Work**: time and expense entries included in a flat fee at $0.00, keeping their hours and standard rate, linked to their fee, shown to the client as hidden, a total or work detail, and sent by the bulk billing entry tool (stages A1 to A6; its section 3 says how to record such time before then; the decisions are its section 7).
- `docs/27_Financial_Reports_Plan.md` is the plan (nothing built; the requester, Dec 21, 2026; split from docs/26) for **financial reports**: AR aging, collections, revenue by provider, realization, flat fee profitability and nine more (stages R0 to R7), with their shared rules, dense usability guidelines and tests. The decisions are its section 9.
- `docs/28_Relationships_Proposal_LeadStream_Plan.md` is the plan and record (the requester, Dec 24, 2026; built in repository patch 183, API patch 154, web patch 723, migration 183) of **LeadStream** (a lead's WorkStream renamed, on plum until web patch 724 made it teal, its entries staying on the lead with a button that shows them in the client's WorkStream), **Proposal Sent** (a stage of a client account that opens WorkStream and billing before the person is a client) and **relationship types** (family, employer, employee, advisor with an occupation, business to business). The requester's answers are its section 8; what was built is its section 9.
- `docs/30_LeadStream_Contacts_Screens_Plan.md` is the plan and record (the requester, Dec 24, 2026; built in repository patch 184, API patch 155, web patch 724; no migration) of the **LeadStream** section (it was Leads: the menu row in teal, a landing like the Workstream's, Show all with Leads and Proposals Sent) and the two tabs of **Clients & Contacts** (Recent activity, where people land, and Show all with a Proposal Sent box). The requester's answers are its section 2.
- `docs/29_Training_Modules_Plan.md` is the plan for the staff training modules in `docs/Training/` ("KR University"; the requester, Dec 24, 2026), and the start of what `docs/18` outlines: 11 modules for Billing, WorkStream and Time Card, each with a trainer guide, slides, a learner guide and a test. LeadStream, Tasks and Reporting are TBD. **Whoever changes a screen checks whether a module teaches it, in the same change** (`docs/Training/AGENTS.md`, section 4). The training keeps its own versions (`docs/Training/03_Version-History.md`); a change there never changes a version track. The open questions are its section 8.
- `docs/15_Trainer_Help_Tours_Plan.md` is the plan for help tours (a guided overlay, tested first on the Feedback window); stages 1 to 4 are built; the decisions are in its section 9.
- `docs/09_ENV_KeyMappings.md` maps each environment key to its key file in `private\dev-private-keys` (file names only) and to its binding. The `.dev.vars.example` files point to it.
- `docs/05_Outside_Tools.md` is the design, security model and go-live steps for outside tools. The guide for outside developers is `packages/tool-sdk/README.md`; do not repeat it elsewhere.
- `docs/04_Deployed_Architecture.md` states what is deployed now: every Worker (ten on Nov 16, 2026), addresses, bindings, settings and deploy commands. Update it whenever one of those changes.
- `docs/01_Architecture_Proposal.md` is the build plan and the list of open decisions.
- `docs/02_AGENTS_Review.md` records how each old AGENTS rule was kept, changed or dropped.
- `docs/03_Workers_And_Login_Plan.md` is the plan for copying the old workers and keys and porting the login (done in patch 13).
- `apps/api/Readme-auth.md` lists the sign-in settings and secrets, the auth routes and the cookies.
- `docs/API/` holds the table of the 64 old API routes. The generated reference for the new API is `apps/api/openapi/openapi.json`.
- `docs/patch-notes/` holds the outstanding task lists required by `AGENTS_01`.
- `docs/help-docs/` holds user-facing help documents (created with the first help document). See `AGENTS_03`.
- Older material in `docs/` may be historical. Verify against current source before treating it as authoritative.

## Build And Version Metadata

- There are four independent version tracks: the repository, the API, the web app and the tool kit (`packages/tool-sdk`, since Nov 20, 2026).
- Repository metadata lives in the root `package.json`. API metadata lives in `apps/api/package.json`. Web metadata lives in `apps/web/package.json`. Tool kit metadata lives in `packages/tool-sdk/package.json`.
- Each track uses the fields `version`, `patchNum` and `patchDate`. The root `package.json` holds only the repository track; it does not mirror the app tracks.
- `AGENTS_01_version-procedures.md` defines how to read, change and report these values.
- Package files under `packages/*` are not version tracks and stay at `1.0.0`, except `packages/tool-sdk` (the tool kit track).

## Standards

- One public version prefix: `/v1`. Do not add another version namespace to avoid reviewing an existing route. No product prefix (no `/krhomebase`, no `kr-api-v1`).
- Wire format is camelCase only. Database columns stay snake_case; the mapping happens in each feature's `queries.ts`.
- **The `lookup` table:** it holds choice lists and firm-wide settings rows (JSON in `description`); its use is documented in `docs/Schema_9.0/table_lookup.html`, section "How KR Homebase uses this table". Code that reads or writes `lookup`, or names a `lookup` row id, carries the comment `// See the lookup table as described in Schema 9.0: docs/Schema_9.0/table_lookup.html (section "How KR Homebase uses this table").` A new settings row or category is added to that section's tables in the same change.
- Every reply uses the envelope from `packages/contracts` and includes `requestId`.
- **Following a code** (the requester, Nov 18, 2026): every short code a screen shows (WSID, task id, client, matter, LCID, ICID, ECID) is a link that opens its target, drawn only with `KRCodeLink`; the rule and the table of targets are in `apps/web/AGENTS.md`, "Following a code".
- Error codes are stable, safe to expose, and free of secrets and personal information.
- Folder and file names are plain nouns for a business area (`clients`, `billing`). No `kr-` or `hb-` prefixes. No folder repeats its parent's name.
- Server-only helpers live in `apps/api/src/platform/`. Do not turn helper files into route handlers.
- Documentation and comments are plain language. No slang.

## Commands (run from the repository root, PowerShell)

```powershell
pnpm install          # once, installs every package
pnpm dev              # standard api (port 8788) and web (port 3011)
pnpm dev:branch2      # GPTWork1 api (port 8789) and web (port 3031), inspector 9345
pnpm dev:crud         # crud-worker on port 8791 (optional local run; see workers/Readme-workers.md)
pnpm dev:session      # session-worker on port 8792
pnpm dev:external     # external-api on port 8793 (calls the deployed API)
pnpm dev:sandbox      # the tool sandbox on port 8794 (sample data only; needs KR_TOOL_SANDBOX_SECRET from Write-DevVars.ps1)
pnpm dev:ai-connector # the AI connector on port 8795 (calls the deployed API: live data)
pnpm dev:ai-connector:local # the same port, joined to the API of pnpm dev (test before a deploy; still live data)
pnpm dev:feedback-viewer  # the Feedback Viewer tool page on port 5174 (open it from a local KR Homebase menu)
pnpm dev:feedback-viewer:worker  # the same port, built and run with its image Worker: shows the screenshots (no hot reload)
pnpm check            # type check + all tests; must pass before the requester commits
pnpm openapi          # rewrite apps/api/openapi/openapi.json after changing any route
pnpm tool-calls       # then rewrite apps/api/openapi/tool-calls.json (the calls open to tools) and the tool kit's copy of the numbers; refuses while a change that could break a tool is not settled
pnpm narrations:record  # record the spoken guides not recorded yet with OpenAI and upload them to R2 (packages/contracts/src/narrations/README.md); the requester runs it
pnpm documents:css    # rewrite the PDF stylesheet (packages/documents/src/generated) after changing a document template
pnpm build:web        # build the web app (apps/web)
pnpm deploy:hot       # API and web as Worker versions, live at once (nobody else working); the requester runs it
pnpm deploy:warn 5 -Estimate 3  # warn 5 minutes, sign everyone out, deploy API and web, open again (needs migration 034)
pnpm deploy:hotDelay3   # the same warn deploy with 3 minutes of warning (deploy:hotDelay5: 5 minutes); nobody signed in (-Me you@firm.com, or KR_DEPLOY_ME, not counted): live at once
pnpm deploy:status    # pending deploy, deploy window, live versions (deploy:finish and deploy:cancel: docs/11_Deployment_PromptStart.md 6.2)
pnpm list:signins     # read-only: who is signed in now (name, last active, idle limit)
pnpm signoutAll:hotDelay3  # sign everyone out after 3 minutes of the deploy banner, deploy nothing (signoutAll:hot now, :hotDelay5, :warn 10, :status, :finish, :cancel); the requester runs it
pnpm deploy:check-tools  # read-only: which outside tools would a deploy, or a waiting migration, stop? (deploy:hot, deploy:warn and deploy:api run it first)
pnpm deploy:check-dependents  # read-only: which Workers built from the API or the tool kit are behind (the sandbox, the AI connector...); run after every API deploy
pnpm deploy:api       # the same as deploy:hot -Only api; the requester runs it
pnpm deploy:web       # deploy the web Worker (apps/web); needs the cf sign-in
pnpm deploy:external  # deploy the external-api Worker; the requester runs it, after deploy:api
pnpm deploy:sandbox   # deploy krhomebase-sandbox-api (the tool sandbox); the requester runs it (apps/sandbox-api/AGENTS.md)
pnpm deploy:ai-connector  # deploy krhomebase-ai-connector (ai.krhomebase.com); the requester runs it, after the API (apps/ai-connector/AGENTS.md)
pnpm deploy:pay       # deploy kr-pay-worker-live (pay.krhomebase.com); the requester runs it (workers/d1-workers/kr-pay-worker/README.md)
pnpm deploy:feedback-viewer  # build and deploy krhomebase-feedback-viewer (an outside tool on its workers.dev address); the requester runs it (workers/feedback-viewer/README.md)
pnpm deploy:public-article  # deploy krhomebase-public-article-worker (the public site's article reader, bound to krhomebase); the requester runs it (workers/r2-workers/public-article-worker)
pnpm pack:tool-sdk    # build dist\tool-sdk\krhomebase-tool-sdk-<version>.tgz for outside developers
pnpm release:tool-sdk # builds the kit ZIP, guide, changes, API reference and example; prints (does not run) upload commands for the versioned ZIP and tool-sdk/latest.json to krhomebase-media-dev; -PublishTo D:\Repos\krhomebase-sdk fills the private GitHub repository clone
pnpm feedback:get -Number 12  # read-only: write feedback-cache\FB-0012\FB-0012.md from the live database
pnpm feedback:get -Open       # read-only: write feedback-cache\index.md, the open requests, developers first ("plan open feedback")
pnpm stop:ports:all   # stop repository-owned servers and GPTWork1 branch2 ports; leave standard ports alone
pnpm listScripts      # show the root scripts
```

### Root scripts and the folder each one runs

- **No `--filter`.** A root script that targets one package names its folder: `pnpm --dir apps/api run <script>`. Do not add `pnpm --filter <package-name>`; it finds the package by name and hides which folder runs. Do not write `pnpm deploy` for a package script, because `deploy` is a built-in pnpm command; use `run deploy`, or the root `deploy:api` and `deploy:web`.
- **No `npx`; use `pnpm dlx`.** The root `package.json` names pnpm in `devEngines`, so npm (which `npx` belongs to) refuses to run here with `EBADDEVENGINES`. `pnpm dlx <tool>` downloads a tool, runs it once and adds nothing to the packages. Where a tool's instructions say `npx <tool>`, write `pnpm dlx <tool>`.
- **No `-r` (recursive).** A root script never searches the packages for a script name to run. Every root script names each folder or each root script it calls, and joins several calls with `&&` (one after another, stopping at the first failure). A new package is added to these scripts by hand.
- **Running two servers together:** `dev` calls the root scripts `dev:api` and `dev:web` by name through a pnpm pattern, `pnpm --reporter=append-only run "/^dev:(api|web)$/"`, which starts the listed scripts at the same time. `--reporter=append-only` prints every line with its script name in front (`dev:api:`, `dev:web:`); without it, pnpm redraws one collapsing box per script in the terminal and the two boxes overwrite each other. Add a server by adding its name inside the parentheses. `dev:crud` and `dev:session` are not in the list and run only when called by name.

| Root script | Folder | Runs |
|---|---|---|
| `dev` | root | `dev:api` and `dev:web`, together |
| `dev:branch2` | root | `dev:branch2:api` and `dev:branch2:web`, together; Vite branch2 mode targets API port 8789 |
| `dev:branch2:api` | `apps/api` | `wrangler dev --port 8789 --inspector-port 9345 --var KR_APP_BASE_URL:http://localhost:3031` |
| `dev:branch2:web` | `apps/web` | `vite dev --port 3031 --strictPort --mode branch2`; Vite embeds API port 8789 in the local Worker |
| `build` | root | `build:web` |
| `typecheck` | `packages/contracts`, `packages/tool-sdk`, `packages/documents`, `apps/api`, `apps/external-api`, `apps/sandbox-api`, `apps/ai-connector`, `workers/feedback-viewer`, `apps/web` | `typecheck` in each, in that order, joined by `&&` |
| `test` | `packages/contracts`, `packages/tool-sdk`, `packages/documents`, `apps/api`, `apps/external-api`, `apps/sandbox-api`, `apps/ai-connector`, `workers/feedback-viewer`, `apps/web` | `test` in each, in that order, joined by `&&` |
| `check` | root | `typecheck`, then `test` |
| `types:cf` | `apps/api` | `wrangler types --config kr-api-wrangler.jsonc` |
| `dev:api` | `apps/api` | `wrangler dev --port 8788 --inspector-port 9344` |
| `dev:web` | `apps/web` | `vite dev --port 3011` |
| `build:web` | `apps/web` | `vite build` |
| `deploy:check-tools` | `apps/api` | `tsx scripts/check-tools-before-deploy.ts` (reads only; ends with 0 safe, 10 tools would stop, 20 not sure) |
| `deploy:check-dependents` | `apps/api` | `tsx scripts/check-dependents.ts` (repository patch 178; reads only: the health routes of `IT_DEPENDENTS` and git; ends with 0 current, 10 to deploy again, 20 not sure). The deploy script runs it after the API goes live. |
| `deploy:api` | root | `scripts/Deploy-Krhomebase.ps1 -Mode hot -Only api` (since repository patch 113, so no root command puts an API live without the tool check) |
| `deploy:web` | `apps/web` | `vinext-cloudflare deploy` |
| `dev:external` | `apps/external-api` | `wrangler dev --port 8793 --inspector-port 9342` |
| `deploy:external` | `apps/external-api` | `wrangler deploy` |
| `dev:sandbox` | `apps/sandbox-api` | `wrangler dev --config kr-sandbox-api-wrangler.jsonc --port 8794 --inspector-port 9346` |
| `deploy:sandbox` | `apps/sandbox-api` | `wrangler deploy --config kr-sandbox-api-wrangler.jsonc` |
| `dev:ai-connector` | `apps/ai-connector` | `wrangler dev --config kr-ai-connector-wrangler.jsonc --port 8795 --inspector-port 9347` |
| `dev:ai-connector:local` | `apps/ai-connector` | `wrangler dev --config kr-ai-connector-wrangler.local.jsonc --port 8795 --inspector-port 9347` (the API binding without `remote`, so it joins the API that `pnpm dev` runs; never deployed) |
| `deploy:ai-connector` | `apps/ai-connector` | `wrangler deploy --config kr-ai-connector-wrangler.jsonc` |
| `deploy:pay` | `workers/d1-workers/kr-pay-worker` | `wrangler deploy --config kr-pay-worker.jsonc` |
| `dev:feedback-viewer` | `workers/feedback-viewer` | `vite dev --port 5174 --strictPort` |
| `dev:feedback-viewer:worker` | `workers/feedback-viewer` | `vite build`, `scripts/allow-local-frame.mjs` (lets `localhost:3011` frame the local build: `dist/_headers` only), then `wrangler dev --config feedback-viewer.jsonc --port 5174 --inspector-port 9343` (the real screenshots bucket, `remote: true`; the ticket secret from `.dev.vars`, written by `Write-DevVars.ps1`) |
| `deploy:feedback-viewer` | `workers/feedback-viewer` | `vite build`, then `wrangler deploy --config feedback-viewer.jsonc` |
| `deploy:public-article` | root | `wrangler deploy --config workers/r2-workers/public-article-worker/public-article-worker.jsonc` |
| `deploy:hot`, `deploy:warn`, `deploy:status`, `deploy:finish`, `deploy:cancel` | root | `scripts/Deploy-Krhomebase.ps1 -Mode <mode>` (`hot`, `warn`, `status`, `finish` or `cancel`; `deploy:hotDelay3` and `deploy:hotDelay5` are `-Mode warn 3` and `-Mode warn 5`, repository patch 50): Worker versions uploaded (`wrangler versions upload`, `vinext-cloudflare deploy --no-promote`), then made live (`wrangler versions deploy`), API first; `warn` writes and clears the deploy window on `kr_maintenance_gate` (repository patch 34). Since repository patch 117 `warn` first lists who is signed in (`apps/api/scripts/check-active-sessions.ts`, read-only) and, with nobody, makes the versions live at once (`-Me`, `-AlwaysWarn`). Pending and last deploy in the git-ignored `deploy-state/`. |
| `list:signins` | `apps/api` | `tsx scripts/check-active-sessions.ts --list` (repository patch 156): one read-only SELECT of `kr_session`; lists who is signed in under "== Who is signed in ==" (the list the warn deploy and `signoutAll:*` print), with nobody left out (`KR_DEPLOY_ME` is not used); ends with 0, or 1 when it cannot read. |
| `signoutAll:hot`, `signoutAll:hotDelay3`, `signoutAll:hotDelay5`, `signoutAll:warn`, `signoutAll:status`, `signoutAll:finish`, `signoutAll:cancel` | root | `scripts/SignOut-All.ps1 -Mode <mode>` (repository patch 156, the requester, Dec 10, 2026): signs everyone out and deploys nothing. Writes the deploy window (set by `signout-script`; hot: closed at once, delay: the banner's countdown), holds the API closed 45 seconds after the sign-out time, ends every open `kr_session` row (`revoked_reason` `sign_out_all`) and clears the window, each with an audit row. With nobody signed in it only ends the leftover sessions. Refuses while a deploy is pending or a deploy window is open. Waiting state in `deploy-state/signout-pending.json`. |
| `pack:tool-sdk` | `packages/tool-sdk` | build, then `pnpm pack` into `dist/tool-sdk` |
| `release:tool-sdk` | root | `scripts/Release-ToolSdk.ps1`: builds the kit and release zip with the tools-only API reference (`scripts/write-tool-sdk-api-reference.mjs`), checks for secrets, and prints (does not run) R2 upload commands for `krhomebase-media-dev/tool-sdk/krhomebase-sdk-<version>.zip` and `tool-sdk/latest.json`; `-PublishTo <clone>` copies the release into the private GitHub repository clone (nothing committed) |
| `openapi` | `apps/api` | `tsx scripts/write-openapi.ts` |
| `tool-calls` | `apps/api` | `tsx scripts/write-tool-calls.ts` (writes `openapi/tool-calls.json`, and the kit's `tool-calls.json` and `src/calls.generated.ts`; repository patches 110 and 111) |
| `narrations:record` | `apps/api` | `tsx scripts/record-narrations.ts` (API patch 136): reads each spoken guide whose current words are not in R2 with OpenAI's speech model (key file `KR_OPENAI_TTS_KEY_FILE`), joins the steps into one MP3 and uploads it with its step times to `krhomebase-media-dev/narrations/` (`--only`, `--force`, `--no-upload`) |
| `documents:css` | `packages/documents` | `node scripts/write-document-css.mjs` |
| `feedback:get` | root | `scripts/Get-Feedback.ps1 -Number <n>` (or `-Open`): read-only `wrangler d1 execute` SELECTs on `krhomebase` (config `apps/api/kr-api-wrangler.jsonc`), then writes `feedback-cache/FB-000n/FB-000n.md` (or `feedback-cache/index.md`) |
| `dev:crud`, `dev:session` | `workers/d1-workers/...` | `wrangler dev` with that Worker's config |

## Homebase Feedback: asking Claude

People send numbered requests about KR Homebase itself (`FB-0012`) with the Feedback button in the top bar (plan `docs/12_Homebase_Feedback_Plan.md`). To get a plan for one, the requester writes in a Claude Code chat:

```text
plan FB-0012
```

A request's detail in the Feedback pop-out has a "Copy for Claude" button that copies those words. Claude then:

1. Runs the read-only script (allowed under hard rule 4: it only SELECTs and downloads; `-NoImages` skips the screenshots):

   ```powershell
   $Repo = "D:\Repos\krhomebase"
   Set-Location $Repo
   pnpm feedback:get -Number 12
   ```

2. Reads `feedback-cache\FB-0012\FB-0012.md`: the text, the markers it names (on the page or not when sent, and where), the captured page (address, section, open item, `kr-web-version`, deployment id and time, window size, theme) and the developer notes, and each screenshot: the PNG (downloaded beside it as `FB-0012-image-1.png` with a read-only `wrangler r2 object get`; open it with Read) and its marks in words with the markers each points at. A screenshot is client data: never copy or commit it.
3. Finds each marker in the code (`rg -F 'data-kr-element="related-contacts-list"' apps/web`), compares the web version with `git log` and `docs/04_Deployed_Architecture.md`, and answers with a plan that follows the guides for the files it would change.
4. Does not change the request's status or add notes (a database write); the requester does that (in the viewer, stage F5).

To plan every request still open, the requester writes `plan open feedback`, or in their own words, for example "Read open feedback requests and advise on a plan to resolve each request. Wait for my approval." Claude runs `pnpm feedback:get -Open` (read-only; it writes `feedback-cache\index.md`, every request not Completed or Will not do), then steps 1 to 3 for each request in it, and answers with one short plan per request, in the index's order. **Developers' requests come first** (the requester, Nov 17, 2026): a request whose sender holds the Internal Developer or Super Admin role set is marked **D** in the index (and with an orange D in the Feedback Viewer) and listed before the others, then the most urgent; when a developer's words and another person's differ about the same screen, the developer's govern. Claude changes nothing until the requester approves a plan. Reading every open request this way is the requester's naming of them (Project Boundaries, `feedback-cache/`).

## Collaboration Notes

- Dan Krueger is the primary repository owner. Within a session, the requester (see the Agent Guide Index) makes the decisions and is the person who commits and pushes.
- Marcus is a project partner and may make changes using Claude Code. When reviewing or modifying Marcus-originated work, inspect the implementation carefully against existing project patterns before trusting it.
- State what you will change before changing it, and say in plain language what you changed afterwards.
- When asked to add a route, search for existing and similar routes first (see `apps/api/AGENTS.md`) and pause for the requester's choice if one is found.
- Run `pnpm check` after changes and report the result honestly, including failures.
- Do not install a dependency, add a Worker, or change the folder layout without saying so and giving the reason.
- Prefer narrow, reversible changes unless the requester asks for broader refactoring.
- Before changing architecture, compare against current source, the three schema folders, `docs/01_Architecture_Proposal.md` and the package metadata.
