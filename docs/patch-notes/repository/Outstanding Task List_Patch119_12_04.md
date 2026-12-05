# Outstanding Task List: Repository Patch 119

<small>Version 1.0</small><br>
<small>Updated Dec 4, 2026 11:48pm</small>

**Track:** Repository  **Version:** 1.2.0  **Patch:** 119  **Patch date:** 12-04
**Previous list:** `Outstanding Task List_Patch118_12_04.md`
**Same change set:** API patch 104, web patch 656. No database change.

## Completed by this patch

- **Invoice terms** (the requester, Dec 4, 2026: "Invoice options should include Term Net 30 and Due upon Receipt. Default should be due on receipt."):
  - `packages/contracts/src/invoiceTerms.ts` (new): **Due upon receipt** (the due date is the invoice date; the default for a new invoice) and **Net 30**. The terms are read from the gap between the invoice date and the due date (`invoiceTermsOf`, `invoiceTermsLabel`, `invoiceDueDateFor`), so no column is added. An older invoice with another gap reads "Net n". With no due date, the old printed "Net 30" stays.
  - `packages/documents`: the invoice's Terms are no longer always "Net 30". Option 2 now shows a Terms row under Due. The email (HTML and plain text) already printed the terms and now prints the real ones. The PDF stylesheet was regenerated.
  - Tests: `invoiceTerms.test.ts`; `documents.test.ts` checks "Due upon receipt".

## Immediate (the requester)

1. Apply migration 118, then deploy API patch 104 and web patch 656 together (`pnpm deploy:hotDelay3`).
2. Commit.

## Open

- None for this patch.
