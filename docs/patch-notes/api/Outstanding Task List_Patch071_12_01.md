# Outstanding Task List: API Patch 71

<small>Version 1.0</small><br>
<small>Updated Dec 1, 2026 10:24am</small>

**Track:** API (`apps/api/package.json`)
**Version:** 1.2.0  **Patch:** 71  **Patch date:** 12-01
**Previous list:** `Outstanding Task List_Patch070_12_01.md`
**Same change set:** repository patch 86 (migration GPT004, the GPT Worker) and web patch 607. Branch `impeccable-11-09`.

## Completed by this patch

The requester (Dec 1, 2026): a seven-character id for each model and a firm default model. No similar route existed: the connection routes change a connection's provider and model, not the default.

- **`PUT /v1/gpt/default`** (`gptDefaultRoute`; super admin; closed to outside tools):
  - **Body:** `GptDefaultBody`: the model with its `krGptConnectionId`, and `isDefault`.
  - **Reply:** `GptDefaultSavedData`: the connection after the change and `previousDefaultCode`.
  - 404 `GPT_CONNECTION_NOT_FOUND` for a connection that no longer exists.
  - **What it does:** sends the Worker's `SET_DEFAULT_CONNECTION` (`setDefaultConnection` in `rules.ts`) and writes an audit row (`UPDATE`, `gpt_model_connection`, the connection id, `{ isDefault, gptCode, previousDefaultCode }`).
- **Contracts:** `GptModelConnection` gains `gptCode` (seven capital letters and digits, or null) and `isDefault`, both optional so older replies still parse. `toConnection` maps them.
- `gptWorkerClient.ts` knows the action. `openapi/openapi.json` is rewritten. `AGENTS.md` (API) 1.71.

### Checks

`gpt.test.ts` changes:
- **The test database** now has every migration applied (GPT002 onward, as the live one). The migration-log tests check GPT001 to GPT004, and that a second run of GPT002, GPT003 or GPT004 fails.
- **A new group, "connection codes and the firm default":**
  - each new connection gets a seven-character code with a letter and a digit;
  - the default moves from one connection to another, naming the earlier one, with its audit row;
  - clearing the default;
  - 404 and 403.

`pnpm check`: see the final report.

## Immediate (the requester)

- Commit with repository patch 86 and web patch 607. Deploy order: repository patch 86 (migration GPT004, then the Worker), then the API and web.
