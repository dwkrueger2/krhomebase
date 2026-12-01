# Outstanding Task List: Repository Patch 86

<small>Version 1.0</small><br>
<small>Updated Dec 1, 2026 10:24am</small>

**Track:** Repository (root `package.json`)
**Version:** 1.2.0  **Patch:** 86  **Patch date:** 12-01
**Previous list:** `Outstanding Task List_Patch085_12_01.md`
**Same change set:** API patch 71 and web patch 607. Branch `impeccable-11-09`.

## Completed by this patch

The requester (Dec 1, 2026) asked for:
- a seven-character id for each model, like the WSIDs;
- a firm default model, shown with a shield and set with "Set as default";
- a question before the default moves from one model to another.

The requester's request approved the GPT Worker change.

- **Migration GPT004** (`docs/Schema_GPT_Usage_1.1/migrations/Migration_GPT004_12_01_connection_code_default.sql`):
  - It adds `gpt_model_connection.gpt_code`: seven of A-Z and 0-9, unique per application. Existing rows get random codes.
  - It adds `is_default`: 0 or 1, at most one 1 per application (a partial unique index). No connection is the default after it.
  - It opens with its own `kr_schema_migration` row, so a second run fails.
  - Tested on a scratch SQLite: codes were made, and the second run failed on the log row.
- **`workers/gpt-workers/gpt-models-worker.ts`:**
  - Every connection read now returns `gptCode` and `isDefault`.
  - A new connection gets a code from `generateGptCode` (the WSID rule: at least one letter and one digit), tried again on a clash.
  - A new command, `SET_DEFAULT_CONNECTION`, sets the default, clearing the earlier one in the same batch, or clears it. It answers `previousDefaultCode`.
- **Docs:**
  - `workers/gpt-workers/README.md` 1.8.
  - `docs/Schema_GPT_Usage_1.1/README.md` 1.2: the migrations table.
  - `index.html`: the link to GPT004.

### Checks

- API `gpt.test.ts` (API patch 71) now builds the test database with every migration, as the live one has them, and runs the new command.
- `pnpm check` and the Worker's dry run: see the final report.

## Immediate (the requester), in this order

1. Commit with API patch 71 and web patch 607.
2. **Migration GPT004 first.** The new Worker reads the two columns, so a Worker deployed before the migration would break the GPT page:

   ```powershell
   $Repo = "D:\Repos\krhomebase"
   Set-Location $Repo
   pnpm.cmd exec wrangler d1 execute krhomebase_gpt_usage_dev --remote --config workers/gpt-workers/gpt-models-worker.jsonc --file docs/Schema_GPT_Usage_1.1/migrations/Migration_GPT004_12_01_connection_code_default.sql
   ```

3. Verify (read-only): every connection has a code, and GPT004 is logged.

   ```powershell
   $Repo = "D:\Repos\krhomebase"
   Set-Location $Repo
   pnpm.cmd exec wrangler d1 execute krhomebase_gpt_usage_dev --remote --config workers/gpt-workers/gpt-models-worker.jsonc --command "SELECT gpt_code, is_default, llm_model FROM gpt_model_connection ORDER BY llm_model; SELECT id FROM kr_schema_migration ORDER BY id;"
   ```

4. The GPT Worker, then the API and web (`pnpm.cmd deploy:hot`).

## Later

- A person's own GPT model choice in User Settings, with the firm default as the fallback. The requester mentioned it; it is not built.
