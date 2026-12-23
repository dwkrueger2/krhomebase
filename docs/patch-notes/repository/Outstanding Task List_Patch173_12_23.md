# Outstanding Task List: Repository Patch 173

<small>Version 1.1</small><br>
<small>Updated Dec 23, 2026 8:44am</small>

**Track:** Repository  **Version:** 1.2.0  **Patch:** 173  **Patch date:** 12-23
**Previous list:** `Outstanding Task List_Patch172_12_23.md`
**Same change set:** API patch 146, web patch 715 and bulk billing entry tool patch 11. No migration.
**Asked for:** the requester, Dec 22, 2026: "continue on with A3-A6. Try and get as much done without approval as possible"; Dec 23, 2026, for A5: "yes use your recommendation to Use Expense Recovery" (decision D7).

## Completed by this patch

- docs/26 stages A5 (an expense covered by a flat fee) and A6 (the bulk billing entry tool sends expenses), on the Expense Recovery entry with `includedIn` (decision D7). No `expense_entry` table, no migration.
- Contracts: `BillingTimeEntry.includedExpenses`; `ToolBillingEntryKind` removed, `ToolBatchEntry.kind` is `BillingEntryKind`; `toolTimeEntryProblem` checks a tool's Expense Recovery (quantity and unit cost above 0, amount their product, or 0 and Not Billable under a fee); the `billing-time-entry` narration's type step.
- Documents (`packages/documents`): an included expense is a row with its cost ("$45.00 cost") under its fee, its cost summed in `InvoiceIncludedWork.costs` and the summary ("Costs included: $45.00."); its quantity is not counted as hours. Both invoice options, the plan invoice and the email (HTML and text). No new class, so `pnpm documents:css` was not needed. Documents AGENTS 2.2.
- Sandbox: no change of its own; it uses the shared `toolTimeEntryProblem`, so it takes a tool's expense as the API does.
- Bulk billing entry tool patch 11 (its own list: `standalone-sdk-tools/bulk-billing-entry/docs/patch-notes/11_Outstanding_Task_List_Patch011_12_23.md`).
- docs/26 1.8: status, 2.3 rewritten as built, A5 and A6 as built, the tests table, D7 decided. API AGENTS 2.40, web AGENTS 4.76.
- Tool calls: no number changed; the batch read's wider `kind` has a `keeps-tools` entry.

## Still open

- **The billing record's call number:** docs/26 says to raise `GET /v1/billing/clients/{clientId}` to call 2 when the outside tools are updated. The requester decided (Dec 23, 2026: "Wait until live"): raise it only after the bulk billing entry tool's patch 11 is deployed live.
- **Record the narration again:** `pnpm narrations:record` (the requester runs it).
- Stage A7 (choose which work shows on one invoice): planned, not designed.
- Nothing deployed. Deploy order: API and web together (`pnpm deploy:hotDelay3`; API 146 holds 141 to 146, web 715), then the sandbox (`pnpm deploy:sandbox`), then the tool (`pnpm.cmd run deploy:sandbox`, then `deploy:live` in its folder).
