# Outstanding Task List: Web Patch 713

<small>Version 1.0</small><br>
<small>Updated Dec 22, 2026 9:57am</small>

**Track:** Web  **Version:** 1.1.5  **Patch:** 713  **Patch date:** 12-22
**Previous list:** `Outstanding Task List_Patch712_12_22.md`
**Same change set:** repository patch 171 and API patch 144.
**Asked for:** the requester, Dec 22, 2026: "I approve part 1, part 2, and expense recovery, but I don't like the color tan." (Flat Fee Work free under an invoiced fee; a new Expense Recovery entry type: filing fees, postage, printing, travel recovery, type your own).

## Completed by this patch

- Flat Fee Work whose fee is invoiced is free again: an open padlock names the fee's invoice; fields, Move and Delete stay enabled. Time, Flat Fee Service and Expense Recovery still lock on their own invoice.
- Entry type **Expense Recovery**: Expense category (Filing fees, Postage, Printing, Travel recovery, Type your own), Quantity, Unit cost; no rate class and no Track Time; banner in Identifier Blue (`STYLES.headerExpense`, `--kr-theme-accent2`) and " - Expense" after the title.
- Time & Fees: an "Expense" chip (`STYLES.expenseChip`), the Rate column shows the unit cost.
- Help tour `billing-time-entry` version 3 with its change line.
- Tests in `flatFeeWork.test.tsx`.

## Not done

- Not checked in the browser. Not deployed.
