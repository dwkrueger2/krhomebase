# Outstanding Task List: Repository Patch 139

<small>Version 1.0</small><br>
<small>Updated Dec 7, 2026 2:12am</small>

**Track:** Repository  **Version:** 1.2.0  **Patch:** 139  **Patch date:** 12-07
**Previous list:** `Outstanding Task List_Patch138_12_07.md`
**Same change set:** API patch 118, web patch 675. No migration.

## Completed by this patch

- **Schema 9.0** (`docs/Schema_9.0`, open `index.html`), built from the live `krhomebase` database (read-only export, Dec 7, 2026): 142 tables, 1,924 columns, 354 foreign keys, 309 indexes, 3 views, 1 trigger; 19 domains.
  - Since Schema 8.0: 18 new tables, 11 tables with new columns, the wider `client_member` role list (migration 137), the changed open pay link indexes; no table dropped. `changes_8_0_to_9_0.html` lists each with its migration.
  - Every table page, `index.html`, `schema_full.html`, `schema_review.html`, `schema_d1_v9_0.sql` (tables in foreign-key order, each statement after a `-- <kind>: <name>` line; the one loop, `user` and `media_asset`, is named in its header), `schema_d1_v9_0_mermaid.md` and `README.md`. The hand-written text of 8.0 is kept; the `lookup` page's "How KR Homebase uses this table" matches the live rows.
  - The pages are made by `docs/Schema_9.0/_source/build_schema_docs.mjs` with `_source/notes_9_0.json` (the new text); rebuilding in place gives the same files. It replaces the hand instructions file of 8.0.
- **Migrations moved** from `docs/Schema_8.0/migrations/` to `docs/Schema_9.0/migrations/` (28 files, all applied live); their path comments name the new place.
- **`docs/Schema_8.0` deleted.** Each file has a home: the table pages, index, full and review pages, sidebar, `docs.js` and `style.css` are rebuilt in 9.0; `schema_d1_v8_0.sql` and its mermaid are replaced by the 9.0 files; `_source/live_schema.json` is kept as `docs/Schema_9.0/_source/live_schema_8_0.json`; `README.md` by the 9.0 README; `changes_7_0_to_8_0.html` is history (in git); `00_GPT_Instructions_Robust_Database_Schema_Documentation.md` by the builder.
- **References:** every current reference to `Schema_8.0`, `Schema 8.0` and `schema_d1_v8_0.sql` now names 9.0: the `lookup` comment in the API and web code and the contracts, `apps/api/test/fakes.ts` and the tests, `check-tools-before-deploy.ts`, `toolCallTables.ts`, the IT catalog's `schemaDoc`, `Deploy-Krhomebase.ps1`, `Get-Feedback.ps1`, the guides and docs, and the links of the Public Inquiry and GPT Usage schema spaces. `pnpm openapi` rewritten (one description); `pnpm tool-calls` found nothing to change.
- **The test database** (`createTestD1({ fullSchema: true })`) builds from `schema_d1_v9_0.sql` instead of 8.0 plus fourteen migrations, with the rows the migrations add (033's role set, 077's and 137's `lookup` rows); the `without...Migration` options take the same parts out.
- Guides: `AGENTS.md` 2.65, `AGENTS_06` 1.9 (the migration folder and the move), `apps/api/AGENTS.md` 2.12.

## Immediate (the requester)

1. Commit with API patch 118 and web patch 675. Nothing to deploy for this patch: the code changes are comments, one contract description and the tests; the next deploy carries them.

## Open

- History left as it was, on purpose: the four migration headers "Expected starting schema: Schema_8.0" (016, 026, 031, 033); `docs/08_Settings_Dashboard_Plan.md` ("Database (Schema 8.0)"), `docs/API/WorkStream_AsIs_Reference.md`, `workstream/rules.ts` ("the table was in Schema 8.0"), the older task lists, and `packages/tool-sdk/SDK-Distribution-Handoff_Patch073_11_21.md` (changing it would advance the tool kit track).
- `contact-maintenance/queries.ts` `CLIENT_HISTORY_TABLES` says "every foreign key to `client` in Schema 8.0"; Schema 9.0 adds `billing_plan.client_id`, which it does not list. A client release over a billing plan is not checked by that table list (another session's file; not changed here).
- Three `lookup` settings rows the code names (`lk_kr_billing_note_ai`, `lk_kr_contact_reading`, `lk_kr_tool_call_check`) are not in the live database until first saved; the `lookup` page says so.
- Clint and Emily Yates's own joint account, made in KR Homebase (the requester, Dec 7, 2026: later).
