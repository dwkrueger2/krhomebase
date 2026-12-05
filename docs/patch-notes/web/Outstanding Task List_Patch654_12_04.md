# Outstanding Task List: Web Patch 654

<small>Version 1.2</small><br>
<small>Updated Dec 4, 2026 11:01pm</small>

**Track:** Web  **Version:** 1.1.5  **Patch:** 654  **Patch date:** 12-04
**Previous list:** `Outstanding Task List_Patch653_12_04.md`
**Same change set:** API patch 103, repository patch 118 (migration 118).

## Completed by this patch

- **Billing Plan invoices (B2; the requester, Dec 4, 2026: "3A is my preferred and default method"):**
  - **The plan form** (`BillingPlanDialog`) has **Divide**: The invoice as a whole (the default for a new plan), Each phase in order, or Each phase in proportion. It counts as a change under the Unsaved Changes Standard.
  - **Bill from plan** (`BillFromPlanDialog`): for Percent and Amount, **Divide** starts at the plan's way.
    - "As a whole" sends `planAmounts`, one line toward the plan. The other two send `planParts`.
    - The amount is never more than the plan has left.
    - The preview's total row shows what the plan has left and what is left after.
    - By line is unchanged.
  - **The invoice editor:**
    - an amount toward a plan as a whole is its own row (`InvoicePlanAmountRows`); it can be changed or removed while the invoice is a draft, and it is saved as `planAmounts`;
    - a part is held to what is left;
    - the total includes it.
  - **The Billing Plans tab:**
    - each plan names its way;
    - the amounts toward the plan as a whole are listed under its lines, each invoice opening it;
    - the next step counts a whole-plan draft.
  - The rules are in `billingPlanDraft.ts`: `billFromPlanWhole`, `billFromPlanAmount`, `planAllotmentOf`, and the proportional choice in `billFromPlanParts`.
  - Print and email use the plan invoice pattern (repository patch 118).
- **Office state (C):**
  - **Preferred Invoice State** (`data-kr-element="invoice-office"`) is fifth in the invoice editor's details row. It offers "Client's office (Kansas)" (sent as null) and each office. It can change only while the invoice is a draft, and it counts as a change.
  - **Client's office** (`ClientOfficeSelect`, `billing-client-office`) is a row above the Billing Overview's register. It offers "By address (Kansas)" and each office, saves at once (`setClientOffice`) and shows as text to a billing reader.
  - **Print** opens with the document's office:
    - the invoice uses its own, else the client's;
    - the statement uses the client's;
    - a receipt uses its invoice's, else the client's.
  - The send dialogs' null now means that office, not the primary one (comments updated).
- **Where the client's office is set (a change from the plan).** It is set in Billing (the Overview), not in the contact editor. The record already carries it, and the contact save has no place for it. The requester is told in the report.
- **Help tours and help** were read again:
  - `bill-from-plan` step 1 now names Divide;
  - `billing-plan-form`'s lines step says the order fills a deposit when the plan divides each phase in order;
  - the billing Help tab's Billing Plans step 3 says a deposit goes toward the plan as a whole;
  - no version was raised.
- Tests: `billingPlans.test.tsx` (as a whole, capped by the plan; in proportion; the defaults; a whole-plan draft as the next step).
- **Posting date for payments (the requester, Dec 4, 2026: "we need to be able to set the date for posting cash, Check, Wire, and other"; ACH and credit card "Fixed by Stripe"):**
  - Post Payment's **Received from** row adds **Posting date** (`payment-posting-date`, `AccountingDatePicker`) for Check, Cash and Wire: today at first, never after today, red with a reason otherwise. It is sent as `receivedDate` (before, today was always sent).
  - Credit card and ACH show **Set by Stripe** (`payment-posting-date-stripe`) in its place.
  - The rules are in `paymentPostingDate.ts`, tested in `paymentPostingDate.test.ts`.
  - The Payment Notes example no longer speaks of a payment posted later than it came in. The billing Help tab's Receive Payment step names the date.
  - KR Homebase has no "Other" payment type; the types are Credit card, ACH, Check, Cash and Wire. An Other type would follow the Check rule.

## Immediate (the requester)

1. Apply migration 118, then deploy with API patch 103 (`pnpm deploy:hotDelay3`).
2. Commit.

## Open (the requester's decisions)

- Raise the version of the three plan tours (so they show again)? Only when the requester says so.
- Not checked in the browser: the new controls were type checked and tested, not opened in the app (`pnpm dev` writes the live database, and migration 118 is not applied yet).
- Dark theme not looked at for the new rows.
