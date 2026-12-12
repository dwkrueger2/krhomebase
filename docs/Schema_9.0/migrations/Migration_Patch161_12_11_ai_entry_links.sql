-- file: docs/Schema_9.0/migrations/Migration_Patch161_12_11_ai_entry_links.sql
--
-- Migration 161 (repository patch 161, Dec 11, 2026): the links an AI saves with a WorkStream entry (plan
-- docs/25_AI_Entry_Chips_And_Links_Plan.md; the requester, Dec 11, 2026: "Let's just allow URLs to be linked to there,
-- but let's just do a little bit of a soft secure check").
--
-- What changes:
--   ai_connector_entry.links_json   New column, NULL on every existing row. A JSON array of the links the AI sent with
--                                   the entry, each already checked by the API: {kind, address, host, label}, at most
--                                   5. NULL: none. The API checks each address again as it reads them.
--
-- Expected starting state. Check first (read-only, from apps\api):
--   pnpm.cmd exec wrangler d1 execute $Db --remote --config kr-api-wrangler.jsonc --command "SELECT id FROM kr_schema_migration WHERE id IN ('159', '161') ORDER BY id; SELECT COUNT(*) AS link_columns FROM pragma_table_info('ai_connector_entry') WHERE name = 'links_json';"
--     must list 159 only, and link_columns = 0.
--
-- Rows preserved: every row keeps its values; nothing is dropped, rebuilt or changed. Foreign keys: not touched.
-- Outside tools: no tool route reads this table (pnpm deploy:check-tools).
--
-- Deploy order: this migration first, then the API of patch 137 (and `pnpm dev`, which uses the same database): every
-- WorkStream read of that API names links_json, so it cannot read the WorkStream before this migration. The API live
-- before it does not name the column and is not affected.
--
-- Apply (the requester; PowerShell):
--   $SetLocation = "D:\Repos\krhomebase"
--   $Api  = Join-Path $SetLocation "apps\api"
--   $Db   = "krhomebase"
--   $File = Join-Path $SetLocation "docs\Schema_9.0\migrations\Migration_Patch161_12_11_ai_entry_links.sql"
--   Set-Location $Api
--   pnpm.cmd exec wrangler d1 execute $Db --remote --config kr-api-wrangler.jsonc --file $File
--
-- Verify afterwards (read-only):
--   pnpm.cmd exec wrangler d1 execute $Db --remote --config kr-api-wrangler.jsonc --command "SELECT id, applied_at FROM kr_schema_migration WHERE id = '161'; SELECT name, type FROM pragma_table_info('ai_connector_entry'); PRAGMA foreign_key_check(ai_connector_entry);"
--     must list 161; the five columns, links_json TEXT last; and no foreign-key problems.
--
-- Afterwards, regenerate the Schema 9.0 pages (docs/Schema_9.0/README.md, "Regenerating").

-- First statement: this migration's own row. A second run stops here (AGENTS_06, "The migration log").
INSERT INTO kr_schema_migration (id, file_name, applied_at, recorded_at, applied_by, summary) VALUES
  ('161', 'Migration_Patch161_12_11_ai_entry_links.sql', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), 'wrangler d1 execute --file (the requester)', 'ai_connector_entry.links_json: the links an AI saves with a WorkStream entry.');

-- The links sent with the entry, checked by the API: a JSON array of {kind, address, host, label}, or NULL.
ALTER TABLE ai_connector_entry ADD COLUMN links_json TEXT CHECK (links_json IS NULL OR json_valid(links_json));
