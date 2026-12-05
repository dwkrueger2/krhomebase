# Outstanding Task List: Repository Patch 118

<small>Version 1.0</small><br>
<small>Updated Dec 4, 2026 9:20pm</small>

**Track:** Repository  **Version:** 1.2.0  **Patch:** 118  **Patch date:** 12-04
**Previous list:** `Outstanding Task List_Patch117_12_04.md`
**Same change set:** API patch 103, web patch 654. **Database change: migration 118** (apply before API patch 103).

## Completed by this patch

- **Migration 118** (`docs/Schema_8.0/migrations/Migration_Patch118_12_04_plan_invoices_office.sql`; the requester, Dec 4, 2026: "Build both as planned"). It opens with its own `kr_schema_migration` row. Four added columns, no rebuild:
  - `billing_plan.allotment` (`whole`, `in_order`, `proportional`; existing plans read `in_order`);
  - `invoice_line_item.billing_plan_id` (a line that bills a plan as a whole);
  - `client.office_location_id` and `invoice.office_location_id` (a firm profile location id; no foreign key, because the offices live in the settings row `lk_kr_firm_locations_profile`).
- **Billing Plan invoices (B2)** in `packages/documents`:
  - `invoiceData.ts` builds `planInvoice`, which holds:
    - the opening sentences (`PLAN_INVOICE_INTRO`, the requester's exact words);
    - each plan's phases and figures (engagement total, billed on earlier invoices, this invoice, remaining after it);
    - the other lines;
    - a closing note (`PLAN_INVOICE_NOTE`).
  - `planInvoice.tsx` draws it in both invoice options. A plan invoice is itemized as "Other services", and the itemizing is left out when there are no other lines.
  - `invoiceEmail.ts` sends the same pattern in HTML and plain text.
  - The totals are unchanged.
  - The PDF stylesheet was regenerated (`pnpm documents:css`).
  - Tests: `planInvoice.test.tsx`. `planProgress.test.tsx` now expects the plan invoice in place of the progress table.

## Immediate (the requester)

1. Apply migration 118 (the commands are in the file's header and in the deploy steps of this change), then deploy API patch 103 and web patch 654 together (`pnpm deploy:hotDelay3`).
2. Commit.

## Open

- **Posting date for payments (the requester, Dec 4, 2026; not built).** Posted Cash, Check, Wire and Other payments need a posting date that can be set. ACH and credit card dates depend on the Stripe response. The requester wrote that ACH and CC "should be adjustable", which most likely means they should **not** be. This needs to be confirmed before it is built. Listed in API patch 103 and web patch 654 too.
- The documents package guide (`packages/documents/AGENTS.md`) describes the plan invoice. The Billing plan progress table (`planProgress.tsx`) is no longer drawn on an invoice; it stays in the data (`planProgress`) and may be removed later.
