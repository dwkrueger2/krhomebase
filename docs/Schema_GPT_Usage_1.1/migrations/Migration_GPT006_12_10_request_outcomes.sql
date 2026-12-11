-- file: docs/Schema_GPT_Usage_1.1/migrations/Migration_GPT006_12_10_request_outcomes.sql
-- Migration GPT006 (Dec 10, 2026; repository patch 158; plan docs/23_GPT_Failure_Tracking_Plan.md, stage G1).
-- Database: krhomebase_gpt_usage_dev (the GPT models Worker's GPT_USAGE_DB). Not the firm database krhomebase.
--
-- Why (the requester, Dec 10, 2026): "The AI model did not answer in the expected form" was not tracked. The usage row
-- said 'success' for every reply the model sent, readable or not, and a provider refusal left no row at all. The GPT
-- Worker now records how each GENERATE request ended, checks the reply against the schema the feature expects, and
-- keeps a failed reply (with what was sent) for 7 days so a super admin can see why it failed.
--
--   gpt_usage.response_status   unchanged column; it now holds the outcome: success, cut_off, empty, not_json,
--                               schema_mismatch, refused, provider_error or timeout (no CHECK, as before).
--   gpt_usage.outcome_detail    new: JSON facts about the reply's shape, never its text: each attempt's outcome,
--                               finish reason, tokens used against the output limit, characters, whether structured
--                               output was used, and the fields that did not match the schema.
--   gpt_failed_reply            new: one row per failed request, kept 7 days (expires_at) and at most 500 rows; the
--                               Worker deletes older rows each time it writes one. It holds client words (the reply
--                               and the messages sent), so it is read only through the super admin's report.
--
-- Fails if applied twice: its first statement is its own kr_schema_migration row (AGENTS_06, "The migration log").
-- Expected starting schema: GPT001 to GPT005 (check: SELECT id FROM kr_schema_migration ORDER BY id; lists GPT001 to
-- GPT005, not GPT006). Rows preserved: every row; one column and one table added, no data changed.
-- No foreign keys. Apply it before the GPT Worker of repository patch 158 is deployed (the Worker writes a row without
-- the new column, and keeps no failed reply, until it is applied, so the order is not dangerous, only incomplete).
--
-- Apply (the requester; from the repository root):
--   $Repo = "D:\Repos\krhomebase"
--   Set-Location $Repo
--   pnpm.cmd exec wrangler d1 execute krhomebase_gpt_usage_dev --remote --config workers/gpt-workers/gpt-models-worker.jsonc --file docs/Schema_GPT_Usage_1.1/migrations/Migration_GPT006_12_10_request_outcomes.sql
--
-- Verify afterwards (read-only):
--   pnpm.cmd exec wrangler d1 execute krhomebase_gpt_usage_dev --remote --config workers/gpt-workers/gpt-models-worker.jsonc --command "SELECT name FROM pragma_table_info('gpt_usage') WHERE name = 'outcome_detail'; SELECT COUNT(*) AS kept FROM gpt_failed_reply; SELECT id FROM kr_schema_migration ORDER BY id;"

-- This migration's own row first: a second run stops here (UNIQUE constraint failed: kr_schema_migration.id).
INSERT INTO kr_schema_migration (id, file_name, applied_at, recorded_at, applied_by, summary) VALUES
  ('GPT006', 'Migration_GPT006_12_10_request_outcomes.sql', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), 'wrangler d1 execute --file (the requester)', 'gpt_usage.outcome_detail and gpt_failed_reply: how each request ended, and failed replies kept 7 days.');

ALTER TABLE gpt_usage ADD COLUMN outcome_detail TEXT CHECK (outcome_detail IS NULL OR json_valid(outcome_detail));

-- The report reads the last 7 days by outcome.
CREATE INDEX IF NOT EXISTS idx_gpt_usage_status_requested ON gpt_usage(response_status, requested_at);

CREATE TABLE gpt_failed_reply (
  -- The request's id, the same as gpt_usage.request_id (no foreign key: the usage row may be written a moment later).
  request_id TEXT PRIMARY KEY,
  application_id TEXT NOT NULL DEFAULT 'krhomebase',
  -- The purpose (gpt_usage.request_kind), for example 'workstream-note-cleanup'.
  purpose TEXT NOT NULL,
  model_name TEXT NOT NULL,
  kr_gpt_connection_id TEXT,
  -- The outcome, as in gpt_usage.response_status.
  outcome TEXT NOT NULL,
  -- The model's reply exactly as written (at most 20,000 characters kept).
  reply_text TEXT NOT NULL DEFAULT '',
  -- The messages sent, as JSON [{ role, content }] (at most 60,000 characters of content kept).
  sent_json TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(sent_json)),
  -- The schema the reply was checked against ({ name, schema }), or NULL when none was given.
  schema_json TEXT CHECK (schema_json IS NULL OR json_valid(schema_json)),
  -- What did not match: [{ path, problem, expected, found, fatal }].
  mismatches_json TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(mismatches_json)),
  -- The API's own refusal, when it refused a reply the Worker could read ({ code, reason }).
  refusal_json TEXT CHECK (refusal_json IS NULL OR json_valid(refusal_json)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  -- created_at plus 7 days; the Worker deletes the row after it.
  expires_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_gpt_failed_reply_expires ON gpt_failed_reply(expires_at);
CREATE INDEX IF NOT EXISTS idx_gpt_failed_reply_created ON gpt_failed_reply(created_at DESC);
