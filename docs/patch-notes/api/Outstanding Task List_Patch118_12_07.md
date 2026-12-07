# Outstanding Task List: API Patch 118

<small>Version 1.0</small><br>
<small>Updated Dec 7, 2026 2:12am</small>

**Track:** API  **Version:** 1.2.0  **Patch:** 118  **Patch date:** 12-07
**Previous list:** `Outstanding Task List_Patch117_12_07.md`
**Same change set:** repository patch 139 (Schema 9.0), web patch 675. No migration.

## Completed by this patch

- **Schema 9.0 references.** The `lookup` comment, the "Tables (Schema 9.0)" notes and the test headers name `docs/Schema_9.0`; `scripts/check-tools-before-deploy.ts`, `scripts/toolCallTables.ts`, `test/deployToolCheck.test.ts` and `it.test.ts` read `docs/Schema_9.0` and its `migrations/`.
- **`test/fakes.ts`:** `fullSchema` builds from `docs/Schema_9.0/schema_d1_v9_0.sql` (every applied migration included) with the rows of migrations 033, 077 and 137; `kr_schema_migration` is left out (no log unless a test builds one) and the `workspace_tool*` tables still come from their migration files. `withoutLicenseMigration`, `withoutFeedbackMigration` and `withoutContactPhotoMigration` take those parts out of the 9.0 statements. `SCHEMA_8_0` is now `SCHEMA_9_0`.
- `openapi.json` rewritten: the IT migration log's `fileName` description names `docs/Schema_9.0/migrations`. No route, no call number changed.

## Immediate (the requester)

1. Commit with repository patch 139 and web patch 675. No deploy needed for this patch.

## Open

- `contact-maintenance/queries.ts` `CLIENT_HISTORY_TABLES` does not list `billing_plan.client_id` (a foreign key to `client` since migration 116); its comment still says Schema 8.0.
- Link a person who died to their estate's contact (an entity contact role such as "Decedent"). This needs a `lookup` row and the editor; it was not built.
