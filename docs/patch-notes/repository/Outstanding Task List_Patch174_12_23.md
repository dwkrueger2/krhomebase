# Outstanding Task List: Repository Patch 174

<small>Version 1.0</small><br>
<small>Updated Dec 23, 2026 9:35am</small>

**Track:** Repository  **Version:** 1.2.0  **Patch:** 174  **Patch date:** 12-23
**Previous list:** `Outstanding Task List_Patch173_12_23.md`
**Same change set:** API patch 147 and web patch 716. Migration 174.
**Asked for:** the requester, Dec 23, 2026: "Let's move to stage A7. I ran the requested deploys in the terminal here."; the design is choice (a) of Dec 22, 2026 ("we need to move the work on or off the invoice"): the work stays off invoices (decision D2), and an invoice may leave chosen pieces of it out of what it prints.

## Completed by this patch

- docs/26 stage A7: work left off one invoice. Migration 174 (`docs/Schema_9.0/migrations/Migration_Patch174_12_23_included_work_omitted.sql`) adds `invoice.included_work_omitted_json`, the JSON list of time entry ids the invoice leaves out (null: none); the test database applies it (`apps/api/test/fakes.ts`).
- Contracts: `BillingInvoice.includedWorkOmitted` and `InvoiceBody.includedWorkOmitted` (at most `INCLUDED_WORK_OMITTED_MAX`, 500), and `readIncludedWorkOmitted`, `normalIncludedWorkOmitted`, `includedWorkOmittedJson` in `includedWork.ts`.
- Documents (`packages/documents`): `invoiceReportFromRecord` leaves the omitted work out of the rows, hours and costs it prints, in both invoice options, the plan invoice and the email; all left out prints nothing under the fee; the totals never change. No new class, so `pnpm documents:css` was not needed. Documents AGENTS 2.3.
- Tool calls: `pnpm openapi` and `pnpm tool-calls` rewrote the files; no call number changed (the field is new and optional). The sandbox needed no change.
- docs/26 2.0: status (A1 to A6 deployed, A7 built), A7 as built, test rows. API AGENTS 2.41, web AGENTS 4.77.

## Still open

- **Migration 174** before API 147 (the requester applies it).
- **Deploy:** API and web together (`pnpm deploy:hotDelay3`).
- **The billing record's call number:** the bulk billing entry tool's patch 11 is live (Dec 23, 2026), so raising `GET /v1/billing/clients/{clientId}` to call 2 now waits only on the requester's go-ahead.
- **Record the narration again** (`pnpm narrations:record`), carried from patch 173.
- Not checked in the browser.
