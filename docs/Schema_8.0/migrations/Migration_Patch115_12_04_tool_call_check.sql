-- file: docs/Schema_8.0/migrations/Migration_Patch115_12_04_tool_call_check.sql
--
-- Migration 115 (repository patch 115, Dec 4, 2026): checking outside tools, stage 6 of docs/05_Outside_Tools.md, section
-- 4a (the requester, Dec 4, 2026). KR Homebase reads a tool's list of calls when a person opens it and when its server
-- gets a token, judges every call by that list, and shuts the tool down when the calls it uses changed.
--   workspace_tool_open_list   one row per tool and opener: the list read when that person opened the tool ('server' for
--                              the tool's server, read when it got a token).
--   workspace_tool.stopped_at, workspace_tool.stopped_because
--                              when KR Homebase shut the tool down, and why (JSON). Cleared when a super admin turns it
--                              back on.
-- The switch itself (Watch only or Stop plugins) is the lookup settings row lk_kr_tool_call_check, written on its first
-- save; no row means Watch only.
--
-- Expected starting schema: Schema 8.0 plus migrations 016 (workspace_tool), 044 (kr_schema_migration) and 114. Check
-- first (read-only, from apps\api):
--   pnpm.cmd exec wrangler d1 execute $Db --remote --config kr-api-wrangler.jsonc --command "SELECT id FROM kr_schema_migration WHERE id IN ('114', '115') ORDER BY id; SELECT COUNT(*) AS already FROM pragma_table_info('workspace_tool') WHERE name IN ('stopped_at', 'stopped_because');"
--     must list 114, not 115, and already = 0.
--
-- Rows preserved: every row; nothing else changes. Either order with the deploy is safe: API patch 100 reads the new
-- columns as empty and writes the new table only after they exist, and the API that is live now ignores them.
--
-- Apply (the requester; PowerShell):
--   $Repo = "D:\Repos\krhomebase"
--   $Api  = Join-Path $Repo "apps\api"
--   $Db   = "krhomebase"
--   $File = Join-Path $Repo "docs\Schema_8.0\migrations\Migration_Patch115_12_04_tool_call_check.sql"
--   Set-Location $Api
--   pnpm.cmd exec wrangler d1 execute $Db --remote --config kr-api-wrangler.jsonc --file $File
--
-- Verify afterwards (read-only):
--   pnpm.cmd exec wrangler d1 execute $Db --remote --config kr-api-wrangler.jsonc --command "SELECT id, applied_at FROM kr_schema_migration WHERE id = '115'; SELECT COUNT(*) AS columns FROM pragma_table_info('workspace_tool_open_list'); SELECT COUNT(*) AS added FROM pragma_table_info('workspace_tool') WHERE name IN ('stopped_at', 'stopped_because');"
--     must list 115, then columns = 6 and added = 2.

-- First statement: this migration's own row. A second run stops here (AGENTS_06, "The migration log").
INSERT INTO kr_schema_migration (id, file_name, applied_at, recorded_at, applied_by, summary) VALUES
  ('115', 'Migration_Patch115_12_04_tool_call_check.sql', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), 'wrangler d1 execute --file (the requester)', 'Table workspace_tool_open_list (the list of calls read when a tool was opened) and workspace_tool.stopped_at and stopped_because (a tool KR Homebase shut down).');

CREATE TABLE workspace_tool_open_list (
  -- The tool. Its rows go when its registration is removed.
  tool_id TEXT NOT NULL REFERENCES workspace_tool(id) ON DELETE CASCADE,
  -- Who opened it: the person's user id, or 'server' for the tool's server (read when it got a token).
  opened_by TEXT NOT NULL,
  -- Where the list was read. A list read at another address than the tool's address now is not used.
  origin TEXT NOT NULL,
  -- The tool kit version on the list.
  kit TEXT NOT NULL,
  -- The calls and their numbers: a JSON object, for example {"GET /v1/contacts/{contactId}":1}.
  calls_json TEXT NOT NULL CHECK (json_valid(calls_json)),
  -- When it was read (ISO time, UTC).
  read_at TEXT NOT NULL,
  PRIMARY KEY (tool_id, opened_by)
);

-- When KR Homebase shut the tool down (ISO time, UTC), or NULL. status is set to 'disabled' at the same time.
ALTER TABLE workspace_tool ADD COLUMN stopped_at TEXT;
-- Why: a JSON list of the problems found (packages/contracts/src/tools.ts, ToolCallProblem), or NULL.
ALTER TABLE workspace_tool ADD COLUMN stopped_because TEXT;
