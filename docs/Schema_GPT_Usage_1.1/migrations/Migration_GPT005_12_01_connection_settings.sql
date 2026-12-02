-- file: docs/Schema_GPT_Usage_1.1/migrations/Migration_GPT005_12_01_connection_settings.sql
-- Migration GPT005 (Dec 1, 2026; repository patch 87): each model connection keeps its own approved settings.
-- Database: krhomebase_gpt_usage_dev (the GPT models Worker's GPT_USAGE_DB). Not the firm database krhomebase.
--
-- Why: the approved settings (temperature, system instruction, token rates) were one row per application
-- (gpt_approved_application). With a second model, saving one model's settings replaced the other's, and a request on
-- the other model used the defaults (rates 0, so its cost read $0). The requester approved keeping them per model
-- (Dec 1, 2026, the billing note plan).
--   settings_json   the settings saved for this connection, the same JSON the application row holds
--                   ({ model, settings, credentialMetadata }); NULL until Save Settings is pressed for it.
-- The application row stays (the settings saved last). The GPT Worker of repository patch 87 writes both and reads the
-- connection's own first; before this migration it reads and writes the application row only.
--
-- Fails if applied twice: its first statement is its own kr_schema_migration row (AGENTS_06, "The migration log").
-- Expected starting schema: GPT001 to GPT004 (check: SELECT id FROM kr_schema_migration ORDER BY id; lists GPT001 to
-- GPT004, not GPT005). Rows preserved: every row; one column added and filled for the model the settings were saved for.
-- No foreign keys. May be applied before or after the GPT Worker of repository patch 87.
--
-- Apply (the requester; from the repository root):
--   $Repo = "D:\Repos\krhomebase"
--   Set-Location $Repo
--   pnpm.cmd exec wrangler d1 execute krhomebase_gpt_usage_dev --remote --config workers/gpt-workers/gpt-models-worker.jsonc --file docs/Schema_GPT_Usage_1.1/migrations/Migration_GPT005_12_01_connection_settings.sql
--
-- Verify afterwards (read-only): the connection the settings were saved for has them; GPT005 is logged.
--   pnpm.cmd exec wrangler d1 execute krhomebase_gpt_usage_dev --remote --config workers/gpt-workers/gpt-models-worker.jsonc --command "SELECT gpt_code, llm_model, settings_json IS NOT NULL AS has_settings FROM gpt_model_connection ORDER BY llm_model; SELECT id FROM kr_schema_migration ORDER BY id;"

-- This migration's own row first: a second run stops here (UNIQUE constraint failed: kr_schema_migration.id).
INSERT INTO kr_schema_migration (id, file_name, applied_at, recorded_at, applied_by, summary) VALUES
  ('GPT005', 'Migration_GPT005_12_01_connection_settings.sql', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), 'wrangler d1 execute --file (the requester)', 'gpt_model_connection.settings_json: each model connection keeps its own approved settings.');

ALTER TABLE gpt_model_connection ADD COLUMN settings_json TEXT CHECK (settings_json IS NULL OR json_valid(settings_json));

-- The settings saved last belong to one model: copy them onto that model's connection (matched by the connection id
-- saved with them, else by connection type and model id).
UPDATE gpt_model_connection
SET settings_json = (
  SELECT a.settings_json
  FROM gpt_approved_application a
  WHERE a.application_id = gpt_model_connection.application_id
    AND json_valid(a.settings_json)
    AND (
      json_extract(a.settings_json, '$.model.krGptConnectionId') = gpt_model_connection.kr_gpt_connection_id
      OR (
        json_extract(a.settings_json, '$.model.krGptConnectionId') IS NULL
        AND json_extract(a.settings_json, '$.model.provider') = gpt_model_connection.connection_type
        AND json_extract(a.settings_json, '$.model.model') = gpt_model_connection.llm_model
      )
    )
)
WHERE settings_json IS NULL;
