# AI Connector Agent Guide

<small>Version 1.4</small><br>
<small>Updated Dec 12, 2026 11:26am</small>

## Purpose

`apps/ai-connector` is the `krhomebase-ai-connector` Worker (repository patch 159, API patch 135; plan `docs/24_AI_Connector_Plan.md`), served at `ai.krhomebase.com`. It is the door a staff member's **own** Claude (MCP, `POST /mcp`) or ChatGPT (Actions, `/actions/*`) uses to add Email, Phone call and Note entries to the WorkStream with the AI key the person made in KR Homebase (User Settings → AI keys). It also serves the setup page (`/`, `/connector`), the skill (`/skill`, `/skill.zip`), the ChatGPT OpenAPI file (`/openapi.json`) and `/health-check`.

It limits the call rate, passes on only the key, the caller's address, a request id and a downloaded skill's version (`x-kr-skill-version`, read from the script's User-Agent, never from the caller's own header; API patch 137) and what called (`x-kr-ai-app`: `skill`, `mcp` or `actions`, worked out here from that and the path; API patch 138), marks each request with `x-kr-gateway: ai-connector`, and forwards it to `krhomebase-api` through the `API` service binding. The API checks the key, that its owner is signed in to KR Homebase, the hourly and daily limits and every rule (`apps/api/src/features/ai-connector/`); this Worker does not, and must not grow business rules.

The root guides (`AGENTS.md` and `AGENTS_01` to `AGENTS_06`) apply. This folder has no version fields of its own: a change here advances the **API** track (`apps/api/package.json`), as `AGENTS_01` section 5 says, and the Worker reports that track on `/health-check`.

## Rules

1. **No business rules, no database, no secrets.** The key is never stored, logged or checked here beyond "a Bearer header is present" on `/mcp`.
2. **Never forward cookies,** and never return a `Set-Cookie` header. Only the headers in `src/forward.ts` reach the API; adding one is a security change.
3. **The gateway value** `ai-connector` (contracts `AI_CONNECTOR_GATEWAY`) is set only here. `apps/web/app/api/[...path]/route.ts` removes the gateway header from browser requests, and `krhomebase-external-api` sets its own value. Keep all three when changing one.
4. **One set of calls.** MCP and the Actions offer the same three calls from `src/calls.ts`, with the contracts' shapes (`AiClientSearchQuery`, `AiEntryBody`). A new call is added there, to the API, and to the skill together.
5. **The skill** is contracts `AI_CONNECTOR_SKILL`; raise `AI_CONNECTOR_SKILL_VERSION` whenever its words change. Never copy its text into this folder. The personal Claude skill (its `SKILL.md`, the script `scripts/krhomebase.py` and `key.txt`; contracts `aiPersonalSkillFiles`) is built in the browser when a key is made or its skill updated, never here: this Worker never sees it. Its script calls `/actions/*`, so a change to an action's path or answer changes the script too.
6. **Sign-in is the Bearer key only** (the requester, Dec 10, 2026: "Bearer keys only"; `docs/24_AI_Connector_Plan.md` section 5). Do not build OAuth (claude.ai, Claude Desktop's or ChatGPT's Connectors screens) unless the requester asks again.
7. The configuration file is `kr-ai-connector-wrangler.jsonc`; every wrangler command names it with `--config`. `kr-ai-connector-wrangler.local.jsonc` is a copy for local tests only (its API binding has no `remote`, so it joins the API of `pnpm dev`); keep the two the same apart from that, and never deploy with it. Do not run `wrangler deploy`; give the command to the requester.

## Commands

```powershell
$Repo = "D:\Repos\krhomebase"
Set-Location $Repo
pnpm dev:ai-connector       # wrangler dev on port 8795 (inspector 9347); calls the deployed API (live data)
pnpm dev:ai-connector:local # the same, joined to the API of `pnpm dev` (kr-ai-connector-wrangler.local.jsonc): test before a deploy
pnpm deploy:ai-connector    # the requester runs it, after the API that has the /v1/ai routes
pnpm --dir apps/ai-connector run test
```

## Completion checklist

- [ ] No cookies or unlisted headers forwarded; no `Set-Cookie` returned.
- [ ] MCP and the Actions still offer the same calls; the skill version raised if its words changed.
- [ ] `pnpm check` passes.
- [ ] `apps/api/package.json` `patchNum` and `patchDate` advanced once (`AGENTS_01`).
