# Outstanding Task List: API Patch 103

<small>Version 1.2</small><br>
<small>Updated Dec 4, 2026 11:01pm</small>

**Track:** API  **Version:** 1.2.0  **Patch:** 103  **Patch date:** 12-04
**Previous list:** `Outstanding Task List_Patch102_12_04.md`
**Same change set:** web patch 654, repository patch 118. **Needs migration 118 first**: the Billing record reads its four columns.

## Completed by this patch

- **Billing Plan invoices (B2; the requester, Dec 4, 2026: "3A is my preferred and default method"):**
  - **A plan's way of dividing an amount** (`allotment`):
    - `whole` is the default for a new plan;
    - `in_order` is what existing plans keep;
    - `proportional` is the third choice.
    - Create defaults to `whole`; a save keeps the saved value (`billingPlans.ts`).
  - **Billing a plan as a whole.** An invoice may bill an amount toward a plan as a whole (`InvoiceBody.planAmounts`). It is saved as a line with no time entry, carrying `billing_plan_id` and the words `Billing plan: <title>`, first in order.
  - **What a plan has billed** = its line parts plus these lines, on invoices that are not void. Plan remaining = fee − billed.
  - **The cap.** One cap covers every plan an invoice touches: parts plus amount. Errors: `VALIDATION_INVOICE_PLAN_AMOUNT_OVER`, a duplicate or unknown plan, or a plan of another matter.
  - **Completing a plan.** When a whole amount completes the plan, the plan's entries are marked Billed on that invoice. A smaller save or a void releases them.
  - **Deleting a plan** releases its whole lines first.
- **What the record carries now:**
  - each invoice's `planAmounts` (fee, billed before, remaining after);
  - each plan's `allotment` and `wholeParts`;
  - the firm's `offices` (id, label, state, primary).
- **Office state (C):**
  - **The rules** (`office.ts`, pure) choose the office for a document in this order:
    1. the invoice's own office;
    2. the client's chosen office;
    3. the office in the state of the client's billing (or main) address;
    4. the primary office.
  - **Changing the office:**
    - `InvoiceBody.officeId`: left out keeps the saved office; null follows the client; an unknown id is refused with `VALIDATION_OFFICE_UNKNOWN`.
    - New route `PATCH /v1/billing/clients/{clientId}/office` (write roles, audit `client`).
  - **What the record carries:**
    - the client's `officeId`, `defaultOfficeId` and `addressState`;
    - each invoice's `officeId` and `letterheadOfficeId`.
  - **Emailed documents** use the chosen office when the dialog sends none:
    - the invoice uses its own office;
    - the statement uses the client's office;
    - the receipt and the refund notice use the office of the payment's invoice, else the client's.
- **Posting date for payments (the requester, Dec 4, 2026; ACH and credit card "Fixed by Stripe"):**
  - `paymentPostingDate` (`rules.ts`, pure) decides the day a payment is posted. Check, Cash and Wire use the `receivedDate` sent, never after today in Chicago (`VALIDATION_PAYMENT_DATE_FUTURE`; a date that does not exist: `VALIDATION_PAYMENT_DATE_INVALID`).
  - A card payment through Stripe is posted on the day Stripe took the money: `VerifiedCardIntent.paidAt`, read from the charge's `created` (else the intent's). The date sent is ignored. Pay links already used Stripe's time.
  - The register credit and the payment applications follow the posting date, as they followed `receivedDate` before.
  - `PaymentBody.receivedDate` says so (no shape change); the payment route lists the two refusals. The route is not open to tools, so `tool-calls.json` did not change.
  - Tests: `paymentDate.test.ts`; `cardPayments.test.ts` checks a card payment is posted on Stripe's day.
- `pnpm openapi` and `pnpm tool-calls` were run (`tool-calls.json`: new optional record fields only; no call number raised).
- Tests: `planInvoices.test.ts` (the whole-plan story, the refusals, completion and release, void, delete after void, allotment kept, the proportional rule, office resolution); `billing.test.ts` follows the new client fields.

## Immediate (the requester)

1. Apply migration 118 **before** this API is deployed (the live API ignores the columns; `pnpm dev` uses the live database too).
2. Deploy with web patch 654 (`pnpm deploy:hotDelay3`).

## Open

- The proportional rule rounds down and hands out the spare cents by the largest remainder (`proportionalPlanAmount`); a plan whose phases have nothing left bills nothing.
