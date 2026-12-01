-- file: docs/Schema_GPT_Usage_1.1/migrations/Migration_GPT004_12_01_connection_code_default.sql
-- Migration GPT004 (Dec 1, 2026; repository patch 86): each model connection gets a seven-character code, and the
-- firm's default model is marked on its connection.
-- Database: krhomebase_gpt_usage_dev (the GPT models Worker's GPT_USAGE_DB). Not the firm database krhomebase.
--
-- The requester (Dec 1, 2026): "I prefer to use the 7 digit id's like the wsid's" and "a default for the Firm Default",
-- shown with a shield in the Models in use list and set with "Set as default" in the editor.
--   gpt_code    seven capital letters and digits, unique within the application (the WSID form). New connections get
--               one from the GPT Worker (a letter and a digit at least, as generatePublicCode makes them); the rows
--               here get seven characters drawn from the same alphabet.
--   is_default  1 on the firm's default connection, 0 on every other. At most one default per application (the partial
--               unique index). After this migration no connection is the default until one is set on the page.
-- The long kr_gpt_connection_id stays: usage rows and the settings refer to it.
--
-- Fails if applied twice: its first statement is its own kr_schema_migration row (AGENTS_06, "The migration log").
-- Expected starting schema: GPT001 to GPT003 (check: SELECT id FROM kr_schema_migration ORDER BY id; lists GPT001 to
-- GPT003, not GPT004). Rows preserved: every row; two columns added. No foreign keys.
-- Apply BEFORE deploying the GPT Worker of repository patch 86, which reads the two columns.
--
-- Apply (the requester; from the repository root):
--   $Repo = "D:\Repos\krhomebase"
--   Set-Location $Repo
--   pnpm.cmd exec wrangler d1 execute krhomebase_gpt_usage_dev --remote --config workers/gpt-workers/gpt-models-worker.jsonc --file docs/Schema_GPT_Usage_1.1/migrations/Migration_GPT004_12_01_connection_code_default.sql
--
-- Verify afterwards (read-only): every connection has a code; none is the default yet; GPT004 is logged.
--   pnpm.cmd exec wrangler d1 execute krhomebase_gpt_usage_dev --remote --config workers/gpt-workers/gpt-models-worker.jsonc --command "SELECT gpt_code, is_default, llm_model FROM gpt_model_connection ORDER BY llm_model; SELECT id FROM kr_schema_migration ORDER BY id;"

-- This migration's own row first: a second run stops here (UNIQUE constraint failed: kr_schema_migration.id).
INSERT INTO kr_schema_migration (id, file_name, applied_at, recorded_at, applied_by, summary) VALUES
  ('GPT004', 'Migration_GPT004_12_01_connection_code_default.sql', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), 'wrangler d1 execute --file (the requester)', 'gpt_model_connection.gpt_code (seven characters) and is_default (the firm default model).');

ALTER TABLE gpt_model_connection ADD COLUMN gpt_code TEXT CHECK (gpt_code IS NULL OR (length(gpt_code) = 7 AND gpt_code NOT GLOB '*[^A-Z0-9]*'));
ALTER TABLE gpt_model_connection ADD COLUMN is_default INTEGER NOT NULL DEFAULT 0 CHECK (is_default IN (0, 1));

-- A code for every existing connection: seven characters of A-Z and 0-9 (random() is drawn again for each character; masked to 0-1023, never abs(), which overflows on the lowest value)
-- of each row).
UPDATE gpt_model_connection
SET gpt_code =
  substr('ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789', 1 + ((random() & 1023) % 36), 1) ||
  substr('ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789', 1 + ((random() & 1023) % 36), 1) ||
  substr('ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789', 1 + ((random() & 1023) % 36), 1) ||
  substr('ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789', 1 + ((random() & 1023) % 36), 1) ||
  substr('ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789', 1 + ((random() & 1023) % 36), 1) ||
  substr('ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789', 1 + ((random() & 1023) % 36), 1) ||
  substr('ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789', 1 + ((random() & 1023) % 36), 1)
WHERE gpt_code IS NULL;

-- One code per connection within an application, and one default per application.
CREATE UNIQUE INDEX ux_gpt_model_connection_code ON gpt_model_connection(application_id, gpt_code);
CREATE UNIQUE INDEX ux_gpt_model_connection_default ON gpt_model_connection(application_id) WHERE is_default = 1;
