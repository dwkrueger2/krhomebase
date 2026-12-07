-- file: docs/Schema_9.0/migrations/Migration_Patch114_12_03_tool_watch.sql
--
-- Migration 114 (repository patch 114, Dec 3, 2026): watching outside tools, stage 5 of docs/05_Outside_Tools.md, section
-- 4a (the requester). KR Homebase records which tools it would stop because of the calls they use. It stops none.
--   workspace_tool_watch      one row per tool, finding and call: when it was first and last seen.
--   workspace_tool_call_list  one row per tool: the last list of calls KR Homebase could read. Stage 6 uses it when the
--                             list cannot be read (the requester, Dec 3, 2026).
--
-- Expected starting schema: Schema 8.0 plus migrations 016 (workspace_tool) and 044 (kr_schema_migration). Check first
-- (read-only, from apps\api):
--   pnpm.cmd exec wrangler d1 execute $Db --remote --config kr-api-wrangler.jsonc --command "SELECT id FROM kr_schema_migration WHERE id IN ('044', '114') ORDER BY id; SELECT COUNT(*) AS already FROM sqlite_master WHERE name IN ('workspace_tool_watch', 'workspace_tool_call_list');"
--     must list 044, not 114, and already = 0.
--
-- Rows preserved: every row; nothing else changes. Either order with the deploy is safe: API patch 99 writes nothing here
-- until the tables exist, and the API that is live now ignores it.
--
-- Apply (the requester; PowerShell):
--   $Repo = "D:\Repos\krhomebase"
--   $Api  = Join-Path $Repo "apps\api"
--   $Db   = "krhomebase"
--   $File = Join-Path $Repo "docs\Schema_9.0\migrations\Migration_Patch114_12_03_tool_watch.sql"
--   Set-Location $Api
--   pnpm.cmd exec wrangler d1 execute $Db --remote --config kr-api-wrangler.jsonc --file $File
--
-- Verify afterwards (read-only):
--   pnpm.cmd exec wrangler d1 execute $Db --remote --config kr-api-wrangler.jsonc --command "SELECT id, applied_at FROM kr_schema_migration WHERE id = '114'; SELECT m.name, COUNT(*) AS columns FROM sqlite_master m JOIN pragma_table_info(m.name) WHERE m.name IN ('workspace_tool_watch', 'workspace_tool_call_list') GROUP BY m.name;"
--     must list 114, then workspace_tool_call_list with 5 columns and workspace_tool_watch with 7.

-- First statement: this migration's own row. A second run stops here (AGENTS_06, "The migration log").
INSERT INTO kr_schema_migration (id, file_name, applied_at, recorded_at, applied_by, summary) VALUES
  ('114', 'Migration_Patch114_12_03_tool_watch.sql', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), 'wrangler d1 execute --file (the requester)', 'Tables workspace_tool_watch (which outside tools KR Homebase would stop because of the calls they use; watching only) and workspace_tool_call_list (the last list of calls read from each tool).');

CREATE TABLE workspace_tool_watch (
  -- The tool. Its rows go when its registration is removed.
  tool_id TEXT NOT NULL REFERENCES workspace_tool(id) ON DELETE CASCADE,
  -- What was found: 'ok', or a kind named in packages/contracts/src/tools.ts (ToolCallProblemKinds). No CHECK on
  -- purpose: a new kind then needs no rebuild of the table.
  problem TEXT NOT NULL,
  -- The call, for example 'GET /v1/contacts/{contactId}'; '' when the finding is about the whole tool.
  call_name TEXT NOT NULL DEFAULT '',
  -- The number on the tool's list and the call's number then.
  listed_number INTEGER,
  current_number INTEGER,
  -- ISO times, UTC. The last time is written at most every ten minutes per API copy.
  first_seen_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL,
  PRIMARY KEY (tool_id, problem, call_name)
);

CREATE TABLE workspace_tool_call_list (
  -- The tool. Its row goes when its registration is removed.
  tool_id TEXT NOT NULL PRIMARY KEY REFERENCES workspace_tool(id) ON DELETE CASCADE,
  -- Where the list was read. A list read at another address than the tool's address now is not used.
  origin TEXT NOT NULL,
  -- The tool kit version on the list.
  kit TEXT NOT NULL,
  -- The calls and their numbers: a JSON object, for example {"GET /v1/contacts/{contactId}":1}.
  calls_json TEXT NOT NULL CHECK (json_valid(calls_json)),
  -- When this list was last read (ISO time, UTC).
  read_at TEXT NOT NULL
);
