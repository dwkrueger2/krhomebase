# KR GPT Usage Database Schema 1.1
<small>Version 1.5</small><br>
<small>Updated Dec 10, 2026 9:31pm</small>

A separate Cloudflare D1 database for the KR Homebase GPT Gateway. The gateway Worker (apps/shared/gpt-workers/gpt-models-worker.ts) owns provider calls, credential access, token and cost accounting, and model-connection storage for the krhomebase application. Homebase never sees a provider key: the Super Admin screen sends an encrypted credential envelope, and reports return only whether a key exists. Scope: development prototype.

- Database: `krhomebase_gpt_usage_dev` (Worker binding `GPT_USAGE_DB`)
- Tables: 4, columns: 59, enforced foreign keys: 0, indexes: 8
- Status: built from the SQL files in the previous repository. **The live database has not been read.**

## Files

| File | Purpose |
|---|---|
| `index.html` | Start here. Table catalog, cautions, version history. |
| `schema_full.html` | Relationship map and every relationship. |
| `table_<name>.html` | One page per table. |
| `Schema_GPT_Usage_1.1.sql` | Canonical SQL, copied unchanged from the previous repository. |
| `schema_gpt_usage_1.1_mermaid.md` | Mermaid ERD source. |
| `_source/` | Notes copied unchanged from the previous repository. |
| `migrations/` | The numbered migrations of this database (below). |

## Migrations

Numbered `Migration_GPT<nnn>_<MM>_<DD>_<topic>.sql`, `GPT001` upwards (the requester, Dec 1, 2026; `AGENTS_06`, "The migration log"). Since GPT003 the database keeps a migration log, `kr_schema_migration`, with the same columns as the firm database's. Every migration from GPT004 on opens with its own row as a plain `INSERT`, so it is recorded when it succeeds and fails when applied a second time. Which are applied (read-only, from the repository root):

```powershell
$Repo = "D:\Repos\krhomebase"
Set-Location $Repo
pnpm.cmd exec wrangler d1 execute krhomebase_gpt_usage_dev --remote --config workers/gpt-workers/gpt-models-worker.jsonc --command "SELECT id, file_name, applied_at FROM kr_schema_migration ORDER BY id;"
```

| File | What it does | State |
|---|---|---|
| `migrations/Migration_GPT001_09_04_kr_gpt_connection_id.sql` | `kr_gpt_connection_id` on `gpt_model_connection` and `gpt_usage`, and the connection's config columns. Was `_source/Migration_20260904_kr_gpt_connection_id.sql`. | Applied in the previous repository; recorded by GPT003. |
| `migrations/Migration_GPT002_12_01_usage_metadata.sql` | Adds `gpt_usage.latency_ms` and `gpt_usage.request_metadata` (JSON: purpose, route, gateway id, the caller's flat values; never text), for reviewing AI requests later (repository patch 82, the AI Gateway step). Was `_source/Migration_20261201_usage_metadata.sql`. | Applied by the requester Dec 1, 2026 (both columns checked read-only); recorded by GPT003. The table pages and `Schema_GPT_Usage_1.1.sql` do not show the two columns yet. |
| `migrations/Migration_GPT003_12_01_migration_log.sql` | Creates `kr_schema_migration` and records GPT001 to GPT003 (repository patch 84). Fails if applied twice. | Written Dec 1, 2026; for the requester to apply. |
| `migrations/Migration_GPT004_12_01_connection_code_default.sql` | `gpt_model_connection.gpt_code` (seven capital letters and digits, like a WSID; unique per application) and `is_default` (the firm default model; one per application, partial unique index). Repository patch 86. | Written Dec 1, 2026; for the requester to apply before the GPT Worker of repository patch 86. |
| `migrations/Migration_GPT005_12_01_connection_settings.sql` | `gpt_model_connection.settings_json`: each model connection keeps its own approved settings (temperature, system instruction, token rates), so saving a second model no longer replaces the first's; the settings saved last are copied onto their model. `gpt_approved_application` stays (the settings saved last). Repository patch 87. | Written Dec 1, 2026; for the requester to apply, before or after the GPT Worker of repository patch 87. |
| `migrations/Migration_GPT006_12_10_request_outcomes.sql` | `gpt_usage.outcome_detail` (JSON: each try's outcome, finish reason and tokens, and the mismatches; never text), the index `idx_gpt_usage_status_requested`, and the table `gpt_failed_reply` (a failed request's reply and the messages sent, kept 7 days, at most 500 rows). Repository patch 158, plan `docs/23_GPT_Failure_Tracking_Plan.md`. The table pages and `Schema_GPT_Usage_1.1.sql` do not show them yet. | Written Dec 10, 2026; for the requester to apply before the GPT Worker of repository patch 158. |

## Confirm against the live database (read-only)

Run from the directory you used for the Schema 9.0 export. This only reads.

```powershell
$Db  = "krhomebase_gpt_usage_dev"
$Sql = "SELECT type, name, tbl_name, sql FROM sqlite_schema WHERE name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' ORDER BY type, name"
$Out = Join-Path $PWD "live_schema_gpt_usage.json"
pnpm exec wrangler d1 execute $Db --remote --json --command $Sql | Out-File -Encoding utf8 $Out
```

Save the result as `_source/live_schema.json` in this folder and ask for a comparison against the documented tables.

## Related

- `../Schema_9.0` Homebase operational database
- `../Schema_Public_Inquiry_v2.0` and `../Schema_GPT_Usage_1.1` the two other databases
