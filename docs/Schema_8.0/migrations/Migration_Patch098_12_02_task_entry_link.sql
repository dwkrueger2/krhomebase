-- file: docs/Schema_8.0/migrations/Migration_Patch098_12_02_task_entry_link.sql
--
-- Migration 098 (repository patch 98, Dec 2, 2026): joins tasks and WorkStream entries (the requester, Tasks revamp
-- stage 3). Replaces decision D21 (Nov 13, 2026: text references only, no column) in one respect: the entry a task belongs
-- to is now a real link. Text references (`Task #ABC1234`, `WS #XYZ7890`) keep working.
--   task.workstream_activity_id          the entry this task belongs to, or NULL (a firm task, or the entry was deleted).
--                                        One entry may have several tasks. ON DELETE SET NULL: deleting an entry never
--                                        deletes or blocks on its tasks.
--   workstream_activity_comment.task_id  the task a comment was written on, or NULL (written on the entry itself). Read and
--                                        written from stage 3 step 4 on. ON DELETE SET NULL: the comment stays.
-- The old column task.workstream_activity_wsid stays unused (its foreign key would block deleting an entry). The column
-- workstream_activity.task_id stays and holds the entry's first task, so the API that is live now keeps working.
--
-- Expected starting schema: Schema 8.0 plus migrations 044 (kr_schema_migration), 002 and 003 (Nov 18, 2026). Check first
-- (read-only, from apps\api):
--   pnpm.cmd exec wrangler d1 execute $Db --remote --config kr-api-wrangler.jsonc --command "SELECT id FROM kr_schema_migration WHERE id IN ('002', '003', '044', '098') ORDER BY id; SELECT (SELECT COUNT(*) FROM pragma_table_info('task') WHERE name = 'workstream_activity_id') + (SELECT COUNT(*) FROM pragma_table_info('workstream_activity_comment') WHERE name = 'task_id') AS already;"
--     must list 002, 003 and 044, not 098, and already = 0.
--
-- Rows preserved: every row. ADD COLUMN rebuilds nothing. One UPDATE sets the link of the tasks whose entry already names
-- them (workstream_activity.task_id; 6 of 7 tasks on Dec 2, 2026); where two entries named one task, the older entry is
-- taken. task_note rows are not moved: the conversation of step 4 reads them in place.
-- Foreign keys: both referenced tables exist. Not a cycle: task -> workstream_activity, comment -> task;
-- workstream_activity.task_id has no foreign key. No table is rebuilt, so no delete order is needed.
-- Apply this file BEFORE deploying API patch 82, which reads the new columns. The API that is live now ignores them.
--
-- Apply (the requester; PowerShell):
--   $Repo = "D:\Repos\krhomebase"
--   $Api  = Join-Path $Repo "apps\api"
--   $Db   = "krhomebase"
--   $File = Join-Path $Repo "docs\Schema_8.0\migrations\Migration_Patch098_12_02_task_entry_link.sql"
--   Set-Location $Api
--   pnpm.cmd exec wrangler d1 execute $Db --remote --config kr-api-wrangler.jsonc --file $File
--
-- Verify afterwards (read-only):
--   pnpm.cmd exec wrangler d1 execute $Db --remote --config kr-api-wrangler.jsonc --command "SELECT id, applied_at FROM kr_schema_migration WHERE id = '098'; SELECT (SELECT COUNT(*) FROM task WHERE workstream_activity_id IS NOT NULL) AS linked, (SELECT COUNT(DISTINCT task_id) FROM workstream_activity WHERE task_id IN (SELECT id FROM task)) AS expected; PRAGMA foreign_key_check(task); PRAGMA foreign_key_check(workstream_activity_comment);"
--     must list 098, linked = expected, and no foreign key rows.

-- First statement: this migration's own row. A second run stops here (AGENTS_06, "The migration log").
INSERT INTO kr_schema_migration (id, file_name, applied_at, recorded_at, applied_by, summary) VALUES
  ('098', 'Migration_Patch098_12_02_task_entry_link.sql', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), 'wrangler d1 execute --file (the requester)', 'task.workstream_activity_id (the entry a task belongs to; several tasks per entry) and workstream_activity_comment.task_id (the task a comment was written on).');

ALTER TABLE task ADD COLUMN workstream_activity_id TEXT REFERENCES workstream_activity(id) ON DELETE SET NULL;

ALTER TABLE workstream_activity_comment ADD COLUMN task_id TEXT REFERENCES task(id) ON DELETE SET NULL;

CREATE INDEX idx_task_workstream_activity_id ON task(workstream_activity_id, created_at);

CREATE INDEX idx_workstream_activity_comment_task ON workstream_activity_comment(task_id);

UPDATE task SET workstream_activity_id = (
    SELECT w.id FROM workstream_activity w WHERE w.task_id = task.id ORDER BY w.created_at, w.id LIMIT 1
  )
 WHERE EXISTS (SELECT 1 FROM workstream_activity w WHERE w.task_id = task.id);
