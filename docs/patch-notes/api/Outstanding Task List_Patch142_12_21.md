# Outstanding Task List: API Patch 142

<small>Version 1.0</small><br>
<small>Updated Dec 21, 2026 11:37pm</small>

**Track:** API  **Version:** 1.2.0  **Patch:** 142  **Patch date:** 12-21
**Previous list:** `Outstanding Task List_Patch141_12_21.md`
**Same change set:** repository patch 170 (migration 170) and web patch 710.
**Asked for:** the requester, Dec 21, 2026: "Let's move to the next stage of this project." (stage A2 of `docs/26_Flat_Fee_Work_Plan.md`), and in the same message: "on the billing entry, add billing entry, the activity category, I want you to add, as one of the options near the top is EP work for estate planning work."

## Completed by this patch

- **What the client sees of Flat Fee Work (docs/26 stage A2).** `matter.included_work_view` and `invoice.included_work_view` (migration 170), each `hidden`, `total` or `detail`.
- The matter routes take `includedWorkView` on create and `PATCH` (left out: unchanged; `hidden` stored as null) and answer it on `Matter`. Changes are audited.
- The invoice create and save take `includedWorkView` (left out on create: none; on a save: the saved one; null follows the matter). The record answers it on each invoice and each matter's choice on `matters[]`. Changes are audited.
- The billing documents pass the record's matters to the invoice builder, so the emailed PDF and email print the work. The total, the register and the Statement of Account do not change.
- **EP Work.** `TIME_ENTRY_ACTIVITY_CATEGORIES` starts with "EP Work" (estate planning work); the AI billing note's list names its meaning.
- `pnpm openapi` and `pnpm tool-calls` were run; the call numbers stay the same (new optional fields).
- The test database applies migration 170 (`test/fakes.ts`).
- Tests: three more in `src/features/billing/flatFeeWork.test.ts` (11 in all).
- `apps/api/AGENTS.md` 2.37.

## Not done

- Not deployed (the requester is holding the main deploy). Migration 170 goes before this API.
- Not tried against the live database.
