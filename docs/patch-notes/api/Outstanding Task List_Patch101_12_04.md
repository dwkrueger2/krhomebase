# Outstanding Task List: API Patch 101

<small>Version 1.0</small><br>
<small>Updated Dec 4, 2026 1:09pm</small>

**Track:** API  **Version:** 1.2.0  **Patch:** 101  **Patch date:** 12-04
**Previous list:** `Outstanding Task List_Patch100_12_04.md`
**Same change set:** repository 116, API 101, web 651. Migration 116.

## Completed by this patch

- **Billing plans** (`docs/16_Billing_Plans_Plan.md`):
  - routes `GET` and `POST /v1/billing/clients/{clientId}/billing-plans`, and `PUT` and `DELETE .../billing-plans/{planId}`;
  - `features/billing/billingPlans.ts` (the arithmetic and the checks), `queries.ts` and `rules.ts`. Audit rows go in the same batch.
- **The invoice body takes `planParts`** (line and amount). A part's line item carries the part's amount. A line is never billed past its fee. The entry is marked Billed only when its line is fully billed.
- **What a line has billed is worked out**, never stored: visible line items on invoices that are not void.
- **Locks.** A plan locks at its first billed part, a draft included. A locked plan's entries refuse changes and deletes.
- **The billing record** returns `billingPlans`, `timeEntries[].plan` and `invoices[].planParts`. The emailed invoice carries the progress table (`billing-documents/rules.ts`).
- Tests: `features/billing/billingPlans.test.ts`; `test/fakes.ts` (`BILLING_PLAN_MIGRATION`).
- `openapi.json` and `tool-calls.json` rewritten. Call 1 (the billing record) gains optional fields and the tables `billing_plan` and `billing_plan_line`; no call number changed, and the tool check refused nothing.

## Open

- **Deploy only after migration 116:** the billing record reads `billing_plan` and `billing_plan_line` with no fallback.
- The plan routes are not open to outside tools.
