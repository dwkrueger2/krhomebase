-- file: docs/Schema_9.0/migrations/Migration_Patch170_12_21_flat_fee_work_view.sql
--
-- Migration 170 (repository patch 170, Dec 21, 2026): what the client sees of Flat Fee Work, stage A2 of
-- docs/26_Flat_Fee_Work_Plan.md (the requester, Dec 21, 2026: "let's move to the next stage of this project"; decisions
-- D3 and D4 of its section 7).
--
-- What changes:
--   matter    New column included_work_view (TEXT, nullable): what the matter's invoices print of the work included
--             in a flat fee: 'hidden', 'total' (the hours under the fee) or 'detail' (each piece of work). NULL reads
--             as 'hidden', so every matter keeps printing what it prints today (decision D4).
--   invoice   New column included_work_view (TEXT, nullable): one invoice's own choice. NULL follows its matter.
--   Both columns have a CHECK rule allowing only the three words or NULL.
--
-- Expected starting state. Check first (read-only, from apps\api):
--   pnpm.cmd exec wrangler d1 execute $Db --remote --config kr-api-wrangler.jsonc --command "SELECT id FROM kr_schema_migration WHERE id IN ('169', '170') ORDER BY id; SELECT COUNT(*) AS matter_has FROM pragma_table_info('matter') WHERE name = 'included_work_view'; SELECT COUNT(*) AS invoice_has FROM pragma_table_info('invoice') WHERE name = 'included_work_view';"
--     must list 169 only (apply migration 169 first), matter_has = 0 and invoice_has = 0.
--
-- Rows preserved: no row is changed or removed; ADD COLUMN keeps every row with NULL. Nothing is dropped or renamed.
-- Foreign-key order: no foreign key is added.
-- Outside tools: the matter calls (matters:read, matters:write) and the billing reads (billing:read) gain an optional
-- field; no tool call stops (pnpm deploy:check-tools).
--
-- Deploy order: this migration first, then the API of patch 142 (it reads and writes both columns). Before it, the API
-- of patch 142 would fail every matter and billing read: apply the migration first.
--
-- Apply (the requester; PowerShell):
--   $SetLocation = "D:\Repos\krhomebase"
--   $Api  = Join-Path $SetLocation "apps\api"
--   $Db   = "krhomebase"
--   $File = Join-Path $SetLocation "docs\Schema_9.0\migrations\Migration_Patch170_12_21_flat_fee_work_view.sql"
--   Set-Location $Api
--   pnpm.cmd exec wrangler d1 execute $Db --remote --config kr-api-wrangler.jsonc --file $File
--
-- Verify afterwards (read-only):
--   pnpm.cmd exec wrangler d1 execute $Db --remote --config kr-api-wrangler.jsonc --command "SELECT id, applied_at FROM kr_schema_migration WHERE id = '170'; SELECT 'matter' AS t, name, type FROM pragma_table_info('matter') WHERE name = 'included_work_view' UNION ALL SELECT 'invoice', name, type FROM pragma_table_info('invoice') WHERE name = 'included_work_view';"
--     must list 170 and both columns (TEXT).
--
-- Afterwards, regenerate the Schema 9.0 pages (docs/Schema_9.0/README.md, "Regenerating").
INSERT INTO kr_schema_migration (id, file_name, applied_at, recorded_at, applied_by, summary) VALUES
  ('170', 'Migration_Patch170_12_21_flat_fee_work_view.sql', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), 'wrangler d1 execute --file (the requester)', 'matter.included_work_view and invoice.included_work_view (what a client sees of Flat Fee Work).');

ALTER TABLE matter ADD COLUMN included_work_view TEXT CHECK (included_work_view IN ('hidden', 'total', 'detail'));

ALTER TABLE invoice ADD COLUMN included_work_view TEXT CHECK (included_work_view IN ('hidden', 'total', 'detail'));
