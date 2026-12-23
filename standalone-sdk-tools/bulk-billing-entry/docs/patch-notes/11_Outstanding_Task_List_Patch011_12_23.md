# Outstanding Task List: Bulk Billing Entry Patch 11

<small>Version 1.0</small><br>
<small>Updated Dec 23, 2026 12:45am</small>

**Version:** 1.0.0  **Patch:** 11  **Patch date:** 12-23
**Previous list:** `10_Outstanding_Task_List_Patch010_12_23.md`
**Same change set:** KR Homebase repository patch 173, API patch 146 (docs/26 stages A5 and A6: an expense may be covered by a flat fee, and a tool may save an expense). The tool needs that API live first; until then KR Homebase refuses an Expense Recovery entry and saves the rest. No migration. No new kit: the kit has no entry shapes.

## Completed by this patch

- **Expense Recovery** (KR Homebase docs/26 stage A6; the requester, Dec 21 and Dec 23, 2026): a cost the client repays, `hours` the quantity and `rate` the unit cost.
  - `src/lib/format.ts`: kind `Expense Recovery`; quantity and unit cost above 0; billed, the amount is quantity times unit cost (worked out when the file leaves it out); with `includedIn` a flat fee covers it: amount 0 and always Not Billable. `EXPENSE_CATEGORIES` (Filing fees, Postage, Printing, Travel recovery) are the usual categories for an expense. `includedIn` is allowed on an expense, still refused on Time and Flat Fee Service.
  - `src/lib/homebase.ts`: the BCID check covers a covered expense too.
  - `src/lib/run.ts`: `saveOrder` saves everything under a fee (Flat Fee Work and covered expenses) after the fees. An expense is sent with kind `Expense Recovery`.
  - `src/lib/report.ts`: the client package lists the expense categories and says a covered cost names its fee by BCID.
- **`billing-instructions.md` 1.9:** rule 19 (expenses), rule 6, rule 11 (expenses are no longer left out), the field table (`activityCategory`, `kind`, `hours`, `rate`, `amount`, `billingStatus`, `includedIn`), the report's totals, the READY rule and check 6.
- **Example:** row 6 in `example-entries.json` (the Nov 12 recording fee, 1 x 35.00, Filing fees), and the compliance report's totals, checks, entries, left out and judgment calls. The example notes are unchanged.
- Checked: `pnpm.cmd exec tsc --noEmit` passes; the example file parses with the tool's own reader with no findings, and a covered expense and a wrong amount behave as written. Not opened in KR Homebase or the sandbox; no tests run (this folder's rule).

## Still open

- `README.md` ("Rules it keeps", the format summary) does not mention Flat Fee Work or expenses yet.
- The sandbox's own memory (`src/lib/practice.ts`) records Flat Fee Work as kind Time and keeps no `includedIn`.

## Next (the requester)

1. After KR Homebase API patch 146 is deployed: `pnpm.cmd run deploy:sandbox`. Upload the example file and check that row 6 is saved as an expense of 35.00.
2. `pnpm.cmd run deploy:live`.
3. Start a new GPT conversation with the new `01 Billing Instructions for the GPT.md` and a new client package.
