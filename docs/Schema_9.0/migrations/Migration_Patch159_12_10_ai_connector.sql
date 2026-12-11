-- file: docs/Schema_9.0/migrations/Migration_Patch159_12_10_ai_connector.sql
--
-- Migration 159 (repository patch 159, Dec 10, 2026): AI connector keys, so a person's Claude or ChatGPT can add
-- WorkStream entries for them (plan docs/24_AI_Connector_Plan.md; the requester, Dec 10, 2026: "I would probably want
-- to provide it on a per user basis. And then maybe have some sort of tracking. So if the GPT goes wild and starts
-- entering in a bunch of entries, that we can wipe them out carte blanche, or give a report").
--
-- What changes:
--   ai_connector_key     New table. One key of one person: its label (shown on every entry it makes), the SHA-256 of
--                        the key (the key itself is shown once and never stored), its last four characters, when it
--                        ends, when it was revoked and why, when it was last used, and its refused calls in the
--                        current hour (30 stop the key: revoked, reason runaway).
--   ai_connector_entry   New table. One row per WorkStream entry a key made: the entry, the key, and the AI's own
--                        request key, unique per key, so a retry never saves an entry twice. The row goes with its
--                        entry (ON DELETE CASCADE). It is how the entries of a key are listed, labeled and wiped.
--
-- Expected starting state. Check first (read-only, from apps\api):
--   pnpm.cmd exec wrangler d1 execute $Db --remote --config kr-api-wrangler.jsonc --command "SELECT id FROM kr_schema_migration WHERE id IN ('155', '159') ORDER BY id; SELECT COUNT(*) AS ai_tables FROM sqlite_schema WHERE name IN ('ai_connector_key', 'ai_connector_entry');"
--     must list 155 only, and ai_tables = 0.
--
-- Rows preserved: no existing table is changed or read. Nothing is dropped. Foreign-key order: "user" and
-- workstream_activity exist; ai_connector_key refers to "user" (ON DELETE CASCADE: a removed user's keys go with
-- them); ai_connector_entry refers to ai_connector_key and workstream_activity (both ON DELETE CASCADE). Outside tools:
-- no tool route reads these tables (pnpm deploy:check-tools).
--
-- Deploy order: this migration first, then the API of patch 135: every WorkStream read names ai_connector_entry (the
-- AI badge), so the WorkStream cannot be read by that API before this migration.
--
-- Apply (the requester; PowerShell):
--   $SetLocation = "D:\Repos\krhomebase"
--   $Api  = Join-Path $SetLocation "apps\api"
--   $Db   = "krhomebase"
--   $File = Join-Path $SetLocation "docs\Schema_9.0\migrations\Migration_Patch159_12_10_ai_connector.sql"
--   Set-Location $Api
--   pnpm.cmd exec wrangler d1 execute $Db --remote --config kr-api-wrangler.jsonc --file $File
--
-- Verify afterwards (read-only):
--   pnpm.cmd exec wrangler d1 execute $Db --remote --config kr-api-wrangler.jsonc --command "SELECT id, applied_at FROM kr_schema_migration WHERE id = '159'; SELECT name FROM sqlite_schema WHERE tbl_name IN ('ai_connector_key', 'ai_connector_entry') ORDER BY name; PRAGMA foreign_key_check(ai_connector_key); PRAGMA foreign_key_check(ai_connector_entry);"
--     must list 159; the two tables with their indexes; and no foreign-key problems.
--
-- Afterwards, regenerate the Schema 9.0 pages (docs/Schema_9.0/README.md, "Regenerating").

-- First statement: this migration's own row. A second run stops here (AGENTS_06, "The migration log").
INSERT INTO kr_schema_migration (id, file_name, applied_at, recorded_at, applied_by, summary) VALUES
  ('159', 'Migration_Patch159_12_10_ai_connector.sql', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), 'wrangler d1 execute --file (the requester)', 'ai_connector_key and ai_connector_entry: personal keys for Claude and ChatGPT to add WorkStream entries.');

-- One AI connector key of one person.
CREATE TABLE ai_connector_key (
  -- aik_<uuid>
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  -- Shown on every entry the key makes ("Dan's GPT"); 2 to 24 characters.
  label TEXT NOT NULL CHECK (length(label) BETWEEN 2 AND 24),
  -- SHA-256 of the key, as 64 hex characters. The key itself is never stored.
  token_hash TEXT NOT NULL UNIQUE CHECK (length(token_hash) = 64),
  -- The key's last four characters, so the person can tell keys apart.
  token_hint TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  revoked_at TEXT,
  -- owner, super_admin, runaway (stopped for too many refused calls)
  revoked_reason TEXT CHECK (revoked_reason IS NULL OR revoked_reason IN ('owner', 'super_admin', 'runaway')),
  last_used_at TEXT,
  -- Refused calls in the current hour (the runaway stop): when that hour began, and how many so far.
  refusals_since TEXT,
  refusal_count INTEGER NOT NULL DEFAULT 0 CHECK (refusal_count >= 0),
  FOREIGN KEY (user_id) REFERENCES user(id) ON DELETE CASCADE
);

CREATE INDEX idx_ai_connector_key_user ON ai_connector_key (user_id, created_at);

-- One WorkStream entry an AI connector key made.
CREATE TABLE ai_connector_entry (
  -- The entry (workstream_activity.id).
  activity_id TEXT PRIMARY KEY,
  key_id TEXT NOT NULL,
  -- The AI's own key for this request (letters, digits, - and _), unique per key.
  request_key TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (activity_id) REFERENCES workstream_activity(id) ON DELETE CASCADE,
  FOREIGN KEY (key_id) REFERENCES ai_connector_key(id) ON DELETE CASCADE,
  UNIQUE (key_id, request_key)
);

CREATE INDEX idx_ai_connector_entry_key ON ai_connector_entry (key_id, created_at);
