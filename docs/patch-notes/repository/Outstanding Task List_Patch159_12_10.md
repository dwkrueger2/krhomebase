# Outstanding Task List: Repository Patch 159

<small>Version 1.3</small><br>
<small>Updated Dec 11, 2026 1:01am</small>

**Track:** Repository  **Version:** 1.2.0  **Patch:** 159  **Patch date:** 12-10
**Previous list:** `Outstanding Task List_Patch158_12_10.md`
**Same change set:** API patch 135 and web patch 701, migration 159 (`krhomebase`).
**Asked for:** the requester, Dec 10, 2026: a WorkStream connector so each staff member's own GPT can add entries with their own key, tracked, with a wipe by report; then "Yes, save this plan", a key working only while its owner is signed in, AI entries going straight in with a short label badge the person picks, "Every staff member should make the keys", "Let's just go ahead and do Claude, MCP, and ChatGPT ... the skill ... downloadable and injectable", the public door ai.krhomebase.com, and "I think you can go ahead and move forward with this, but you can stop if you have questions." Plan: `docs/24_AI_Connector_Plan.md`.

## Completed by this patch

- Migration 159 (`docs/Schema_9.0/migrations/Migration_Patch159_12_10_ai_connector.sql`): `ai_connector_key` and `ai_connector_entry`, opening with its own `kr_schema_migration` row.
- Contracts: `packages/contracts/src/aiConnector.ts` (keys, limits, connector calls, the badge words, the skill `AI_CONNECTOR_SKILL` 1.0.0); `aiKey` on a WorkStream entry; the IT catalog lists `krhomebase-ai-connector` (`it.ts`).
- New Worker `krhomebase-ai-connector` in `apps/ai-connector` (a workspace package, in `pnpm check`): the setup page, `/health-check` (the API track), `/skill` and `/skill.zip`, the MCP server at `POST /mcp` (tools `find_client`, `log_workstream_entry`, `whoami`; the skill as its instructions and as a prompt), `/openapi.json` and `/actions/*` for a ChatGPT custom GPT; the setup page gives the steps for Claude in the browser or Desktop app (the personal skill), Claude Code and ChatGPT; `/skills` and `/skill.md` answer as `/skill`; rate limit `AI_RATE_LIMITER` (namespace 2002, 60 a minute). No new dependency (zod and the contracts were already in the workspace; `pnpm-lock.yaml` gained the package's entry). 17 tests.
- **The personal Claude skill** (the requester, Dec 11, 2026; plan section 3.2): contracts `storedZip.ts` (the ZIP writer, moved from the Worker, with `utf8Bytes`) and `aiPersonalSkillFiles`, `aiPersonalSkillZip`, `aiPersonalSkillFileName` in `aiConnector.ts` (`SKILL.md`, `scripts/krhomebase.py`, `key.txt`); the two skills share their rules. Tested in `aiPersonalSkill.test.ts`, and the script was run against a stand-in server (find, an entry, a refusal, no connection).
- Root `package.json`: `dev:ai-connector` (port 8795, inspector 9347), `dev:ai-connector:local` (the same port, joined to the API of `pnpm dev` through `apps/ai-connector/kr-ai-connector-wrangler.local.jsonc`, to test before a deploy; checked Dec 11, 2026: the binding showed `local [connected]` and a made-up key got `AI_KEY_INVALID` from the local API), `deploy:ai-connector`, `stop:port:8795`, `stop:port:9347` (also in `stop:ports:all`), the package in `typecheck` and `test`.
- `docs/24_AI_Connector_Plan.md` 1.1 (stages 1 to 6 built; the Worker in `apps/`, not `workers/`); root `AGENTS.md` 2.78 (index, layout, ports, commands, scripts, dependency rule); `apps/ai-connector/AGENTS.md` 1.0 (new); `docs/04_Deployed_Architecture.md` 4.3 (section 7).

## Not done

- **OAuth sign-in: not built, by decision** (the requester, Dec 10, 2026: "Bearer keys only"). The Connectors screens of claude.ai, Claude Desktop and ChatGPT therefore cannot add it; Claude Code and a ChatGPT custom GPT's Actions can.
- Not deployed; the Custom Domain `ai.krhomebase.com` not added. Until then the IT Overview's row for the Worker says its health route could not be read.
- Not tried end to end with a real Claude or ChatGPT (needs the deploy); the MCP replies were checked by the tests only. The personal skill has not been tried in Claude itself: whether Claude's code execution reaches `ai.krhomebase.com` once allowed (people have reported allowed domains not taking effect) must be tried with one key after the deploy, and Cloudflare must not challenge the script's requests (User-Agent `krhomebase-skill/1.0.0`).
- `ai.krhomebase.com` does not exist in DNS yet (checked Dec 10, 2026): nothing answers there until the deploy and the Custom Domain.
- Not seen in the browser: the AI keys card, the badge and the IT diagram's new box.
- The Schema 9.0 pages do not show the two new tables yet.
- No help tour for AI keys (the requester decides).
- The tool kit is not changed (the connector is not an outside tool); no kit release is needed.
- Carried from list 158: GPT006 and the GPT Worker, API 134 and web 700 if not deployed yet; the rest of list 158's open items.

## Immediate (the requester)

1. Migration 159 on `krhomebase` (commands in the migration's header).
2. `pnpm deploy:hotDelay3` (API 135 and web 701 together).
3. `pnpm deploy:ai-connector`, then the Custom Domain `ai.krhomebase.com`.
