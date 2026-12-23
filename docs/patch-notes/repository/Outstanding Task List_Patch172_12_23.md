# Outstanding Task List: Repository Patch 172

<small>Version 1.0</small><br>
<small>Updated Dec 23, 2026 12:13am</small>

**Track:** Repository  **Version:** 1.2.0  **Patch:** 172  **Patch date:** 12-23
**Previous list:** `Outstanding Task List_Patch171_12_22.md`
**Same change set:** API patch 145, web patch 714 and bulk billing entry tool patch 10. No migration.
**Asked for:** the requester, Dec 22, 2026: "see the side chat for work completed and the current implementation plan and continue on with A3-A6. Try and get as much done without approval as possible but do ask questions if something is unclear."

## Completed by this patch

- docs/26 stages A3 (Move under a fee, + Work) and A4 (a tool's Flat Fee Work names its fee with `includedInRef`).
- Contracts: `MOVE_UNDER_FEE_MAX`, `flatFeeTagOf` (`includedWork.ts`); `MoveUnderFeeBody`, `MoveUnderFeeData` (`billing.ts`); `ToolIncludedInRef`, `TimeEntryCreateBody.includedInRef` and its rules in `toolTimeEntryProblem` (`toolBilling.ts`).
- Sandbox (`apps/sandbox-api`): the time entry POST checks a BCID reference; a sample flat fee `te_sbx_3` (BCID `BCSBX03`, client 901, matter 901.1). Part of the API track.
- Bulk billing entry tool patch 10 (its own list: `standalone-sdk-tools/bulk-billing-entry/docs/patch-notes/10_Outstanding_Task_List_Patch010_12_23.md`).
- docs/26 1.7: status, A3 and A4 as built, the tests table, and decision D7 (open).
- Tool calls: `pnpm tool-calls` kept every call number (the new field is optional).

## Still open

- **Decision D7 (docs/26 section 7), needed before stage A5:** included expenses on the Expense Recovery entry with `includedIn` (recommended), or on a new `expense_entry` table as section 2.3 says. Stage A6 (the tool sends expenses, then call 2 for `GET /v1/billing/clients/{clientId}`) follows A5.
- No kit release: the kit holds no entry shapes, so none was needed for A4. A release later would only refresh the API reference outside developers read (`pnpm release:tool-sdk`).
- Carried from patch 171: migration 171 before API 144; nothing deployed; the `billing-time-entry` narration is not recorded; the requester may prefer call 2 for the billing record now.
- Deploy order when the requester deploys: migration 171, then API (145 holds 141 to 145) and web (714), then the sandbox (`pnpm deploy:sandbox`), then the tool (`pnpm.cmd run deploy:sandbox` and `deploy:live` in its folder).
