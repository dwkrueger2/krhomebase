-- file: docs/Schema_GPT_Usage_1.1/migrations/Migration_GPT002_12_01_usage_metadata.sql
-- Migration GPT002 (Dec 1, 2026; repository patch 82, the AI Gateway step).
-- Database: krhomebase_gpt_usage_dev (the GPT models Worker's GPT_USAGE_DB). Not the firm database krhomebase.
--
-- Numbered on Dec 1, 2026 (the requester; repository patch 84). It was _source/Migration_20261201_usage_metadata.sql.
-- The requester applied it on Dec 1, 2026, before this database had a migration log (checked read-only by Claude the
-- same day: both columns exist). Migration GPT003 records it in kr_schema_migration (applied_at NULL). Its SQL below is
-- unchanged, so it does not write its own row; a second run still fails on its own, because SQLite refuses to add a
-- column that exists ("duplicate column name").
--
-- The requester: "Write the meta data for review later". Adds two columns to gpt_usage so each request can be reviewed
-- later:
--   latency_ms        how long the model took, in milliseconds (the Worker measured it before but did not keep it);
--   request_metadata  JSON: the purpose, the route (direct, gateway-endpoint, ai-binding, ai-binding-gateway), the
--                     gateway id, and the caller's flat values (for example the context options and the client and
--                     matter ids). Never prompt, note or reply text.
-- Both are optional and empty on older rows. The Worker writes a row without them until this migration is applied.
--
-- Check (read-only):
--   pnpm.cmd exec wrangler d1 execute krhomebase_gpt_usage_dev --remote --config workers/gpt-workers/gpt-models-worker.jsonc --command "SELECT name FROM pragma_table_info('gpt_usage') WHERE name IN ('latency_ms','request_metadata')"

ALTER TABLE gpt_usage ADD COLUMN latency_ms INTEGER CHECK (latency_ms IS NULL OR latency_ms >= 0);
ALTER TABLE gpt_usage ADD COLUMN request_metadata TEXT CHECK (request_metadata IS NULL OR json_valid(request_metadata));
