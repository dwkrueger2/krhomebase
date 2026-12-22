-- file: docs/Schema_9.0/migrations/Migration_Patch171_12_22_expense_recovery.sql
--
-- Migration 171 (repository patch 171, Dec 22, 2026): Expense Recovery, a third kind of billing entry (the requester,
-- Dec 22, 2026: "let's go ahead and work in one more entry type, and let's call it expense recovery"; plan approved,
-- docs/26_Flat_Fee_Work_Plan.md section 2.3a).
--
-- What changes:
--   time_entry   New column entry_kind (TEXT NOT NULL DEFAULT 'service'): 'service' for time and flat fees (every row
--                today), 'expense_recovery' for a cost the client repays (filing fees, postage, printing, travel).
--                An expense keeps its quantity in hours and its unit cost in rate (amount = quantity x unit cost), so
--                invoices, the register and payments treat it as any charge; its invoice line is 'expense_recovery'
--                (already allowed by invoice_line_item's CHECK).
--
-- Expected starting state. Check first (read-only, from apps\api):
--   pnpm.cmd exec wrangler d1 execute $Db --remote --config kr-api-wrangler.jsonc --command "SELECT id FROM kr_schema_migration WHERE id IN ('170', '171') ORDER BY id; SELECT COUNT(*) AS has_column FROM pragma_table_info('time_entry') WHERE name = 'entry_kind';"
--     must list 170 only (apply migration 170 first) and has_column = 0.
--
-- Rows preserved: no row is changed or removed; ADD COLUMN gives every row 'service'. Nothing is dropped or renamed.
-- Outside tools: no tool call changes; a tool cannot send Expense Recovery yet (docs/26 stage A6).
--
-- Deploy order: this migration first, then the API of patch 144 (it reads and writes the column).
--
-- Apply (the requester; PowerShell):
--   $SetLocation = "D:\Repos\krhomebase"
--   $Api  = Join-Path $SetLocation "apps\api"
--   $Db   = "krhomebase"
--   $File = Join-Path $SetLocation "docs\Schema_9.0\migrations\Migration_Patch171_12_22_expense_recovery.sql"
--   Set-Location $Api
--   pnpm.cmd exec wrangler d1 execute $Db --remote --config kr-api-wrangler.jsonc --file $File
--
-- Verify afterwards (read-only):
--   pnpm.cmd exec wrangler d1 execute $Db --remote --config kr-api-wrangler.jsonc --command "SELECT id, applied_at FROM kr_schema_migration WHERE id = '171'; SELECT name, type, dflt_value FROM pragma_table_info('time_entry') WHERE name = 'entry_kind'; SELECT entry_kind, COUNT(*) AS n FROM time_entry GROUP BY entry_kind;"
--     must list 171; the column (TEXT, 'service'); and every row 'service'.
--
-- Afterwards, regenerate the Schema 9.0 pages (docs/Schema_9.0/README.md, "Regenerating").
INSERT INTO kr_schema_migration (id, file_name, applied_at, recorded_at, applied_by, summary) VALUES
  ('171', 'Migration_Patch171_12_22_expense_recovery.sql', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), 'wrangler d1 execute --file (the requester)', 'time_entry.entry_kind (service or expense_recovery).');

ALTER TABLE time_entry ADD COLUMN entry_kind TEXT NOT NULL DEFAULT 'service' CHECK (entry_kind IN ('service', 'expense_recovery'));
