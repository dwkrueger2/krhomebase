# Outstanding Task List: API Patch 93

<small>Version 1.0</small><br>
<small>Updated Dec 3, 2026 1:45am</small>

**Track:** API  **Version:** 1.2.0  **Patch:** 93  **Patch date:** 12-03
**Previous list:** `Outstanding Task List_Patch092_12_03.md`
**Same change set:** repository 105, API 93, web 642. Migration 105. No kit change.

## Completed by this patch

- `showInMenu` on a tool's registration (default true). The menu leaves out a tool whose value is false, for everyone. Calls, tokens, health checks and sandbox secrets are unchanged.
- One more test in `toolVisibility.test.ts`. `openapi.json` rewritten.

## Immediate (the requester)

- Apply migration 105, then `pnpm.cmd deploy:hot`. Before the migration, saving a tool's registration with this API fails; the menu still works.
