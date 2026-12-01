# Outstanding Task List: Repository Patch 84

<small>Version 1.0</small><br>
<small>Updated Dec 1, 2026 7:34am</small>

**Track:** Repository (root `package.json`)
**Version:** 1.2.0  **Patch:** 84  **Patch date:** 12-01
**Previous list:** `Outstanding Task List_Patch083_12_01.md`
**Same change set:** API patch 69 (its tests). Branch `impeccable-11-09`.

## Completed by this patch

The requester (Dec 1, 2026): the GPT usage database tracks its migrations like the firm database, each migration has a number at the start of its name, a migration fails when applied twice, and the AGENTS guides make every migration track itself.

- **Numbered migrations** in the new folder `docs/Schema_GPT_Usage_1.1/migrations/`, named `Migration_GPT<nnn>_<MM>_<DD>_<topic>.sql`:
  - `Migration_GPT001_09_04_kr_gpt_connection_id.sql` (was `_source/Migration_20260904_kr_gpt_connection_id.sql`). A header was added; the SQL is unchanged.
  - `Migration_GPT002_12_01_usage_metadata.sql` (was `_source/Migration_20261201_usage_metadata.sql`). The header was rewritten; the SQL is unchanged.
  - Both were already applied. Claude checked read-only on Dec 1, 2026: `gpt_model_connection.kr_gpt_connection_id`, `gpt_usage.latency_ms` and `gpt_usage.request_metadata` exist, and there was no log table.
- **New `Migration_GPT003_12_01_migration_log.sql`:**
  - It creates `kr_schema_migration` in `krhomebase_gpt_usage_dev`, with the firm database's columns. The `id` must be `GPT` plus three digits, and `file_name` must be the numbered name.
  - It records itself, and records GPT001 and GPT002 with `applied_at` NULL.
  - Applied twice, it fails at its first statement (`CREATE TABLE` without `IF NOT EXISTS`).
- **`AGENTS_06` 1.6:**
  - Every migration on every database tracks itself.
  - **The first statement of every new migration is its own row, as a plain `INSERT`**, so a second run fails before anything changes. This replaces the firm database's `INSERT OR IGNORE` written last; migrations already written keep their form.
  - The GPT usage database row, its folder and numbering, and the log table for both databases.
- **Other guides and docs:**
  - **`AGENTS.md` 2.40:** the rule in the guide index, and the GPT schema line.
  - **Schema GPT Usage README:** 1.1, with the migrations table and the read-only log query.
  - **Other files:** `index.html` links, `workers/gpt-workers/README.md` 1.6, the Worker's two comments, and `docs/04_Deployed_Architecture.md` 3.4.

### Checks

- `gpt.test.ts` (API patch 69) runs GPT002 and GPT003 on the test database and checks four things:
  - The three rows are recorded.
  - A second run of either migration fails and changes nothing.
  - The CHECK rules refuse ids and file names outside the numbering.
  - Every file in the folder is numbered in order, and every migration from GPT004 on opens with its own plain `INSERT`.
- `pnpm check` result: see the final report.

## Immediate (the requester)

1. Commit with API patch 69.
2. **Apply GPT003** (the GPT usage database, not `krhomebase`):

   ```powershell
   $Repo = "D:\Repos\krhomebase"
   Set-Location $Repo
   pnpm.cmd exec wrangler d1 execute krhomebase_gpt_usage_dev --remote --config workers/gpt-workers/gpt-models-worker.jsonc --file docs/Schema_GPT_Usage_1.1/migrations/Migration_GPT003_12_01_migration_log.sql
   ```

3. **Verify** (read-only). It should list three rows, GPT001 to GPT003:

   ```powershell
   $Repo = "D:\Repos\krhomebase"
   Set-Location $Repo
   pnpm.cmd exec wrangler d1 execute krhomebase_gpt_usage_dev --remote --config workers/gpt-workers/gpt-models-worker.jsonc --command "SELECT id, file_name, applied_at FROM kr_schema_migration ORDER BY id;"
   ```

No Worker or app deploy is needed for this patch: the Worker change is two comments.

## Later

- Bring the `docs/Schema_GPT_Usage_1.1` table pages and SQL up to the GPT002 columns and the `kr_schema_migration` table (a 1.2 of that schema documentation).
