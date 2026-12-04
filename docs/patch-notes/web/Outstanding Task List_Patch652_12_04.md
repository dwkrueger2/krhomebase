# Outstanding Task List: Web Patch 652

<small>Version 1.0</small><br>
<small>Updated Dec 4, 2026 3:00pm</small>

**Track:** Web  **Version:** 1.1.5  **Patch:** 652  **Patch date:** 12-04
**Previous list:** `Outstanding Task List_Patch651_12_04.md`
**Same change set:** web only. Repository and API unchanged. No database change.

## Completed by this patch

- **The Billing Plans tab is easier to follow** (the requester, Dec 4, 2026: "It's not intuitive to me"):
  - **How a billing plan works** at the top of the tab: Enter the work, Make the plan, Bill a part, Lock and collect.
  - **Each plan's next step** (`planNextStep` in `billingPlanDraft.ts`), with the button that does it:
    - a draft invoice: **Open draft #N** (lock it first: payments go only to locked invoices);
    - nothing billed, or paid with work left: **Bill from plan**;
    - money owed: **Go to Payments**;
    - all billed and paid: done.
  - Clearer hover text on New plan, Edit and the invoice editor's Plan chip (it names the plan).
  - Bill from plan, **By line** with nothing typed yet, says "Type the amount to bill on at least one line." instead of "Nothing is left to bill"; its note now says to lock the draft before posting a payment.
- **Three help tours** (the requester: "Build the tours"), in `features/billing/trainer/`, run by `useBillingTour.client.tsx`:
  - `billing-plans` (flag in "How a billing plan works"): the steps; New plan; the empty list; next step; totals; lines; buttons.
  - `billing-plan-form` (flag beside the form's title; opens first): matter, title and notes; Add; labels and order; Save Changes.
  - `bill-from-plan` (flag beside the window's title; opens first): how much; amount and date; preview; Create draft invoice.
  - Registered in `app/trainerTours.ts` and named in the trainer's Impeccable brief (1.3).
  - The plan windows moved from z 950 to z 890, so the tour (900) draws over them; still above the record panel (880).
- **The billing Help tab** (the requester likes its style): a second workflow in the same cards, "Billing a Flat Fee in Parts: Billing Plans", with four new drawings, and definitions of Locked invoice, Billing plan, Plan line and Plan discount. Steps 3 and 4 of the first workflow now say to lock the invoice before a payment.
- Documents:
  - `docs/16_Billing_Plans_Plan.md` 1.1;
  - `docs/help-docs/Billing-Plans.md`;
  - `docs/15_Trainer_Help_Tours_Plan.md` 1.5 (section 10, rows 5 to 5b);
  - `apps/web/AGENTS.md` 4.13.

### Checks

- `pnpm check`: passed (type check, and all tests: 952 web tests in 101 files).
- **Browser (1400 by 900 and the pane's own size, light theme), client 306:**
  - the tab with its four steps and a plan's next step (Go to Payments);
  - the tab tour to its summary;
  - the Bill from plan tour to its summary;
  - the plan form tour (3 steps on a locked plan);
  - the Help tab.

  Nothing was saved. Playing the three tours marked them seen for the requester's own account.
- Dark theme not looked at.

## Immediate (the requester)

1. Look at the three tours in dark.
2. Commit, then deploy (web only).

## Open

- A tour's summary offers **Next tour: Finding your way around** when the main overview is not seen yet: the framework offers any unseen tour on screen when a tour names none.
- Carried from patch 651: the tours of patch 650 not yet looked at in dark; the root `AGENTS.md` does not name trainer stage 6.
