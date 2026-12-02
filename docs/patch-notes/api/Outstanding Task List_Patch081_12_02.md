# Outstanding Task List: API Patch 81

<small>Version 1.0</small><br>
<small>Updated Dec 2, 2026 4:32pm</small>

**Track:** API (`apps/api/package.json`)
**Version:** 1.2.0  **Patch:** 81  **Patch date:** 12-02
**Previous list:** `Outstanding Task List_Patch080_12_02.md`
**Same change set:** web patch 628 and repository patch 96. Branch `impeccable-11-09`. Migration 096.

## Completed by this patch

- **Bill to:** `billTo` on matters and invoices, `payerName` on payments, `linkScope` on pay links. Rules: `apps/api/AGENTS.md`, Billing and Pay links. `openapi/openapi.json` rewritten.
- The invoice, receipt and refund email lookups name the payer (`billTo`).
- Tests: `features/billing/billTo.test.ts`, `features/pay-links/payPage.test.ts`.

## Immediate (the requester)

- Migration 096 and `pnpm deploy:pay` first, then deploy with web patch 628. Billing does not open without the migration.

## Limits

- The client's Statement of Account still lists the bill ("billed to <name>").
- An outside tool that may read billing now also reads `billTo` (name, address, email).

## Later

- A **Suggest** button inside the billing area's time entry dialog.
- More instruction files (`AI_INSTRUCTION_NAMES`) for later purposes.
