# Outstanding Task List: API Patch 146

<small>Version 1.1</small><br>
<small>Updated Dec 23, 2026 8:44am</small>

**Track:** API  **Version:** 1.2.0  **Patch:** 146  **Patch date:** 12-23
**Previous list:** `Outstanding Task List_Patch145_12_23.md`
**Same change set:** repository patch 173, web patch 715 and bulk billing entry tool patch 11. No migration.
**Asked for:** the requester, Dec 22, 2026: "continue on with A3-A6. Try and get as much done without approval as possible"; Dec 23, 2026, for A5: "yes use your recommendation to Use Expense Recovery" (decision D7).

## Completed by this patch

- **Expenses under a fee (docs/26 A5):** an Expense Recovery with `includedIn` is saved at 0 (`no_charge`, Not Billable), its cost kept as quantity x unit cost, never on an invoice (`entryFee`, `timeEntryValues` in `rules.ts`). A Flat Fee Service is never included and a fee is never an expense. On `PATCH`, left out keeps the fee while the kind is the same; null bills it again. Each fee carries `includedExpenses` (`includedWorkTotals`); an expense's quantity is not counted in `includedHours`.
- **A tool's expenses (docs/26 A6):** contracts `toolTimeEntryProblem` lets a tool send Expense Recovery: quantity and unit cost above 0, the amount their product, never tracked time; with `includedInRef` amount 0 and Not Billable. `ToolBillingEntryKind` removed; `ToolBatchEntry.kind` is every entry kind.
- Call numbers: none changed. `GET /v1/billing/time-entry-batches/{batchId}` kept call 1 with a `keeps-tools` entry (an older tool could not save an expense, so its batches hold none).
- openapi and tool-calls rewritten.
- Tests: four A5 cases and the changed tool case in `flatFeeWork.test.ts`; a billed and a covered expense in one batch in `toolEntries.test.ts`.

## Still open

- Raise `GET /v1/billing/clients/{clientId}` to call 2 when the outside tools are updated (docs/26, A6 last step): the requester decided Dec 23, 2026 to wait until the bulk billing entry tool's patch 11 is live.
- Stage A7 (choose which work shows on one invoice): planned, not designed.
- Not deployed (API patches 141 to 146).
