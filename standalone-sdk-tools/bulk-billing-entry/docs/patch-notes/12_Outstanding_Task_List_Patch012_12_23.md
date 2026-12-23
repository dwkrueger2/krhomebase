# Outstanding Task List: Bulk Billing Entry Patch 12

<small>Version 1.0</small><br>
<small>Updated Dec 23, 2026 9:53am</small>

**Version:** 1.0.0  **Patch:** 12  **Patch date:** 12-23
**Previous list:** `11_Outstanding_Task_List_Patch011_12_23.md`
**Same change set:** KR Homebase repository patch 175, API patch 148, tool kit 1.4.1. No migration.
**Asked for:** the requester, Dec 23, 2026: "Raise it now" (the billing record's call number, once the bulk billing entry tool's patch 11 was live), then "Release kit 1.4.1" (the tool can list call 2 only on a kit that knows it).

## Completed by this patch

- Kit 1.4.1 (`vendor/krhomebase-tool-sdk-1.4.1.tgz`; 1.4.0 removed; `package.json`, `pnpm-lock.yaml`, `README.md`).
- `src/tool.ts`: `GET /v1/billing/clients/{clientId}` listed as call 2. What changed in it (covered work and costs, Expense Recovery, the invoice's work fields) was read: the tool uses the record only to find matters, staff, rates, fees by BCID and entries already saved, and never totals hours or values, so no other code changed.
- Checked: `pnpm.cmd run typecheck` passes. No tests run (this folder's rule).

## Still open

- `README.md` ("Rules it keeps", the format summary) does not mention Flat Fee Work or expenses yet (carried).
- The sandbox's own memory (`src/lib/practice.ts`) records Flat Fee Work as kind Time and keeps no `includedIn` (carried).

## Next (the requester)

1. `pnpm.cmd run deploy:sandbox`, then `pnpm.cmd run deploy:live` (before KR Homebase API patch 148).
