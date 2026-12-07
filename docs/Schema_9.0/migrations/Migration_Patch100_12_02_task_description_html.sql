-- file: docs/Schema_9.0/migrations/Migration_Patch100_12_02_task_description_html.sql
--
-- Migration 100 (repository patch 100, Dec 2, 2026): a task's description may hold bold words, links and tags (the
-- requester: the task description behaves as the WorkStream composer does).
--   task.description_html   the description as cleaned HTML, or NULL when it is plain words only. task.description keeps
--                           the same words as plain text and stays the one searched, listed and sent to older readers.
--
-- Expected starting schema: Schema 8.0 plus migration 044 (kr_schema_migration). Check first (read-only, from apps\api):
--   pnpm.cmd exec wrangler d1 execute $Db --remote --config kr-api-wrangler.jsonc --command "SELECT id FROM kr_schema_migration WHERE id IN ('044', '100') ORDER BY id; SELECT COUNT(*) AS already FROM pragma_table_info('task') WHERE name = 'description_html';"
--     must list 044, not 100, and already = 0.
--
-- Rows preserved: every row; none is changed. ADD COLUMN rebuilds nothing. No foreign key is added.
-- Apply this file BEFORE running or deploying API patch 89, which reads the new column (pnpm dev uses this database too).
-- The API that is live now ignores it.
--
-- Apply (the requester; PowerShell):
--   $Repo = "D:\Repos\krhomebase"
--   $Api  = Join-Path $Repo "apps\api"
--   $Db   = "krhomebase"
--   $File = Join-Path $Repo "docs\Schema_9.0\migrations\Migration_Patch100_12_02_task_description_html.sql"
--   Set-Location $Api
--   pnpm.cmd exec wrangler d1 execute $Db --remote --config kr-api-wrangler.jsonc --file $File
--
-- Verify afterwards (read-only):
--   pnpm.cmd exec wrangler d1 execute $Db --remote --config kr-api-wrangler.jsonc --command "SELECT id, applied_at FROM kr_schema_migration WHERE id = '100'; SELECT name FROM pragma_table_info('task') WHERE name = 'description_html';"
--     must list 100 and description_html.

-- First statement: this migration's own row. A second run stops here (AGENTS_06, "The migration log").
INSERT INTO kr_schema_migration (id, file_name, applied_at, recorded_at, applied_by, summary) VALUES
  ('100', 'Migration_Patch100_12_02_task_description_html.sql', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), 'wrangler d1 execute --file (the requester)', 'task.description_html (a task description with bold words, links and tags; NULL for plain words).');

ALTER TABLE task ADD COLUMN description_html TEXT;
