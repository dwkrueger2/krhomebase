# Outstanding Task List: API Patch 67

<small>Version 1.0</small><br>
<small>Updated Dec 1, 2026 12:41am</small>

**Track:** API (`apps/api/package.json`)
**Version:** 1.2.0  **Patch:** 67  **Patch date:** 12-01
**Previous list:** `Outstanding Task List_Patch066_11_30.md`
**Same change set:** repository patch 82 (the GPT Worker and its migration) and web patch 602. No migration on `krhomebase`.

## Completed by this patch

- **Asking a model for text (the AI Gateway step, plan B3):** `src/platform/gptGenerate.ts`.
  - `generateGptText` takes a saved connection, a purpose from `GPT_GENERATE_PURPOSES` (contracts; first `billing-note-suggestion`), chat messages and flat metadata.
  - It checks the request (`generateRequestProblem`, codes `GENERATE_…`) and sends the Worker's new `GENERATE` command.
  - It answers the text, the route, the gateway id, tokens and cost.
  - It has no public route: the billing note step adds the first caller.
- `gptWorkerClient.ts`: the `GENERATE` action, with `purpose`, `messages` and `metadata`.
- **IT Overview:**
  - It reads the GPT models Worker's new `/health-check` through the `GPT_WORKER` binding (`healthFetcherFor` in `features/it/routes.ts`).
  - The catalog (contracts `it.ts`) names its health route and the `AI` and `CF_VERSION_METADATA` bindings, with the new binding kind `ai`.
- **Tests** (`features/gpt/gpt.test.ts`, against the real Worker code):
  - Workers AI through the binding, with and without a gateway, and the refusals.
  - The gateway address built from the account id and gateway id, with `cf-aig-metadata`.
  - GENERATE with the saved settings, and the usage metadata after the migration (no note text).
  - Refusals here and in the Worker.
  - The health check, read through the binding.
- `openapi/openapi.json` rewritten (the IT binding kind). `apps/api/AGENTS.md` 1.69.

### Checks

- `pnpm check` passes (API 1292 tests).

## Immediate (the requester)

- Deploy after the GPT Worker (`Outstanding Task List_Patch082_12_01.md`, repository).

## Later

- The billing note route (next step) is the first caller of `generateGptText`. It adds its own access check, a per-person limit, and the context options it records as metadata.
