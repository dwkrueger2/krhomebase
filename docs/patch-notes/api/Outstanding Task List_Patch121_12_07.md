# Outstanding Task List: API Patch 121

<small>Version 1.0</small><br>
<small>Updated Dec 7, 2026 12:51pm</small>

**Track:** API  **Version:** 1.2.0  **Patch:** 121  **Patch date:** 12-07
**Previous list:** `Outstanding Task List_Patch120_12_07.md`
**Same change set:** web patch 680 (stages B, C and E of the Leads and WorkStream plan, and the Leads filter; the requester, Dec 7, 2026: "Go ahead and implement stage B,C,E. add in a main workstream filters ... need a filter for LEADs"). No migration.

## Completed by this patch

- **The feed's owner filter:** `GET /v1/workstream/feed` takes `owner` (contracts `WorkstreamFeedOwner`: `lead` or `client`). `lead` lists only entries that belong to a lead (`w.lead_id IS NOT NULL`), `client` only a client account's (`w.client_id IS NOT NULL`); left out, every entry as before. `ActivityFilter.ownerKind` in `workstream/queries.ts`, passed by `feedActivities`. Another value answers 422 `VALIDATION_FAILED`.
- Sandbox: the feed route (`apps/sandbox-api/src/routes.ts`, `activitiesFor`) applies `owner` to its sample entries.
- Test (`workstream.test.ts`): `owner=lead`, `owner=client`, with a type filter, and a refused value.
- `openapi.json` and `tool-calls.json` rewritten; `pnpm tool-calls` found the new field optional and safe for older tools (the feed's call number unchanged). `apps/api/AGENTS.md` 2.15 (Communications / WorkStream).

## Immediate (the requester)

1. Commit with web patch 680.
2. Deploy API then web: `pnpm deploy:hotDelay3`. No migration.

## Open

- From list 120: the tools decision on lead create and convert (call numbers not raised); stage D (one shared composer).
- From list 119: writes outside the API are not in `/v1/changes`; `CLIENT_HISTORY_TABLES` lacks `billing_plan.client_id`; a "Decedent" contact role; splitting a joint account.
