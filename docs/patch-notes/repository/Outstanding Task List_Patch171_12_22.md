# Outstanding Task List: Repository Patch 171

<small>Version 1.0</small><br>
<small>Updated Dec 22, 2026 9:57am</small>

**Track:** Repository  **Version:** 1.2.0  **Patch:** 171  **Patch date:** 12-22
**Previous list:** `Outstanding Task List_Patch170_12_21.md`
**Same change set:** API patch 144 and web patch 713.
**Asked for:** the requester, Dec 22, 2026: "I approve part 1, part 2, and expense recovery, but I don't like the color tan." (Flat Fee Work free under an invoiced fee; a new Expense Recovery entry type: filing fees, postage, printing, travel recovery, type your own).

## Completed by this patch

- Migration 171 (`docs/Schema_9.0/migrations/Migration_Patch171_12_22_expense_recovery.sql`): `time_entry.entry_kind` (`service` or `expense_recovery`, default `service`). Schema 9.0 `table_time_entry.html` notes it.
- Contracts: `BillingEntryKind` adds Expense Recovery; `ToolBillingEntryKind` keeps tools to Time and Flat Fee Service; `toolTimeEntryProblem` refuses Expense Recovery (field `kind`); the `billing-time-entry` narration matches tour version 3.
- Documents: an Expense Recovery line prints as a Cost line under an "Expenses" heading after the services (both invoice options), with "(qty × cost)" when the quantity is not 1; `pnpm documents:css` rewritten.
- Tool calls: `GET /v1/billing/clients/{clientId}` kept at call 1 with a `keeps-tools` entry (the new kind value; hours, rate and amount keep their meaning). **The requester may prefer to raise it to 2.**

## Not done

- Migration 171 is not applied: run it before API 144 is deployed.
- Not deployed; the narration is not recorded.
