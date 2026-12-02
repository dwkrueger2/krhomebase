# Outstanding Task List: API Patch 74

<small>Version 1.0</small><br>
<small>Updated Dec 2, 2026 9:42am</small>

**Track:** API (`apps/api/package.json`)
**Version:** 1.2.0  **Patch:** 74  **Patch date:** 12-02
**Previous list:** `Outstanding Task List_Patch073_12_01.md`
**Same change set:** web patch 611. Branch `impeccable-11-09`. No migration. No Worker change.

## Why

The billing note Test and Suggest answered `CONFIG_MISSING_GPT_LLM_CREDENTIAL`, while the readiness check answered "YES".

Read-only checks (names only, never a key): the default Gemini model `3LXI43O` has its key saved under the name `krhomebase-api-key`. The readiness check sends that name. `generateGptText` sent none, so the Worker looked for `api-key`.

The key is saved and needs no reload. This, not only the wait and output limit of patch 73, stopped Suggest.

## Completed by this patch

- `generateGptText` sends the connection's key name (`credentialName`). Config 1 to 3 are still read from the saved connection by the Worker.
- Suggest and Test both pass it.
- `POST /v1/gpt/readiness` answers `sent`, the sentence sent to the model (contracts `GptReadinessData`).
- `openapi/openapi.json` rewritten. `apps/api/AGENTS.md` 1.74.

### Checks

- `billingNote.test.ts`: Test and Suggest work with a key saved as `krhomebase-api-key`, and no key at all is refused by name.
- `gpt.test.ts`: the readiness reply's `sent`.
- `pnpm check`: see the final report.
- Not tried against the real model.

## Immediate (the requester)

- Restart `pnpm dev`, then run Test on Billing Rates with the firm default.

## Later

- The old key row `krhomebase-gemini-key` (same model) is still stored in the old key form and no connection uses it. It may be removed.
- If a model is slow, lower its **Thinking level** on the GPT Model Gateway, or choose a faster model (User Settings → Preferences → AI model).
- A **Suggest** button inside the billing area's time entry dialog.
- More instruction files (`AI_INSTRUCTION_NAMES`) for later purposes.
