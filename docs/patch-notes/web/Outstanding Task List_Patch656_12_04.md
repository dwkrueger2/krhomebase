# Outstanding Task List: Web Patch 656

<small>Version 1.0</small><br>
<small>Updated Dec 4, 2026 11:48pm</small>

**Track:** Web  **Version:** 1.1.5  **Patch:** 656  **Patch date:** 12-04
**Previous list:** `Outstanding Task List_Patch655_12_04.md`
**Same change set:** repository patch 119, API patch 104.

## Completed by this patch

- **Invoice terms** (the requester, Dec 4, 2026):
  - The invoice editor's details row has **Terms** (`invoice-terms`) beside Invoice date: **Due upon receipt** or **Net 30**. It sets the due date from the invoice date (`invoiceDueDateFor` in contracts). Changing the invoice date keeps the chosen terms.
  - An older invoice with another gap shows "Net n (as saved)" until a term is chosen. Locked or read-only invoices cannot change the terms.
  - A changed due date counts as a change (Unsaved Changes Standard).
  - **New Invoice** starts due upon receipt (it was 30 days). Bill from plan already sent no due date, which the API makes the invoice date.
  - Print uses the same terms (repository patch 119).
- The editor's details row is now six columns.

## Immediate (the requester)

1. Deploy with API patch 104 after migration 118 (`pnpm deploy:hotDelay3`).
2. Commit.

## Open

- The Invoices tab list shows the due date but not the terms. Add a Terms or Office column only if the requester asks.
- Not checked in the browser (migration 118 is not applied to the live database yet).
- The help tours were read again: none names the due date or the terms, so none changed.
