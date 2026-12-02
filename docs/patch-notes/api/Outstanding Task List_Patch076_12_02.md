# Outstanding Task List: API Patch 76

<small>Version 1.0</small><br>
<small>Updated Dec 2, 2026 11:21am</small>

**Track:** API (`apps/api/package.json`)
**Version:** 1.2.0  **Patch:** 76  **Patch date:** 12-02
**Previous list:** `Outstanding Task List_Patch075_12_02.md`
**Same change set:** repository patch 89 and web patch 613. Branch `impeccable-11-09`. No migration.

## Completed by this patch

- **Pay links end at midnight in Dallas** (`payLinkExpiresAt`, `chicagoEndOfDay`), in winter and summer time. "Today" is the Dallas day, and printed and emailed dates are Dallas dates. A link issued before keeps its end (one live link: Dec 16, 2026, about 6pm).
- The GPT gateway reply no longer carries the shared settings; a settings save is audited on the connection.
- `openapi/openapi.json` rewritten. `apps/api/AGENTS.md` 1.76.

### Checks

- `payLinks.test.ts`: winter, summer, both clock-change days, the Dallas "today", dates of old and new links. `gpt.test.ts`: the shared row is not written.
- `pnpm check`: see the final report.

## Later

- A **Suggest** button inside the billing area's time entry dialog.
- More instruction files (`AI_INSTRUCTION_NAMES`) for later purposes.
