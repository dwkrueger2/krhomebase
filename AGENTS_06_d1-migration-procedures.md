# AGENTS 06: Cloudflare D1 Migration Procedures

<small>Version 1.9</small><br>
<small>Updated Dec 7, 2026 2:11am</small>

This guide defines the SQL compatibility rules for Cloudflare D1 migrations, data imports and read-only schema verification in this repository.

## D1 SQL rules

- Treat D1 as SQLite, not MySQL. Do not use MySQL stored procedures, `CREATE FUNCTION`, delimiter commands, or other server-specific SQL features in migration files.
- D1 executes an uploaded SQL file inside an implicit transaction. Do not include `BEGIN`, `BEGIN TRANSACTION`, `BEGIN IMMEDIATE`, `COMMIT`, or `ROLLBACK` in a migration file.
- D1 enforces foreign keys. If schema changes temporarily violate relationships, put `PRAGMA defer_foreign_keys = on;` near the beginning of the migration and ensure every relationship is valid before the implicit transaction commits.
- Create tables before declaring foreign keys that reference them. Do not rely on SQLite accepting a forward reference to a table that has not yet been created; D1 import guidance requires referenced tables to exist first.
- Avoid circular foreign-key dependencies. If two tables need to refer to one another, choose one authoritative foreign key and keep the reverse value as an application-validated reference, or use a D1-supported two-stage design that does not declare either foreign key before its referenced table exists.
- **Dropping or renaming a table or column** (repository patch 110): look the table up in `apps/api/openapi/tool-calls.json`. Every call that lists it may stop working for outside tools; settle each one as `apps/api/AGENTS.md`, "Call numbers", says, and name them to the requester with the migration.
- Do not assume that `IF EXISTS` makes a destructive rebuild safe. Before dropping or renaming a table, inspect its incoming foreign keys and preserve any required rows in a temporary renamed table.
- Prefer explicit column lists for data-preserving `INSERT ... SELECT` statements. Verify that the source schema exists on the target D1 database before relying on a migration path.
- Keep migration statements reasonably small. Split large data imports rather than creating one oversized statement.
- Do not create, alter or drop `_cf_KV`. It is a Cloudflare-internal table that appears in `sqlite_schema` and is not part of the Homebase schema.

## Databases

| Database | Role | Rule |
|---|---|---|
| `krhomebase` | This repository's database (binding `krhomebase`, id in `apps/api/kr-api-wrangler.jsonc`). | Read-only for agents. The requester applies every change. |
| `krhomebase_dev` | Source of the baseline copy. | Read-only. |
| `krhomebase_05_2026_v5` | Old live database. | Do not touch unless the requester names it in the prompt. |
| `krhomebase_gpt_usage_dev` | The GPT models Worker's database (binding `GPT_USAGE_DB`, config `workers/gpt-workers/gpt-models-worker.jsonc`; schema space `docs/Schema_GPT_Usage_1.1`). | Read-only for agents. The requester applies every change. |

Only `apps/api` binds `krhomebase`. **Migration files live in `docs/Schema_9.0/migrations/`** (the requester, Nov 15, 2026): each one changes the database Schema 9.0 documents, so it sits beside that documentation. They moved there from `docs/Schema_8.0/migrations/` with the Schema 9.0 documentation in repository patch 139; older task lists and migration headers still name the old place. The name is `Migration_Patch<repository patch>_<MM>_<DD>_<topic>.sql` (`Migration_Patch044_11_15_schema_migration.sql`). They moved there from `docs/patch-notes/repository/` in repository patch 45; older task lists still name the old place. `packages/db/migrations` (open decision 10 in `docs/01_Architecture_Proposal.md`) may replace this folder later. Never put a migration into a folder that is applied automatically.

**The GPT usage database** (`krhomebase_gpt_usage_dev`) keeps its migrations beside its schema space, in `docs/Schema_GPT_Usage_1.1/migrations/` (the requester, Dec 1, 2026). They have their own numbering, not the repository patch: `Migration_GPT<nnn>_<MM>_<DD>_<topic>.sql`, `GPT001` upwards, one more than the highest file in the folder (`Migration_GPT003_12_01_migration_log.sql`). `gpt.test.ts` (apps/api) fails when a file breaks the numbering. Commands name the database and the Worker's config: `pnpm.cmd exec wrangler d1 execute krhomebase_gpt_usage_dev --remote --config workers/gpt-workers/gpt-models-worker.jsonc ...`, from the repository root.

Any other database that gets migrations follows the same pattern: a `migrations/` folder in its schema space, its own prefix and number, and its own migration log (below), created by its first numbered migration.

## Verification and execution

Agents may run read-only D1 inspection, but the requester (the database owner for the session) applies migrations. Every command shown to the requester must establish the repository location first and use variables for long values:

```powershell
$Repo = "D:\Repos\KrhomebaseGPT"
$Db   = "krhomebase"
$SetLocation = $Repo
Set-Location $SetLocation
pnpm.cmd exec wrangler d1 execute $Db --remote --command "PRAGMA table_info(workstream_activity);"
```

