# Outstanding Task List: API Patch 104

<small>Version 1.0</small><br>
<small>Updated Dec 4, 2026 11:48pm</small>

**Track:** API  **Version:** 1.2.0  **Patch:** 104  **Patch date:** 12-04
**Previous list:** `Outstanding Task List_Patch103_12_04.md`
**Same change set:** repository patch 119, web patch 656. Needs migration 118 first, as API patch 103 does.

## Completed by this patch

- **Invoice terms in the emailed and PDF invoice** (repository patch 119): the API renders `packages/documents`, so its invoices now say "Due upon receipt" or "Net 30" from the invoice's dates instead of always "Net 30".
- No route changed. Saving an invoice without a due date already made it due on the invoice date, which is "Due upon receipt".

## Immediate (the requester)

1. Apply migration 118, then deploy with web patch 656 (`pnpm deploy:hotDelay3`).
2. Commit.

## Open

- None for this patch.
