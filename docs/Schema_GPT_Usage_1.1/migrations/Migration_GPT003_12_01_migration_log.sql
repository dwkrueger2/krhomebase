-- file: docs/Schema_GPT_Usage_1.1/migrations/Migration_GPT003_12_01_migration_log.sql
-- Migration GPT003 (Dec 1, 2026; repository patch 84): the migration log of the GPT usage database.
-- Database: krhomebase_gpt_usage_dev (the GPT models Worker's GPT_USAGE_DB). Not the firm database krhomebase.
--
-- Purpose (the requester, Dec 1, 2026): this database tracks its migrations the way the firm database does (migration
-- 044, kr_schema_migration; AGENTS_06, "The migration log"), and a migration fails when it is applied a second time.
-- The table has the firm database's name and columns, so the same query answers on both. Its ids are this database's
-- own sequence, 'GPT001' upwards, the number at the start of each file name in docs/Schema_GPT_Usage_1.1/migrations/.
--
-- Applied twice it fails at its first statement (CREATE TABLE without IF NOT EXISTS: "table kr_schema_migration
-- already exists") and changes nothing. Every later migration of this database opens with its own row as a plain
-- INSERT (never INSERT OR IGNORE), so a second run fails there ("UNIQUE constraint failed: kr_schema_migration.id"):
--   INSERT INTO kr_schema_migration (id, file_name, applied_at, recorded_at, applied_by, summary) VALUES
--     ('GPT004', 'Migration_GPT004_<MM>_<DD>_<topic>.sql', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), 'wrangler d1 execute --file (the requester)', 'One line.');
-- D1 runs an uploaded file inside one implicit transaction, so the row stays only when every statement after it
-- succeeds too.
--
-- It records the two migrations applied before the log. Checked read-only by Claude on Dec 1, 2026 against the live
-- database: gpt_model_connection.kr_gpt_connection_id exists (GPT001), and gpt_usage.latency_ms and
-- gpt_usage.request_metadata exist (GPT002). Their applied_at is unknown (NULL); recorded_at says when the log learned
-- of them.
--
-- Expected starting schema: Schema GPT Usage 1.1 plus GPT001 and GPT002. One new table, no foreign keys, nothing
-- existing changes, no rows of other tables touched.
--
-- Check first (read-only): must list nothing.
--   pnpm.cmd exec wrangler d1 execute krhomebase_gpt_usage_dev --remote --config workers/gpt-workers/gpt-models-worker.jsonc --command "SELECT name FROM sqlite_master WHERE name = 'kr_schema_migration';"
--
-- Apply (the requester; from the repository root):
--   $Repo = "D:\Repos\krhomebase"
--   Set-Location $Repo
--   pnpm.cmd exec wrangler d1 execute krhomebase_gpt_usage_dev --remote --config workers/gpt-workers/gpt-models-worker.jsonc --file docs/Schema_GPT_Usage_1.1/migrations/Migration_GPT003_12_01_migration_log.sql
--
-- Verify afterwards (read-only): three rows, GPT001 to GPT003.
--   pnpm.cmd exec wrangler d1 execute krhomebase_gpt_usage_dev --remote --config workers/gpt-workers/gpt-models-worker.jsonc --command "SELECT id, file_name, applied_at, recorded_at FROM kr_schema_migration ORDER BY id;"

-- One row per migration applied to this database. Fails if the log exists already (a second run).
CREATE TABLE kr_schema_migration (
  -- The migration number: 'GPT' and three digits ('GPT003'), the start of the file name after 'Migration_'.
  id TEXT PRIMARY KEY CHECK (id GLOB 'GPT[0-9][0-9][0-9]'),
  -- The file in docs/Schema_GPT_Usage_1.1/migrations/.
  file_name TEXT NOT NULL CHECK (file_name GLOB 'Migration_GPT[0-9][0-9][0-9]_*.sql'),
  -- When the file ran, as written by its own first statement (ISO time, UTC); NULL for migrations applied before this log.
  applied_at TEXT,
  -- When this row was written (ISO time, UTC).
  recorded_at TEXT NOT NULL,
  -- How it was applied, for example 'wrangler d1 execute --file (the requester)'.
  applied_by TEXT NOT NULL,
  -- One line on what the migration did.
  summary TEXT NOT NULL
);

-- This migration's own row (a plain INSERT: a second run would fail here too).
INSERT INTO kr_schema_migration (id, file_name, applied_at, recorded_at, applied_by, summary) VALUES
  ('GPT003', 'Migration_GPT003_12_01_migration_log.sql', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), 'wrangler d1 execute --file (the requester)', 'The migration log of the GPT usage database, kr_schema_migration.');

-- The migrations applied before this log existed (checked read-only, see above).
INSERT INTO kr_schema_migration (id, file_name, applied_at, recorded_at, applied_by, summary) VALUES
  ('GPT001', 'Migration_GPT001_09_04_kr_gpt_connection_id.sql', NULL, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), 'before the log (recorded by migration GPT003)', 'kr_gpt_connection_id on gpt_model_connection and gpt_usage, and the connection config columns.'),
  ('GPT002', 'Migration_GPT002_12_01_usage_metadata.sql', NULL, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), 'before the log (recorded by migration GPT003)', 'gpt_usage.latency_ms and gpt_usage.request_metadata.');
