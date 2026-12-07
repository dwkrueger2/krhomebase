# Schema 9.0 - KR Homebase operational database
<small>Version 1.0</small><br>
<small>Updated Dec 7, 2026 2:03am</small>

The canonical documentation of the `krhomebase` database, the one this repository's API binds. Rebuilt on 2026-12-07 from the live D1 schema of **krhomebase** (read with `wrangler d1 execute ... --command "SELECT ... FROM sqlite_schema"`), keeping the hand-written explanations of the Schema 8.0 pages. It supersedes Schema 8.0 and takes in every migration from 000 to 138.

Open `index.html` in a browser (works from a local file path or the WebStorm server).

| Count | Value |
|---|---|
| Tables | 142 |
| Columns | 1924 |
| Foreign keys | 354 |
| Indexes | 309 |
| Views | 3 |
| Triggers | 1 |
| Domains | 19 |

## Files

| File | Purpose |
|---|---|
| `index.html` | Landing page: counts, searchable catalog grouped by domain, source links. |
| `schema_full.html` | Domains, every foreign key, cross-domain links, views, triggers, Mermaid source. |
| `table_<name>.html` | One page per table (142 pages). |
| `schema_review.html` | Findings and recommendations from the rebuild. |
| `changes_8_0_to_9_0.html` | New tables, added columns, changed checks and indexes, and the 28 migrations since 8.0. |
| `schema_d1_v9_0.sql` | Canonical DDL exactly as D1 stores it, tables in dependency order. It builds an empty database that matches the live one, and the API's tests build their database from it (`apps/api/test/fakes.ts`). |
| `schema_d1_v9_0_mermaid.md` | Mermaid ERD source per domain. |
| `style.css`, `docs.js`, `sidebar.js` | Local assets. No CDN, fonts, or network calls. |
| `migrations/` | Every migration file of the `krhomebase` database (below). |
| `_source/live_schema.json` | Raw wrangler export this documentation was built from. |
| `_source/live_schema_8_0.json` | The Schema 8.0 export, kept for the comparison with 8.0. |
| `_source/build_schema_docs.mjs` | The generator that wrote the pages, the SQL and the Mermaid file. |
| `_source/notes_9_0.json` | Text the generator needed that the 8.0 pages did not hold: the new tables and columns, the new domain, the migration list. |

## What changed since 8.0

- 18 new tables: `workstream_activity_type`, `task_note`, `workspace_tool`, `workspace_tool_token`, `workspace_tool_audit`, `user_preference`, `homebase_feedback`, `homebase_feedback_marker`, `homebase_feedback_image`, `homebase_feedback_note`, `kr_schema_migration`, `employee_shift_status`, `contact_photo`, `workspace_tool_watch`, `workspace_tool_call_list`, `workspace_tool_open_list`, `billing_plan`, `billing_plan_line`.
- 11 existing tables gained columns; `client_member` allows five more roles (migration 137); the one-open-email-link index of `payment_request` was split in two (migration 096). See `changes_8_0_to_9_0.html`.
- No table or column was removed.
- A new domain, "Application Settings, Feedback, and Outside Tools", holds the preference, feedback and outside-tool tables.
- Schema 8.0 was read from `krhomebase_dev`; 9.0 is read from the live `krhomebase`.

## Regenerating

The pages are generated, not edited by hand. After a migration changes the schema, export the live schema read-only and rebuild this folder in place (from the repository root, PowerShell):

```powershell
$Repo = "D:\Repos\krhomebase"
$Api  = Join-Path $Repo "appspi"
$Src  = Join-Path $Repo "docs\Schema_9.0\_source"
$Sql  = "SELECT type, name, tbl_name, sql FROM sqlite_schema WHERE name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' ORDER BY type, name"
Set-Location $Api
pnpm.cmd exec wrangler d1 execute krhomebase --remote --config kr-api-wrangler.jsonc --json --command $Sql | Out-File -Encoding utf8 (Join-Path $Src "live_schema.json")
Set-Location $Repo
node docs\Schema_9.0\_source\build_schema_docs.mjs --prev docs\Schema_9.0 --out docs\Schema_9.0 --prevSource docs\Schema_9.0\_source\live_schema_8_0.json --version 9.0 --prevVersion 8.0 --date 2026-12-07
```

- The generator reads each table's description, developer notes, column descriptions, table-check explanations, usage notes and hand-written sections (such as `table_lookup.html`'s "How KR Homebase uses this table") from the pages it is given as `--prev`, so text added to a page here by hand is kept. Run on an unchanged export it rewrites every file exactly as it was.
- `_source/live_schema_8_0.json` is the Schema 8.0 export (from `krhomebase_dev`, 2026-10-24), kept so the "new since 8.0" marks and `changes_8_0_to_9_0.html` stay right on a rebuild.
- A new table or column needs a description: add it to `_source/notes_9_0.json` (`tables`, `columns`, `placement` for a new table's domain) or to the page by hand. The generator prints any table or column that has none, and checks that the SQL file builds an empty database with the export's counts.
- For Schema 10.0, make `docs/Schema_10.0/_source/` with the new export and a `notes_10_0.json`, and run with `--prev docs\Schema_9.0 --out docs\Schema_10.0 --version 10.0 --prevVersion 9.0` and today's `--date`.

## Migrations (`migrations/`)

Every change to the `krhomebase` database is a migration file in `migrations/`, applied by the requester (`AGENTS_06_d1-migration-procedures.md`). The files moved here from `docs/Schema_8.0/migrations/` with this rebuild (repository patch 139); git history keeps the old place, and older task lists still name it.

- Each file is named `Migration_Patch<repository patch>_<MM>_<DD>_<topic>.sql`. It says at the top what it changes, what it expects first, and the commands to check, apply and verify it.
- Every migration records itself in `kr_schema_migration` (migration 044); since Dec 1, 2026 its first statement is its own row, as a plain `INSERT`, so a second run fails before it changes anything. To see what is applied (read-only, from `apps\api`):

  ```powershell
  pnpm.cmd exec wrangler d1 execute krhomebase --remote --config kr-api-wrangler.jsonc --command "SELECT id, file_name, applied_at FROM kr_schema_migration ORDER BY id;"
  ```

- On Dec 7, 2026 all 28 files here (000 to 138) are recorded as applied, and Schema 9.0 describes the result. The files stay as the record of how the database got here; `pnpm deploy:check-tools` reads this folder for waiting migrations.
- A new migration is added here and the table pages it changes are updated in the same change set (`AGENTS_06`, "Documentation requirements").
