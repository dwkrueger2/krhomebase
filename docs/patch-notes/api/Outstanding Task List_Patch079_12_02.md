# Outstanding Task List: API Patch 79

<small>Version 1.0</small><br>
<small>Updated Dec 2, 2026 1:39pm</small>

**Track:** API (`apps/api/package.json`)
**Version:** 1.2.0  **Patch:** 79  **Patch date:** 12-02
**Previous list:** `Outstanding Task List_Patch078_12_02.md`
**Same change set:** web patch 621 and repository patch 93. Branch `impeccable-11-09`. No migration.

## Completed by this patch

- **Preference `trainer`** (help tours): on or off, whether the message after Skip was shown, and each tour's state and version. Kept in `user_preference` under its own key. `openapi/openapi.json` rewritten. `apps/api/AGENTS.md` 1.77.

### Checks

- `preferences.test.ts` (API and contracts). `pnpm check`: see the final report.

## Immediate (the requester)

- Deploy with web patch 621, when the trainer is ready.

## Later

- A **Suggest** button inside the billing area's time entry dialog.
- More instruction files (`AI_INSTRUCTION_NAMES`) for later purposes.