Before and after a migration, inspect `PRAGMA table_info`, `PRAGMA foreign_key_list`, and `PRAGMA foreign_key_check` for affected tables. Do not retry a failed remote migration until the failing statement or D1 constraint behavior has been isolated. Wrangler can surface the opaque `D1_RESET_DO` response when a remote execution is reset; that response is not itself a useful SQL diagnostic, so inspect the Wrangler log and validate the migration's statement order and foreign-key graph.

When a migration changes a table's shape, test it against the actual current schema or a disposable D1-compatible SQLite database before asking the owner to run it remotely. Never claim that a migration was applied unless the owner's command and a read-only post-migration verification both succeed.

**Outside tools (repository patch 113).** After writing a migration for `krhomebase`, run the read-only `pnpm deploy:check-tools` before giving it to the requester. It tries every waiting migration on an empty copy of the live tables, in memory, and names the tools whose calls use a table or column that goes away or gets stricter. Tell the requester the result. When it names a tool, or is not sure, the requester decides before the migration is applied. It does not see changed rows (for example a `lookup` row).

## The migration log (`kr_schema_migration`)

The requester's rule (Nov 15, 2026): a successful migration records itself in the database, so anyone can ask which migrations are applied. **Every migration tracks itself, on every database** (the requester, Dec 1, 2026): a migration file without its own log row is not finished. Each database has its own table `kr_schema_migration`, with the same columns: `id`, `file_name`, `applied_at`, `recorded_at`, `applied_by`, `summary`.

| Database | Log created by | `id` |
|---|---|---|
| `krhomebase` | migration 044 | the three-digit repository patch number (`'044'`) |
| `krhomebase_gpt_usage_dev` | migration GPT003 | `'GPT'` and three digits (`'GPT003'`; CHECK `GLOB 'GPT[0-9][0-9][0-9]'`) |

- **A migration fails when it is applied a second time** (the requester, Dec 1, 2026). **The first statement of every new migration file** is its own row, as a plain `INSERT` (never `INSERT OR IGNORE`):

  ```sql
  INSERT INTO kr_schema_migration (id, file_name, applied_at, recorded_at, applied_by, summary) VALUES
    ('085', 'Migration_Patch085_12_02_example.sql', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), 'wrangler d1 execute --file (the requester)', 'What it changed, in one line.');
  ```

  A second run stops at that statement ("UNIQUE constraint failed: kr_schema_migration.id") before anything else changes. D1 runs an uploaded file inside one implicit transaction, so the row stays only when every statement after it succeeds too; a failed migration leaves no row and changes nothing.
- The statements after the row need not be written to survive a second run (`IF NOT EXISTS`, `OR IGNORE`); the row is the guard. A migration that creates a database's log starts with `CREATE TABLE kr_schema_migration` (no `IF NOT EXISTS`), then its own row.
- **Migrations written before this rule** keep their form: the firm database's end with `INSERT OR IGNORE` (written last, since 044), and GPT001 and GPT002 were recorded by GPT003. Do not run any of them again.
- **Before writing a migration,** check the log read-only, and name what it depends on (for the GPT usage database: `krhomebase_gpt_usage_dev` with `--config workers/gpt-workers/gpt-models-worker.jsonc`, from the repository root):

  ```powershell
  $Repo = "D:\Repos\KrhomebaseGPT"
  $Api  = Join-Path $Repo "apps\api"
  $Db   = "krhomebase"
  $SetLocation = $Api
  Set-Location $SetLocation
  pnpm.cmd exec wrangler d1 execute $Db --remote --config kr-api-wrangler.jsonc --command "SELECT id, file_name, applied_at FROM kr_schema_migration ORDER BY id;"
  ```

- **After the requester applies one,** the same read-only query must list its row. That, with the usual `PRAGMA` checks, is the verification. A migration is reported as applied only after both.
- **Migrations before the log** (016, 026, 031, 033 and 034) were recorded by migration 044 with `applied_at` NULL, after a read-only check that each one's tables or columns exist. On the GPT usage database, GPT001 and GPT002 were recorded the same way by GPT003 (checked read-only on Dec 1, 2026).

## Data imports and exports (snapshots)

Exports and imports of row data touch client information. In addition to the rules above:

- Dumps live only in `snapshots/`, which is git-ignored. Never open, print, summarize or commit a dump, and never paste rows into a reply or a test.
- An export can include statements D1 will not accept on import, such as `sqlite_sequence` updates, `PRAGMA` and `BEGIN`/`COMMIT` lines. Remove them before importing.
- A data-only import must insert parent rows before child rows. `scripts/snapshot/order-data.mjs` reorders a data export using `scripts/snapshot/fk-graph.json`, and moves the two loop columns listed there into `UPDATE` statements at the end. It prints table names and row counts only. If the schema gains a table or foreign key, update `fk-graph.json` in the same change set.
- After any import, verify with row counts per table and `PRAGMA foreign_key_check`, and compare against the source database. Report counts only.
- Delete working dump files from `snapshots/` when the import is verified; keep the cleaned schema file.

## Documentation requirements

Every D1 migration must explain its expected starting schema, whether rows are preserved or intentionally discarded, foreign-key ordering decisions, and the read-only verification query to run afterward. If a Worker generates a value used by a constraint, document the Worker function and the database constraint as separate responsibilities. When a migration changes the schema, update the schema documentation (`docs/Schema_9.0` or the matching schema space) in the same change set, and update the contracts and queries that use the changed tables.
