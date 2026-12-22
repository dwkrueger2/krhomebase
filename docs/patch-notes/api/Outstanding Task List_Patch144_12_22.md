# Outstanding Task List: API Patch 144

<small>Version 1.0</small><br>
<small>Updated Dec 22, 2026 9:57am</small>

**Track:** API  **Version:** 1.2.0  **Patch:** 144  **Patch date:** 12-22
**Previous list:** `Outstanding Task List_Patch143_12_22.md`
**Same change set:** repository patch 171 and web patch 713 (needs migration 171 first).
**Asked for:** the requester, Dec 22, 2026: "I approve part 1, part 2, and expense recovery, but I don't like the color tan." (Flat Fee Work free under an invoiced fee; a new Expense Recovery entry type: filing fees, postage, printing, travel recovery, type your own).

## Completed by this patch

- Time entries save and read `entry_kind`: kind Expense Recovery is saved as `expense_recovery` (quantity in hours, unit cost in rate, amount = quantity × unit cost, never tracked time); changing it back to Time saves `service`.
- An Expense Recovery entry on an invoice is a line of type `expense_recovery`.
- An outside tool may not send it (stage A6).
- openapi and tool-calls rewritten; `toolCallChanges.ts` has the first entry (keeps-tools).
- Tests: three cases in `flatFeeWork.test.ts`.

## Not done

- Not deployed. Tool batch import of expenses waits for stage A6.
