# Outstanding Task List: Web Patch 715

<small>Version 1.0</small><br>
<small>Updated Dec 23, 2026 12:45am</small>

**Track:** Web  **Version:** 1.1.5  **Patch:** 715  **Patch date:** 12-23
**Previous list:** `Outstanding Task List_Patch714_12_23.md`
**Same change set:** repository patch 173 and API patch 146 (needs API 146).
**Asked for:** the requester, Dec 22, 2026: "continue on with A3-A6. Try and get as much done without approval as possible"; Dec 23, 2026, for A5: "yes use your recommendation to Use Expense Recovery" (decision D7).

## Completed by this patch

- `EditTimeAndFeeDialog`: an Expense Recovery has **Covered by FFS** (`edit-time-fee-expense-included-in`, after the Entry type, when the matter has a flat fee or the entry is covered): not covered, "The fee saved with this expense", or a matter fee. Covered, it is Not Billable at 0 ("$X cost, not billed"); uncovered, Bill Next Invoice; changing the matter uncovers it.
- Saves (`BillingClientPanel`, `newTimeEntryBody`, the dialog) send `includedIn` for every kind but Flat Fee Service.
- Time & Fees: a covered expense shows a **Covered** chip (`time-fee-covered-chip`) in place of its status; a fee shows its work and costs ("3.8 h work · $45.00 costs"). Rules in `flatFeeWork.ts` (`includedWorkLabel`, `isCoveredExpense`, `includedWorkTip` with costs).
- Help tour `billing-time-entry` version 4 (change line: Covered by FFS); its type step and the narration (contracts `narrations/billing.ts`) say an expense may be covered by a flat fee.
- Tests: four cases in `flatFeeWork.test.tsx`.

## Still open

- **Record the narration again:** `pnpm narrations:record` (the `billing-time-entry` words changed).
- Help tour for Time & Fees (Move under a fee, + Work, the Covered chip): carried from web patch 714, the requester's answer.
- Not checked in the browser. Not deployed.
