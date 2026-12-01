-- file: docs/Schema_GPT_Usage_1.1/_source/Migration_20261201_usage_metadata.sql
-- Database: krhomebase_gpt_usage_dev (the GPT models Worker's GPT_USAGE_DB). Not the firm database krhomebase.
--
-- Dec 1, 2026 (the requester: "Write the meta data for review later"; repository patch 82, the AI Gateway step).
-- Adds two columns to gpt_usage so each request can be reviewed later:
--   latency_ms        how long the model took, in milliseconds (the Worker measured it before but did not keep it);
--   request_metadata  JSON: the purpose, the route (direct, gateway-endpoint, ai-binding, ai-binding-gateway), the
--                     gateway id, and the caller's flat values (for example the context options and the client and
--                     matter ids). Never prompt, note or reply text.
-- Both are optional and empty on older rows. The Worker writes a row without them until this migration is applied,
-- so it may be applied before or after the Worker is deployed.
--
-- Run once by the requester (AGENTS_06; Claude does not run database writes):
--   pnpm.cmd exec wrangler d1 execute krhomebase_gpt_usage_dev --remote --config workers/gpt-workers/gpt-models-worker.jsonc --file docs/Schema_GPT_Usage_1.1/_source/Migration_20261201_usage_metadata.sql
-- Check (read-only):
--   pnpm.cmd exec wrangler d1 execute krhomebase_gpt_usage_dev --remote --config workers/gpt-workers/gpt-models-worker.jsonc --command "SELECT name FROM pragma_table_info('gpt_usage') WHERE name IN ('latency_ms','request_metadata')"

ALTER TABLE gpt_usage ADD COLUMN latency_ms INTEGER CHECK (latency_ms IS NULL OR latency_ms >= 0);
ALTER TABLE gpt_usage ADD COLUMN request_metadata TEXT CHECK (request_metadata IS NULL OR json_valid(request_metadata));
