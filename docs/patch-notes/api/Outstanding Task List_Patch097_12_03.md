# Outstanding Task List: API Patch 97

<small>Version 1.0</small><br>
<small>Updated Dec 3, 2026 2:21pm</small>

**Track:** API  **Version:** 1.2.0  **Patch:** 97  **Patch date:** 12-03
**Previous list:** `Outstanding Task List_Patch096_12_03.md`
**Same change set:** repository 111, API 97, web 645, tool kit 12. No migration.

## Completed by this patch

- `scripts/kitCalls.ts`: `pnpm tool-calls` also writes the tool kit's `tool-calls.json` and `src/calls.generated.ts`. `test/kitCalls.test.ts` checks both, and that no table or role is in them.
- No call behaves differently.

## Open

- KR Homebase does not read a tool's `/tool-calls.json` yet (stage 5).
