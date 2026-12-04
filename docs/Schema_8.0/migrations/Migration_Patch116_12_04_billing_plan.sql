-- file: docs/Schema_8.0/migrations/Migration_Patch116_12_04_billing_plan.sql
--
-- Migration 116 (repository patch 116, Dec 4, 2026): billing plans, progress billing of flat fees (the requester's
-- plan, approved Dec 4, 2026). A plan on a matter lists flat-fee time entries; invoices then bill part of each entry
-- (a deposit first, the rest as the work is done). The entries themselves stay whole.
--   billing_plan        one row per plan: the client, the matter, a title and notes.
--   billing_plan_line   one row per flat-fee time entry on a plan, with its label ("Phase I - Exhibit A") and order.
--                       A time entry is on one plan at most (UNIQUE time_entry_id).
-- What each invoice billed of a line is NOT stored here: it is the invoice's own line item for that time entry
-- (invoice_line_item.time_entry_id and total_amount, visible, on an invoice that is not void). So the ledger, the
-- statement and the invoice keep one source of truth, and voiding an invoice gives its part back by itself.
-- The discount stays on the invoice (invoice.discount_amount, the Write Off), not on the plan (the requester, Dec 4, 2026).
--
-- Foreign-key order: client, matter, time_entry and user exist in Schema 8.0; billing_plan is created before
-- billing_plan_line, which points at it (ON DELETE CASCADE: a plan removed while nothing is billed takes its lines).
-- time_entry has no cascade: KR Homebase refuses to delete an entry while it is on a plan.
--
-- Expected starting schema: Schema 8.0 plus migration 044 (kr_schema_migration) and 115. Check first (read-only, from
-- apps\api):
--   pnpm.cmd exec wrangler d1 execute $Db --remote --config kr-api-wrangler.jsonc --command "SELECT id FROM kr_schema_migration WHERE id IN ('115', '116') ORDER BY id; SELECT COUNT(*) AS already FROM sqlite_schema WHERE name IN ('billing_plan', 'billing_plan_line');"
--     must list 115, not 116, and already = 0.
--
-- Rows preserved: every row; two new empty tables, nothing else changes. Apply it BEFORE deploying API patch 101,
-- which reads both tables on every Billing record (without them Billing would not open).
--
-- Apply (the requester; PowerShell):
--   $Repo = "D:\Repos\krhomebase"
--   $Api  = Join-Path $Repo "apps\api"
--   $Db   = "krhomebase"
--   $File = Join-Path $Repo "docs\Schema_8.0\migrations\Migration_Patch116_12_04_billing_plan.sql"
--   Set-Location $Api
--   pnpm.cmd exec wrangler d1 execute $Db --remote --config kr-api-wrangler.jsonc --file $File
--
-- Verify afterwards (read-only):
--   pnpm.cmd exec wrangler d1 execute $Db --remote --config kr-api-wrangler.jsonc --command "SELECT id, applied_at FROM kr_schema_migration WHERE id = '116'; SELECT COUNT(*) AS plan_columns FROM pragma_table_info('billing_plan'); SELECT COUNT(*) AS line_columns FROM pragma_table_info('billing_plan_line');"
--     must list 116, then plan_columns = 9 and line_columns = 7.

-- First statement: this migration's own row. A second run stops here (AGENTS_06, "The migration log").
INSERT INTO kr_schema_migration (id, file_name, applied_at, recorded_at, applied_by, summary) VALUES
  ('116', 'Migration_Patch116_12_04_billing_plan.sql', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), 'wrangler d1 execute --file (the requester)', 'Tables billing_plan and billing_plan_line: progress billing of flat-fee time entries (a deposit, then the rest as the work is done).');

CREATE TABLE billing_plan (
  -- bpl_<uuid>.
  id TEXT PRIMARY KEY,
  -- The client account the plan bills.
  client_id TEXT NOT NULL,
  -- The matter: every entry on the plan and every invoice that bills it belong to this matter.
  matter_id TEXT NOT NULL,
  -- What the plan is called on the screens and the invoice ("Estate plan and LLC work").
  title TEXT NOT NULL,
  -- Free notes for staff (the engagement terms, the agreed deposit). Never printed.
  notes TEXT,
  created_by_user_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  -- Who last changed it.
  updated_by_user_id TEXT NOT NULL,
  FOREIGN KEY (client_id) REFERENCES client(id),
  FOREIGN KEY (matter_id) REFERENCES matter(id),
  FOREIGN KEY (created_by_user_id) REFERENCES user(id),
  FOREIGN KEY (updated_by_user_id) REFERENCES user(id)
);
CREATE INDEX idx_billing_plan_client ON billing_plan(client_id, created_at);

CREATE TABLE billing_plan_line (
  -- bpln_<uuid>.
  id TEXT PRIMARY KEY,
  billing_plan_id TEXT NOT NULL,
  -- The flat-fee time entry this line bills. One plan at most.
  time_entry_id TEXT NOT NULL UNIQUE,
  -- The label shown on the screens and the invoice ("Phase I - Exhibit A").
  label TEXT NOT NULL,
  -- Order on the plan, from 0. A deposit fills the lines in this order.
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (billing_plan_id) REFERENCES billing_plan(id) ON DELETE CASCADE,
  FOREIGN KEY (time_entry_id) REFERENCES time_entry(id)
);
CREATE INDEX idx_billing_plan_line_plan ON billing_plan_line(billing_plan_id, sort_order);
