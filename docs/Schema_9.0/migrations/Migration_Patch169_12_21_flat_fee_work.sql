-- file: docs/Schema_9.0/migrations/Migration_Patch169_12_21_flat_fee_work.sql
--
-- Migration 169 (repository patch 169, Dec 21, 2026): Flat Fee Work, stage A1 of docs/26_Flat_Fee_Work_Plan.md (the
-- requester, Dec 21, 2026: "I like the concept of marking time under work part of flat fee"; "go ahead and bring stage A
-- to go ahead and implement that").
--
-- What changes:
--   time_entry   New column included_in_entry_id (TEXT, nullable): the flat-fee entry (time_entry.id) that this
--                time entry's work is included in. Set only together with included_in_flat_fee = 1 and
--                billing_mode = 'no_charge' (both already allowed by the table's CHECK rules; the API keeps the three
--                in step). ON DELETE has no action: the API refuses to delete a fee with work under it
--                (VALIDATION_FEE_HAS_WORK). Existing rows get NULL: no entry is included in a fee today.
--                New index idx_time_entry_included_in on it, for a fee's included work.
--
-- Expected starting state. Check first (read-only, from apps\api):
--   pnpm.cmd exec wrangler d1 execute $Db --remote --config kr-api-wrangler.jsonc --command "SELECT id FROM kr_schema_migration WHERE id IN ('166', '169') ORDER BY id; SELECT COUNT(*) AS has_column FROM pragma_table_info('time_entry') WHERE name = 'included_in_entry_id'; SELECT COUNT(*) AS included FROM time_entry WHERE included_in_flat_fee = 1 OR billing_mode = 'no_charge';"
--     must list 166 only (apply migration 166 first), has_column = 0 and included = 0.
--
-- Rows preserved: no row is changed or removed; ADD COLUMN keeps every row. Nothing is dropped or renamed.
-- Foreign-key order: the new column refers to time_entry itself with a NULL default, which SQLite allows for ADD COLUMN.
-- Outside tools: the time entry calls (billing:write) read time_entry; the new column is optional and nullable, and a
-- tool may not send it yet (stage A4), so no tool call changes (pnpm deploy:check-tools).
--
-- Deploy order: this migration first, then the API of patch 141 (it reads and writes the column). Before it, the API
-- of patch 141 would fail every billing read: apply the migration first.
--
-- Apply (the requester; PowerShell):
--   $SetLocation = "D:\Repos\krhomebase"
--   $Api  = Join-Path $SetLocation "apps\api"
--   $Db   = "krhomebase"
--   $File = Join-Path $SetLocation "docs\Schema_9.0\migrations\Migration_Patch169_12_21_flat_fee_work.sql"
--   Set-Location $Api
--   pnpm.cmd exec wrangler d1 execute $Db --remote --config kr-api-wrangler.jsonc --file $File
--
-- Verify afterwards (read-only):
--   pnpm.cmd exec wrangler d1 execute $Db --remote --config kr-api-wrangler.jsonc --command "SELECT id, applied_at FROM kr_schema_migration WHERE id = '169'; SELECT name, type FROM pragma_table_info('time_entry') WHERE name = 'included_in_entry_id'; SELECT name FROM sqlite_schema WHERE name = 'idx_time_entry_included_in'; PRAGMA foreign_key_check(time_entry);"
--     must list 169; the column (TEXT); the index; and no foreign-key problems.
--
-- Afterwards, regenerate the Schema 9.0 pages (docs/Schema_9.0/README.md, "Regenerating").
INSERT INTO kr_schema_migration (id, file_name, applied_at, recorded_at, applied_by, summary) VALUES
  ('169', 'Migration_Patch169_12_21_flat_fee_work.sql', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), 'wrangler d1 execute --file (the requester)', 'time_entry.included_in_entry_id (the flat fee a Flat Fee Work entry is included in) and its index.');

ALTER TABLE time_entry ADD COLUMN included_in_entry_id TEXT REFERENCES time_entry(id);

CREATE INDEX idx_time_entry_included_in ON time_entry(included_in_entry_id);
