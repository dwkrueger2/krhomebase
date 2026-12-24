# Billing Plans: Progress Billing of Flat Fees

<small>Version 1.2</small><br>
<small>Updated Dec 7, 2026 2:11am</small>

**Status:** built and deployed Dec 4, 2026 (repository patch 116, API patch 101, web patch 651, migration 116 applied). Web patch 652 made the tab easier to follow (the four steps, each plan's next step), added the three help tours and the Billing Plans part of the billing Help tab. Trust is not part of plans yet.

## 1. The need (the requester, Dec 4, 2026)

A client signs one engagement for several pieces of work, pays part as a deposit, and the rest is billed as each piece is finished. The requester's story:

| Line | Work | Fee |
|---|---|---|
| Phase I - Exhibit A | Estate plan | $4,500 |
| Phase II - Exhibit B | LLC agreements | $1,500 |
| Phase III - Exhibit C | New LLC | $1,850 |
| | Discount (on the invoice) | -$500 |
| | **Engagement** | **$7,350** |

The client pays half, $3,675, at signing. Later invoices bill $825 (Point A: the rest of Phase I), $1,000 (Point B: part of Phase II) and $1,850 (Point C: Phase III).

What must hold: the register, the Statement of Account and the WorkStream reports stay as they are; what is owed and paid is clear to the client and to staff; each line has its own allotment; the billable entry stays whole, and the invoice tracks the parts.

## 2. Decisions (the requester, Dec 4, 2026)

1. **One engagement matter**; the phases are plan lines, not separate matters.
2. **A deposit fills the lines in order** (Phase I first). "By line" overrides it.
3. **The discount stays on the invoice** (its Write Off), never on a plan line. The requester's words: adding discounts to projects is a complexity not wanted when invoice discounts already exist.
4. **No "paid" figure per line.** Paid is per invoice and per plan (the invoices that bill it).
5. **Ordinary entries are allowed on a plan invoice** (an invoice may bill a part and some hourly work).
6. **Entries lock when the first part is billed**, a draft invoice included. Voiding every invoice that bills the plan unlocks it.
7. **Help tour:** yes (the requester, Dec 4, 2026). Built in web patch 652: the tab, the plan form and Bill from plan, each with its tour flag.

**Note on discounts.** An invoice holds **one** Write Off amount (`invoice.discount_amount`), not several discount lines. A plan invoice uses it as its discount like any invoice. Several discount lines per invoice would be a separate change.

## 3. How it is kept

- **Each piece of work is one flat-fee time entry**, entered whole in Time & Fees (Phase I, $4,500).
- **A plan** (`billing_plan`: client, matter, title, staff notes) lists those entries as **lines** (`billing_plan_line`: the entry, a label, an order). An entry is on one plan at most.
- **An invoice bills part of a line** (`InvoiceBody.planParts`: line and amount). Its line item for that entry carries the part's amount, so the invoice total, the register posting and payments are exactly as for any invoice.
- **What a line has billed is never stored**: it is the sum of its visible line items on invoices that are not void. Voiding or changing an invoice gives its part back by itself. A line is never billed past its fee.
- **The entry is marked Billed only when its line is fully billed.** Until then it stays on no invoice (`invoice_id` empty) and is never offered as an open entry.
- **Status** (worked out): Draft (nothing billed), Active (part billed), Completed (every line fully billed).
- **Locked** once any part is billed: the plan's entries cannot change or be deleted, lines cannot be added or removed; title, notes, labels and order may change.

With the story: invoice 1 bills $3,675 of Phase I (half of $7,350 after the discount is the requester's figure; "Percent of plan fee" at 50% gives $3,925 of the $7,850 fee, so the deposit is typed as an Amount, or the discount is taken on the deposit invoice as its Write Off). Invoice 2 bills $825 of Phase I and $1,000 of Phase II; invoice 3 bills $500 of Phase II and $1,850 of Phase III, with the $500 discount as its Write Off.

## 4. Where it lives

| Part | Files |
|---|---|
| Migration | `docs/Schema_9.0/migrations/Migration_Patch116_12_04_billing_plan.sql` |
| Shapes, arithmetic | `packages/contracts/src/billingPlans.ts` (`allotPlanAmount`, `planPercentAmount`) |
| API | `apps/api/src/features/billing/billingPlans.ts`, `rules.ts`, `queries.ts`, `routes.ts` (`/v1/billing/clients/{clientId}/billing-plans`) |
| Printed and emailed invoice | `packages/documents/src/invoiceData.ts`, `planProgress.tsx`, `invoiceEmail.ts` |
| Screens | `apps/web/features/billing/components/BillingPlansTab.client.tsx`, `BillingPlanDialog.client.tsx`, `BillFromPlanDialog.client.tsx`, `InvoicePlanPartRows.client.tsx`; rules `billingPlanDraft.ts` |
| Help | `docs/help-docs/02_Billing-Plans.md` |

## 5. What the client sees

The invoice lists each part as a flat-fee line of the part's amount and, under the totals, a **Billing plan** table: every line with its fee, billed before, this invoice and not yet billed, and the sentence that what is not yet billed is not part of the balance due. The email carries the same table. The Statement of Account is unchanged: it shows invoices and payments, as before.

## 6. Not done yet

- Trust deposits against a plan.
- Several discount lines on one invoice.
- Outside tools cannot read or write plans (the routes are closed to tools; the record's `billingPlans` is an optional field of a call open to tools, see the API task list).
