# Outstanding Task List: API Patch 147

<small>Version 1.0</small><br>
<small>Updated Dec 23, 2026 9:35am</small>

**Track:** API  **Version:** 1.2.0  **Patch:** 147  **Patch date:** 12-23
**Previous list:** `Outstanding Task List_Patch146_12_23.md`
**Same change set:** repository patch 174 and web patch 716. Needs migration 174 first.
**Asked for:** the requester, Dec 23, 2026: "Let's move to stage A7. I ran the requested deploys in the terminal here."; the design is choice (a) of Dec 22, 2026 ("we need to move the work on or off the invoice"): the work stays off invoices (decision D2), and an invoice may leave chosen pieces of it out of what it prints.

## Completed by this patch

- Invoice create and save take `includedWorkOmitted`: left out on create, none; left out on a save, the saved list stays; empty, none. Each id must be Flat Fee Work or a covered expense (`included_in_entry_id` set) of the invoice's matter, else 422 `VALIDATION_INCLUDED_WORK_UNKNOWN` (`checkedIncludedWorkOmitted` in `rules.ts`, on both invoice routes' `errors`). Stored once each and sorted (`queries.ts`: `insertInvoice` ?17, `updateInvoiceDraft` ?15, a draft only). The work itself never changes.
- The record's invoices carry `includedWorkOmitted` when the list is not empty, so the PDF and the email (billing documents) print what the invoice shows.
- Audit: `includedWorkOmitted` on the invoice's `CREATE` row when given, and on `UPDATE` when it changed.
- Tests: `flatFeeWork.test.ts`, "Work left off one invoice (stage A7, migration 174)".
- `openapi.json` and `tool-calls.json` rewritten; call numbers unchanged. API AGENTS 2.41.

## Still open

- Migration 174 before this API is deployed.
- The billing record's call number (see repository patch 174).
