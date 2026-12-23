# Outstanding Task List: Web Patch 716

<small>Version 1.0</small><br>
<small>Updated Dec 23, 2026 9:35am</small>

**Track:** Web  **Version:** 1.1.5  **Patch:** 716  **Patch date:** 12-23
**Previous list:** `Outstanding Task List_Patch715_12_23.md`
**Same change set:** repository patch 174 and API patch 147 (needs API 147).
**Asked for:** the requester, Dec 23, 2026: "Let's move to stage A7. I ran the requested deploys in the terminal here."; the design is choice (a) of Dec 22, 2026 ("we need to move the work on or off the invoice"): the work stays off invoices (decision D2), and an invoice may leave chosen pieces of it out of what it prints.

## Completed by this patch

- The invoice editor's details row has **Work shown** (`invoice-included-work-choose`) when a fee on the invoice has work under it: "Choose work", or "Choose work · 2 left out" with a teal left edge. It opens `InvoiceWorkPicker` (new): each fee with its work, oldest first, a tick per piece (a covered expense shows its cost), Show all, Leave all out, the count shown, Cancel and Done (read only, Close, for a locked or void invoice or a billing reader). Done hands the list back; the editor's Save Changes saves it.
- A fee's Time cell reads "2.5 of 3.9 h work" while some of its work is left out.
- Unsaved Changes Standard: a changed list, and a changed **Client sees work** choice (not counted before), make the invoice dirty.
- `BillingClientPanel` sends `includedWorkOmitted` when the editor gives it; the print reads it from the invoice.
- Helpers in `flatFeeWork.ts`: `invoiceFeeWork`, `shownWorkHours`, `chooseWorkLabel`. Tests in `flatFeeWork.test.tsx`. Web AGENTS 4.77.

## Still open

- No help tour covers the invoice editor; whether Work shown gets one is the requester's choice.
- Record the narration again and the Time & Fees tour question, carried from web patch 715.
- Not checked in the browser. Not deployed.
