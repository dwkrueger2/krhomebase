# Outstanding Task List: API Patch 78

<small>Version 1.0</small><br>
<small>Updated Dec 2, 2026 12:29pm</small>

**Track:** API (`apps/api/package.json`)
**Version:** 1.2.0  **Patch:** 78  **Patch date:** 12-02
**Previous list:** `Outstanding Task List_Patch077_12_02.md`
**Same change set:** web patch 619. Branch `impeccable-11-09`. No migration.

## Completed by this patch

- **Theme setting `--kr-theme-nav-highlight`** replaces `--kr-theme-nav-workstream` (contracts, `themes.ts`), live since Dec 2, 2026 12:32pm; a color saved under the old name is dropped. A personal color under 3 to 1 contrast on the left menu is refused. No route changed.

### Checks

- `themes.test.ts` (contracts). `pnpm check`: see the final report.

## Immediate (the requester)

- Deploy with web patch 619.

## Later

- A **Suggest** button inside the billing area's time entry dialog.
- More instruction files (`AI_INSTRUCTION_NAMES`) for later purposes.
