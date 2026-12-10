-- file: docs/Schema_9.0/migrations/Migration_Patch154_12_09_time_entry_workstream_link.sql
--
-- Migration 154 (repository patch 154, Dec 9, 2026): a time entry remembers the WorkStream entry it was made from
-- (docs/21_WorkStream_WIP_Plan.md, stage B; bug entries B002 and B003; the requester, Dec 9, 2026: "when a WSID does
-- have a billing note that was made from the entry then lets find a way to put a Small WIP button probably next to the
-- WSID").
--
-- What changes:
--   time_entry   New column workstream_activity_id (TEXT, nullable): the WorkStream entry (workstream_activity.id)
--                the time entry was made from. ON DELETE SET NULL, so deleting the entry keeps the time entry and
--                only drops the link. Existing rows get NULL (no link): nothing is guessed for old entries
--                (the requester's answer 6: old entries are left alone).
--                New index idx_time_entry_workstream on it, for an entry's time entries and the WIP view.
--
-- Expected starting state. Check first (read-only, from apps\api):
--   pnpm.cmd exec wrangler d1 execute $Db --remote --config kr-api-wrangler.jsonc --command "SELECT id FROM kr_schema_migration WHERE id IN ('150', '154') ORDER BY id; SELECT COUNT(*) AS has_column FROM pragma_table_info('time_entry') WHERE name = 'workstream_activity_id';"
--     must list 150 only, and has_column = 0.
--
-- Rows preserved: no row is changed or removed; ADD COLUMN keeps every row. Nothing is dropped or renamed.
-- Foreign-key order: workstream_activity exists; the new column refers to it with a NULL default, which SQLite allows
-- for ADD COLUMN. Outside tools: the time entry calls (billing:write, call 1) read time_entry; the new column is
-- optional and nullable, so no tool call changes (pnpm deploy:check-tools).
--
-- Deploy order: this migration first, then the API of patch 131 (it reads and writes the column). Before it, the API
-- of patch 131 would fail every billing read: apply the migration first.
--
-- Apply (the requester; PowerShell):
--   $SetLocation = "D:\Repos\krhomebase"
--   $Api  = Join-Path $SetLocation "apps\api"
--   $Db   = "krhomebase"
--   $File = Join-Path $SetLocation "docs\Schema_9.0\migrations\Migration_Patch154_12_09_time_entry_workstream_link.sql"
--   Set-Location $Api
--   pnpm.cmd exec wrangler d1 execute $Db --remote --config kr-api-wrangler.jsonc --file $File
--
-- Verify afterwards (read-only):
--   pnpm.cmd exec wrangler d1 execute $Db --remote --config kr-api-wrangler.jsonc --command "SELECT id, applied_at FROM kr_schema_migration WHERE id = '154'; SELECT name, type FROM pragma_table_info('time_entry') WHERE name = 'workstream_activity_id'; SELECT name FROM sqlite_schema WHERE name = 'idx_time_entry_workstream'; PRAGMA foreign_key_check(time_entry);"
--     must list 154; the column (TEXT); the index; and no foreign-key problems.
--
-- Afterwards, regenerate the Schema 9.0 pages (docs/Schema_9.0/README.md, "Regenerating").
INSERT INTO kr_schema_migration (id, file_name, applied_at, recorded_at, applied_by, summary) VALUES
  ('154', 'Migration_Patch154_12_09_time_entry_workstream_link.sql', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), 'wrangler d1 execute --file (the requester)', 'time_entry.workstream_activity_id (the WorkStream entry a time entry was made from) and its index.');

ALTER TABLE time_entry ADD COLUMN workstream_activity_id TEXT REFERENCES workstream_activity(id) ON DELETE SET NULL;

CREATE INDEX idx_time_entry_workstream ON time_entry(workstream_activity_id);
