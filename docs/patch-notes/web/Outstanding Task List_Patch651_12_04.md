# Outstanding Task List: Web Patch 651

<small>Version 1.0</small><br>
<small>Updated Dec 4, 2026 1:09pm</small>

**Track:** Web  **Version:** 1.1.5  **Patch:** 651  **Patch date:** 12-04
**Previous list:** `Outstanding Task List_Patch650_12_04.md`
**Same change set:** repository 116, API 101, web 651. Migration 116.

## Completed by this patch

- **Billing Plans tab** (after Invoices; `BillingPlansTab.client.tsx`). Each plan shows its status, its totals (Fee, Billed, Not yet billed, Paid, Owed on its invoices) and its lines with the invoices that billed them. The buttons are **New plan**, **Bill from plan**, **Edit** and **Remove**; Remove asks in `U6ConfirmationDialog` and is greyed while the plan is locked.
- **The plan form** (`BillingPlanDialog.client.tsx`) has matter, title and notes, and lines with order and labels. It follows the Unsaved Changes Standard: Save Changes in orange, "Leave without saving?".
- **Bill from plan** (`BillFromPlanDialog.client.tsx`) bills by Percent of plan fee, Amount, or By line, and creates a draft invoice.
- **The invoice editor** lists plan parts as rows (`InvoicePlanPartRows.client.tsx`). A draft may change a part's amount; a part over what is left is refused.
- **Time & Fees** shows a Plan chip on plan entries; a locked one shows a lock and opens read-only.
- **Print** carries the plan parts and the progress table (`printDocuments.client.ts`).
- Rules in `billingPlanDraft.ts`; tests in `billingPlans.test.tsx`.
- Documents: `apps/web/AGENTS.md` 4.12; help `docs/help-docs/Billing-Plans.md`.

### Checks

- `pnpm check`: passed (type check, and all tests: 943 web tests in 101 files, 1,649 API tests in 63 files).
- **Browser: not looked at.** Migration 116 is not applied, and `pnpm dev` uses the live database, so the tab cannot load yet.

## Immediate (the requester)

1. After migration 116 and the deploy, look at the Billing Plans tab, both dialogs, the invoice editor with parts, and a printed invoice, in light and dark.
2. Help tour for the Billing Plans tab: yes (the requester, Dec 4, 2026), but not until the requester has finished reviewing the dev build and says to start.

## Open

- Carried from patch 650: the tours not yet looked at in the browser; the root `AGENTS.md` does not name trainer stage 6; Report on the cards for Internal Developers follows Dev View's grant.
