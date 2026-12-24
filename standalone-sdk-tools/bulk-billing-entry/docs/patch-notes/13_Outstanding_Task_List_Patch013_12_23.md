# Outstanding Task List: Bulk Billing Entry Patch 13

<small>Version 1.0</small><br>
<small>Updated Dec 23, 2026 5:57pm</small>

**Version:** 1.0.0  **Patch:** 13  **Patch date:** 12-23
**Previous list:** `12_Outstanding_Task_List_Patch012_12_23.md`
**Same change set:** KR Homebase repository patch 178, API patch 149, web patch 718, tool kit 1.5.0. No migration.
**Asked for:** the requester, Dec 23, 2026: "on the health check for the workers that we require a compatibility in the meta ... put toolkit version in that compatibility. Let's make that a requirement".

## Completed by this patch

- Kit 1.5.0 (`vendor/krhomebase-tool-sdk-1.5.0.tgz`; 1.4.1 removed; `package.json`, `pnpm-lock.yaml`, `README.md`). Its call numbers are the same as 1.4.1's.
- `worker/index.ts`: the health route passes the tool's own facts (mode, version, patch, deployment) to `healthDocument(tool, meta)`, so the answer carries `meta.compatibility.toolKit` ("1.5.0") beside them. Before, the tool's own `meta` replaced the kit's.
- Checked: `pnpm.cmd run typecheck` passes. No tests run (this folder's rule).

## Still open

- `README.md` ("Rules it keeps", the format summary) does not mention Flat Fee Work or expenses yet (carried).
- The sandbox's own memory (`src/lib/practice.ts`) records Flat Fee Work as kind Time and keeps no `includedIn` (carried).

## Next (the requester)

1. `pnpm.cmd run deploy:sandbox`, then `pnpm.cmd run deploy:live`, before KR Homebase API patch 149: that API refuses a health answer without `meta.compatibility.toolKit`.
