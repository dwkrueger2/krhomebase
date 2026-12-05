-- file: docs/Schema_8.0/migrations/Migration_Patch118_12_04_plan_invoices_office.sql
--
-- Migration 118 (repository patch 118, Dec 4, 2026): billing plan invoices and the office (state) of clients and
-- invoices (the requester, Dec 4, 2026: "Build both as planned").
--   billing_plan.allotment          How Bill from plan divides an amount: 'whole' (the invoice bills the plan as a
--                                   whole, toward no one phase; the requester's preferred method and the default for
--                                   new plans), 'in_order' (each phase in order, what plans did until now) or
--                                   'proportional' (spread over the phases by what each has left). Existing plans
--                                   become 'in_order', because their invoices already billed by phase.
--   invoice_line_item.billing_plan_id
--                                   Set on a line that bills a plan as a whole: no time entry, the amount billed toward
--                                   the plan. What a plan has billed is then its lines' parts plus these lines, on
--                                   invoices that are not void, visible. Null on every other line.
--   client.office_location_id       The firm office (a location id of the firm profile, lookup row
--                                   lk_kr_firm_locations_profile) the client's documents carry. Null: the office in the
--                                   client's address state, else the primary office.
--   invoice.office_location_id      The office one invoice carries ("Preferred Invoice State"). Null: the client's.
-- The office ids live in a settings row (JSON), not a table, so the two office columns have no foreign key.
--
-- Expected starting schema: Schema 8.0 plus migrations 044 (kr_schema_migration) and 116. Check first (read-only, from
-- apps\api):
--   pnpm.cmd exec wrangler d1 execute $Db --remote --config kr-api-wrangler.jsonc --command "SELECT id FROM kr_schema_migration WHERE id IN ('116', '118') ORDER BY id; SELECT COUNT(*) AS already FROM (SELECT name FROM pragma_table_info('billing_plan') WHERE name = 'allotment' UNION ALL SELECT name FROM pragma_table_info('invoice_line_item') WHERE name = 'billing_plan_id' UNION ALL SELECT name FROM pragma_table_info('client') WHERE name = 'office_location_id' UNION ALL SELECT name FROM pragma_table_info('invoice') WHERE name = 'office_location_id');"
--     must list 116, not 118, and already = 0.
--
-- Rows preserved: every row. ADD COLUMN rebuilds nothing; every existing plan reads 'in_order', every other new value
-- is null. The foreign key on invoice_line_item.billing_plan_id has a null default, as ADD COLUMN requires.
-- Apply this file BEFORE deploying API patch 103, which reads all four columns on every Billing record (pnpm dev uses
-- this database too). The API that is live now ignores them.
--
-- Apply (the requester; PowerShell):
--   $Repo = "D:\Repos\krhomebase"
--   $Api  = Join-Path $Repo "apps\api"
--   $Db   = "krhomebase"
--   $File = Join-Path $Repo "docs\Schema_8.0\migrations\Migration_Patch118_12_04_plan_invoices_office.sql"
--   Set-Location $Api
--   pnpm.cmd exec wrangler d1 execute $Db --remote --config kr-api-wrangler.jsonc --file $File
--
-- Verify afterwards (read-only):
--   pnpm.cmd exec wrangler d1 execute $Db --remote --config kr-api-wrangler.jsonc --command "SELECT id, applied_at FROM kr_schema_migration WHERE id = '118'; SELECT allotment, COUNT(*) AS plans FROM billing_plan GROUP BY allotment; SELECT COUNT(*) AS new_columns FROM (SELECT name FROM pragma_table_info('billing_plan') WHERE name = 'allotment' UNION ALL SELECT name FROM pragma_table_info('invoice_line_item') WHERE name = 'billing_plan_id' UNION ALL SELECT name FROM pragma_table_info('client') WHERE name = 'office_location_id' UNION ALL SELECT name FROM pragma_table_info('invoice') WHERE name = 'office_location_id');"
--     must list 118, every plan as in_order (or no rows when there are no plans), and new_columns = 4.

-- First statement: this migration's own row. A second run stops here (AGENTS_06, "The migration log").
INSERT INTO kr_schema_migration (id, file_name, applied_at, recorded_at, applied_by, summary) VALUES
  ('118', 'Migration_Patch118_12_04_plan_invoices_office.sql', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), 'wrangler d1 execute --file (the requester)', 'billing_plan.allotment (whole, in_order, proportional), invoice_line_item.billing_plan_id (a plan billed as a whole), client.office_location_id and invoice.office_location_id (the office a document carries).');

ALTER TABLE billing_plan ADD COLUMN allotment TEXT NOT NULL DEFAULT 'in_order' CHECK (allotment IN ('whole', 'in_order', 'proportional'));

ALTER TABLE invoice_line_item ADD COLUMN billing_plan_id TEXT REFERENCES billing_plan(id);
CREATE INDEX idx_invoice_line_item_billing_plan ON invoice_line_item(billing_plan_id);

ALTER TABLE client ADD COLUMN office_location_id TEXT;

ALTER TABLE invoice ADD COLUMN office_location_id TEXT;
