-- file: docs/Schema_9.0/migrations/Migration_Patch149_12_09_user_timer.sql
--
-- Migration 149 (repository patch 149, Dec 9, 2026): the top bar's timers, saved for each person with their notes
-- (plan docs/22_Top_Bar_Timer_Plan.md; the requester, Dec 9, 2026: "make a way to hold timer draft notes and it should
-- be stored for the user ... I don't want it discarded when the user logs out or if there's a server update. So that
-- might need a migration for that." and "Save the timers on the server with their notes: Yes").
--
-- What changes:
--   user_timer   New table. One row per open timer of one person: its client and matter (ids, no foreign key: the
--                timer is the person's own scratch work and must not stop a client or matter from being removed), how
--                it runs, the time it holds, when its current run started, the note (cleaned HTML), why KR Homebase
--                paused it by itself, and the WorkStream entry or time entry it was last turned into. A discarded or
--                finished timer is deleted with its note. Times are milliseconds since 1970 (the browser's clock, as
--                the timers always used); created_at and updated_at are the server's ISO times.
--
-- Expected starting state. Check first (read-only, from apps\api):
--   pnpm.cmd exec wrangler d1 execute $Db --remote --config kr-api-wrangler.jsonc --command "SELECT id FROM kr_schema_migration WHERE id IN ('138', '149') ORDER BY id; SELECT COUNT(*) AS user_timer FROM sqlite_schema WHERE name = 'user_timer';"
--     must list 138 only, and user_timer = 0.
--
-- Rows preserved: no existing table is changed or read. Nothing is dropped. Foreign-key order: "user" exists;
-- user_timer refers to it, and ON DELETE CASCADE removes a person's timers with their user row. Nothing refers to
-- user_timer. Outside tools: no tool route reads this table (pnpm deploy:check-tools).
--
-- Deploy order: this migration first, then the API of patch 126 (it reads and writes user_timer). Before it, the
-- timer routes answer 503 TIMERS_UNAVAILABLE and the web app keeps the timers in the browser, as before.
--
-- Apply (the requester; PowerShell):
--   $SetLocation = "D:\Repos\krhomebase"
--   $Api  = Join-Path $SetLocation "apps\api"
--   $Db   = "krhomebase"
--   $File = Join-Path $SetLocation "docs\Schema_9.0\migrations\Migration_Patch149_12_09_user_timer.sql"
--   Set-Location $Api
--   pnpm.cmd exec wrangler d1 execute $Db --remote --config kr-api-wrangler.jsonc --file $File
--
-- Verify afterwards (read-only):
--   pnpm.cmd exec wrangler d1 execute $Db --remote --config kr-api-wrangler.jsonc --command "SELECT id, applied_at FROM kr_schema_migration WHERE id = '149'; SELECT sql FROM sqlite_schema WHERE name = 'user_timer'; SELECT name FROM sqlite_schema WHERE tbl_name = 'user_timer' AND type = 'index' ORDER BY name; PRAGMA foreign_key_check(user_timer);"
--     must list 149; the CREATE TABLE below; the index idx_user_timer_user (with the primary key's own); and no
--     foreign-key problems.
--
-- Afterwards, regenerate the Schema 9.0 pages (docs/Schema_9.0/README.md, "Regenerating").

-- First statement: this migration's own row. A second run stops here (AGENTS_06, "The migration log").
INSERT INTO kr_schema_migration (id, file_name, applied_at, recorded_at, applied_by, summary) VALUES
  ('149', 'Migration_Patch149_12_09_user_timer.sql', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), 'wrangler d1 execute --file (the requester)', 'user_timer: the top bar timers with their notes, saved for each person.');

-- One open timer of one person, with its note.
CREATE TABLE user_timer (
  -- Made by the browser (a UUID), so a timer started before its first save keeps its id.
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  -- The client and matter the time is for (ids only; no foreign key, see above). NULL until chosen.
  client_id TEXT,
  matter_id TEXT,
  -- The matter number (107.1), so the top bar can name it without a read.
  matter_number TEXT,
  -- stop-others: running this timer pauses the person's others; together: it runs beside them.
  run_mode TEXT NOT NULL DEFAULT 'stop-others' CHECK (run_mode IN ('stop-others', 'together')),
  -- Time counted before the current run, in milliseconds.
  saved_ms INTEGER NOT NULL DEFAULT 0 CHECK (saved_ms >= 0),
  -- When the current run began (milliseconds since 1970), or NULL while paused.
  started_at_ms INTEGER,
  -- When it last started or paused, for the order of the list.
  touched_at_ms INTEGER NOT NULL DEFAULT 0,
  -- What the person jotted down while working: HTML cleaned by the API (cleanNoteHtml). Never logged or audited.
  note_html TEXT NOT NULL DEFAULT '',
  -- Why KR Homebase paused it by itself, and when; NULL once the person runs it again.
  auto_paused_reason TEXT CHECK (auto_paused_reason IN ('hours', 'clock', 'sign-out')),
  auto_paused_at_ms INTEGER,
  -- The WorkStream entry (WSID) and the time entry this timer was last turned into, or NULL.
  workstream_wsid TEXT,
  time_entry_id TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES "user"(id) ON DELETE CASCADE
);

CREATE INDEX idx_user_timer_user ON user_timer (user_id, touched_at_ms);
