-- file: docs/Schema_9.0/migrations/Migration_Patch105_12_03_tool_show_in_menu.sql
--
-- Migration 105 (repository patch 105, Dec 3, 2026): the Outside Tools checkbox "Show Tool" (the requester).
--   workspace_tool.show_in_menu   1 (the default): the tool may be in the left menu, as before. 0: it is in nobody's menu.
--                                 It is not an off switch: workspace_tool.status = 'disabled' is.
--
-- Expected starting schema: Schema 8.0 plus migrations 044 (kr_schema_migration) and 080 (sandbox_only). Check first
-- (read-only, from apps\api):
--   pnpm.cmd exec wrangler d1 execute $Db --remote --config kr-api-wrangler.jsonc --command "SELECT id FROM kr_schema_migration WHERE id IN ('044', '080', '105') ORDER BY id; SELECT COUNT(*) AS already FROM pragma_table_info('workspace_tool') WHERE name = 'show_in_menu';"
--     must list 044 and 080, not 105, and already = 0.
--
-- Rows preserved: every row; each tool starts as shown (1), as it is now. ADD COLUMN rebuilds nothing. No foreign key.
-- Apply this file BEFORE running or deploying API patch 93, which writes the new column when a tool is saved (pnpm dev
-- uses this database too). The API that is live now ignores it.
--
-- Apply (the requester; PowerShell):
--   $Repo = "D:\Repos\krhomebase"
--   $Api  = Join-Path $Repo "apps\api"
--   $Db   = "krhomebase"
--   $File = Join-Path $Repo "docs\Schema_9.0\migrations\Migration_Patch105_12_03_tool_show_in_menu.sql"
--   Set-Location $Api
--   pnpm.cmd exec wrangler d1 execute $Db --remote --config kr-api-wrangler.jsonc --file $File
--
-- Verify afterwards (read-only):
--   pnpm.cmd exec wrangler d1 execute $Db --remote --config kr-api-wrangler.jsonc --command "SELECT id, applied_at FROM kr_schema_migration WHERE id = '105'; SELECT label, show_in_menu FROM workspace_tool ORDER BY menu_order, label;"
--     must list 105, and every tool with show_in_menu = 1.

-- First statement: this migration's own row. A second run stops here (AGENTS_06, "The migration log").
INSERT INTO kr_schema_migration (id, file_name, applied_at, recorded_at, applied_by, summary) VALUES
  ('105', 'Migration_Patch105_12_03_tool_show_in_menu.sql', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), 'wrangler d1 execute --file (the requester)', 'workspace_tool.show_in_menu (the Show Tool checkbox; 1 shown, 0 in nobody''s menu).');

ALTER TABLE workspace_tool ADD COLUMN show_in_menu INTEGER NOT NULL DEFAULT 1 CHECK (show_in_menu IN (0, 1));
