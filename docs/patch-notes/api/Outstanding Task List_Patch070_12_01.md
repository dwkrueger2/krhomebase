# Outstanding Task List: API Patch 70

<small>Version 1.0</small><br>
<small>Updated Dec 1, 2026 8:48am</small>

**Track:** API (`apps/api/package.json`)
**Version:** 1.2.0  **Patch:** 70  **Patch date:** 12-01
**Previous list:** `Outstanding Task List_Patch069_12_01.md`
**Same change set:** repository patch 85 (the GPT Worker's `REMOVE_CREDENTIAL`) and web patch 606. Branch `impeccable-11-09`.

## Completed by this patch

The requester (Dec 1, 2026): "add Remove Saved Key functionality". No similar route existed: the only key route was `PUT /v1/gpt/credentials`, which saves a key. This adds its pair on the same path.

- **`DELETE /v1/gpt/credentials`** (`gptCredentialRemoveRoute`; super admin; closed to outside tools):
  - **Body:** `GptCredentialRemoveBody`: the model and the credential name.
  - **Reply:** `GptCredentialRemovedData`: provider, model, credential name and `removed`.
  - **What it does:** sends the Worker's `REMOVE_CREDENTIAL` (`removeCredential` in `rules.ts`) and writes an audit row (`DELETE`, `gpt_llm_credential`, `provider:model:name`, `{ removed }`; never the key).
- `packages/contracts/src/gpt.ts` has the two new shapes. `gptWorkerClient.ts` knows the new action.
- `openapi/openapi.json` is rewritten.
- `AGENTS.md` (API) 1.70.

### Checks

`gpt.test.ts` has a new group, "removing a saved key", which runs against the real Worker code:
- The key row is removed and the audit row is written.
- Readiness then goes through the binding.
- A second removal answers `removed: false`.
- A body without a name answers 422, and an admin gets 403.

The unsigned-caller test now includes the new route.

`pnpm check`: see the final report.

## Immediate (the requester)

- Commit with repository patch 85 and web patch 606.
- Deploy the GPT Worker first, then the API (`pnpm.cmd deploy:hot`). An API without the Worker's `REMOVE_CREDENTIAL` answers 502 `GPT_WORKER_REQUEST_FAILED` for this route.
