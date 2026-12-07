-- file: docs/Schema_9.0/migrations/Migration_Patch096_12_02_bill_to.sql
--
-- Migration 096 (repository patch 96, Dec 2, 2026): Bill to, a bill titled to someone other than the client (the requester).
-- A person who is not a client can be named as the one who pays. The client, the matter, the time and the account stay
-- as they are; only the bill, its pay link and its receipt name the payer.
--   matter.bill_to_json        the matter's usual payer: a new invoice on the matter starts with it. NULL = the client.
--   invoice.bill_to_json       the payer on this one bill, as it was when the bill was saved. NULL = the client. Changing
--                              the matter later does not change a bill already made.
--   payment.payer_name         who paid, when that is not the client (printed on the receipt as "Received from").
--   payment_request.link_scope 'account' = the pay link shows every open invoice of the client (as until now).
--                              'invoice' = it shows and pays only its own invoice (a bill titled to someone else).
--   Both bill_to_json columns hold one JSON object or NULL:
--     { "name": text, "addressLines": [text], "email": text or null,
--       "contactKind": "individual" or "entity" or null, "contactId": text or null }
--   The name, address and email are a copy, as a printed bill is; contactId only says which contact they came from.
-- The one-open-email-link rule is split in two: one account link for each client (as now), one link for each bill titled
-- to someone else. So a new bill to the client does not close the payer's link, and the payer's bill does not close the
-- client's.
--
-- Expected starting schema: Schema 8.0 plus migrations 044 (kr_schema_migration) and the pay links migration
-- (payment_request, index ux_payment_request_open_email). Check first (read-only, from apps\api):
--   pnpm.cmd exec wrangler d1 execute $Db --remote --config kr-api-wrangler.jsonc --command "SELECT id FROM kr_schema_migration WHERE id IN ('044', '080', '096') ORDER BY id;"
--     must list 044 and 080, and not 096.
--   pnpm.cmd exec wrangler d1 execute $Db --remote --config kr-api-wrangler.jsonc --command "SELECT (SELECT COUNT(*) FROM pragma_table_info('matter') WHERE name = 'bill_to_json') + (SELECT COUNT(*) FROM pragma_table_info('invoice') WHERE name = 'bill_to_json') + (SELECT COUNT(*) FROM pragma_table_info('payment') WHERE name = 'payer_name') + (SELECT COUNT(*) FROM pragma_table_info('payment_request') WHERE name = 'link_scope') AS already_there;"
--     must return 0.
--
-- Rows preserved: every row; ADD COLUMN changes no data and rebuilds nothing. Every existing matter and invoice reads as
-- "billed to the client", and every existing pay link as 'account'. The two indexes hold no data of their own.
-- Foreign keys: none added. contactId inside the JSON is deliberately not a foreign key: it can name an individual or an
-- entity, and a bill keeps its wording when a contact is later removed. No table is rebuilt, so no delete order is needed.
-- No circular references.
-- Responsibilities kept apart: the API decides what a bill, a link and a receipt say (features/billing, pay-links and
-- billing-documents); kr-pay-worker-live only reads these columns; the CHECK rules here only keep the values well formed.
-- Apply this file BEFORE deploying API patch 81 and kr-pay-worker-live: both read the new columns. The API and pay worker
-- that are live now keep working after it, because the new columns have defaults.
--
-- Apply (the requester; PowerShell):
--   $Repo = "D:\Repos\krhomebase"
--   $Api  = Join-Path $Repo "apps\api"
--   $Db   = "krhomebase"
--   $File = Join-Path $Repo "docs\Schema_9.0\migrations\Migration_Patch096_12_02_bill_to.sql"
--   Set-Location $Api
--   pnpm.cmd exec wrangler d1 execute $Db --remote --config kr-api-wrangler.jsonc --file $File
--
-- Verify afterwards (read-only):
--   pnpm.cmd exec wrangler d1 execute $Db --remote --config kr-api-wrangler.jsonc --command "SELECT id, applied_at FROM kr_schema_migration WHERE id = '096';"
--   pnpm.cmd exec wrangler d1 execute $Db --remote --config kr-api-wrangler.jsonc --command "SELECT name, sql FROM sqlite_master WHERE type = 'index' AND name LIKE 'ux_payment_request_open_email%' ORDER BY name;"
--     must list two indexes.

-- First statement: this migration's own row. A second run stops here (AGENTS_06, "The migration log").
INSERT INTO kr_schema_migration (id, file_name, applied_at, recorded_at, applied_by, summary) VALUES
  ('096', 'Migration_Patch096_12_02_bill_to.sql', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), 'wrangler d1 execute --file (the requester)', 'Bill to: matter.bill_to_json, invoice.bill_to_json, payment.payer_name, payment_request.link_scope; one open email link per account and per bill titled to someone else.');

ALTER TABLE matter ADD COLUMN bill_to_json TEXT CHECK (bill_to_json IS NULL OR json_valid(bill_to_json));

ALTER TABLE invoice ADD COLUMN bill_to_json TEXT CHECK (bill_to_json IS NULL OR json_valid(bill_to_json));

ALTER TABLE payment ADD COLUMN payer_name TEXT;

ALTER TABLE payment_request ADD COLUMN link_scope TEXT NOT NULL DEFAULT 'account' CHECK (link_scope IN ('account', 'invoice'));

DROP INDEX ux_payment_request_open_email;

CREATE UNIQUE INDEX ux_payment_request_open_email ON payment_request(client_id) WHERE status = 'open' AND link_source = 'email' AND link_scope = 'account';

CREATE UNIQUE INDEX ux_payment_request_open_email_invoice ON payment_request(invoice_id) WHERE status = 'open' AND link_source = 'email' AND link_scope = 'invoice';
