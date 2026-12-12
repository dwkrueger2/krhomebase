-- file: docs/Schema_9.0/migrations/Migration_Patch162_12_12_ai_key_skill_use.sql
--
-- Migration 162 (repository patch 162, Dec 12, 2026): which skill and which app use an AI key, and which key replaced
-- which (plans docs/24_AI_Connector_Plan.md section 4.8 and docs/25_AI_Entry_Chips_And_Links_Plan.md section 9; the
-- requester, Dec 12, 2026: "go ahead and build the Update skill button and Skill column").
--
-- What changes: four new columns on ai_connector_key, NULL on every existing row.
--   skill_downloaded     The version of the Claude skill downloaded with this key ("1.1.1"), or NULL.
--   last_app             What last used the key: 'skill' (the downloaded Claude skill), 'mcp' (Claude Code) or
--                        'actions' (ChatGPT). NULL: not used since this migration.
--   last_skill_version   The version the downloaded skill reported on its last call, or NULL.
--   replaced_by_key_id   The newer key made to replace this one (Update skill), or NULL. This key is revoked when the
--                        newer one is first used. Its reason is then 'owner': the CHECK on revoked_reason is not changed,
--                        because that would rebuild a table whose entries are deleted with it (ON DELETE CASCADE).
--
-- Expected starting state. Check first (read-only, from apps\api):
--   pnpm.cmd exec wrangler d1 execute $Db --remote --config kr-api-wrangler.jsonc --command "SELECT id FROM kr_schema_migration WHERE id IN ('159', '161', '162') ORDER BY id; SELECT COUNT(*) AS new_columns FROM pragma_table_info('ai_connector_key') WHERE name IN ('skill_downloaded', 'last_app', 'last_skill_version', 'replaced_by_key_id');"
--     must list 159 and 161 only, and new_columns = 0.
--
-- Rows preserved: every row keeps its values; nothing is dropped, rebuilt or changed. Foreign keys: replaced_by_key_id
-- points at the same table, which exists; a new column that REFERENCES a table must start as NULL, and it does.
-- Outside tools: no tool route reads this table (pnpm deploy:check-tools).
--
-- Deploy order: this migration first, then the API of patch 138 (and `pnpm dev`, which uses the same database): the AI
-- keys screen and the AI connector's calls of that API name these columns and answer 503 without them. Nothing else
-- reads them. The API live before it does not name them and is not affected.
--
-- Apply (the requester; PowerShell):
--   $SetLocation = "D:\Repos\krhomebase"
--   $Api  = Join-Path $SetLocation "apps\api"
--   $Db   = "krhomebase"
--   $File = Join-Path $SetLocation "docs\Schema_9.0\migrations\Migration_Patch162_12_12_ai_key_skill_use.sql"
--   Set-Location $Api
--   pnpm.cmd exec wrangler d1 execute $Db --remote --config kr-api-wrangler.jsonc --file $File
--
-- Verify afterwards (read-only):
--   pnpm.cmd exec wrangler d1 execute $Db --remote --config kr-api-wrangler.jsonc --command "SELECT id, applied_at FROM kr_schema_migration WHERE id = '162'; SELECT name, type FROM pragma_table_info('ai_connector_key'); PRAGMA foreign_key_check(ai_connector_key);"
--     must list 162; the four new columns last; and no foreign-key problems.
--
-- Afterwards, regenerate the Schema 9.0 pages (docs/Schema_9.0/README.md, "Regenerating").

-- First statement: this migration's own row. A second run stops here (AGENTS_06, "The migration log").
INSERT INTO kr_schema_migration (id, file_name, applied_at, recorded_at, applied_by, summary) VALUES
  ('162', 'Migration_Patch162_12_12_ai_key_skill_use.sql', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), 'wrangler d1 execute --file (the requester)', 'ai_connector_key: the skill downloaded, the app and skill version last used, and the key that replaces it.');

-- The version of the Claude skill downloaded with this key.
ALTER TABLE ai_connector_key ADD COLUMN skill_downloaded TEXT;
-- What last used the key, as the connector Worker says.
ALTER TABLE ai_connector_key ADD COLUMN last_app TEXT CHECK (last_app IS NULL OR last_app IN ('skill', 'mcp', 'actions'));
-- The version the downloaded skill reported on its last call.
ALTER TABLE ai_connector_key ADD COLUMN last_skill_version TEXT;
-- The newer key made to replace this one (Update skill).
ALTER TABLE ai_connector_key ADD COLUMN replaced_by_key_id TEXT REFERENCES ai_connector_key(id) ON DELETE SET NULL;

-- Finds the keys a newer one replaces, read on every call of a key.
CREATE INDEX idx_ai_connector_key_replaced_by ON ai_connector_key (replaced_by_key_id) WHERE replaced_by_key_id IS NOT NULL;
