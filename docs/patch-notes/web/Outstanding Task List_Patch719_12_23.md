# Outstanding Task List: Web Patch 719

<small>Version 1.0</small><br>
<small>Updated Dec 23, 2026 7:13pm</small>

**Track:** Web  **Version:** 1.1.5  **Patch:** 719  **Patch date:** 12-23
**Previous list:** `Outstanding Task List_Patch718_12_23.md`
**Same change set:** repository patch 179 and API patch 151 (needs API 151). No migration.
**Asked for:** the requester, Dec 23, 2026: "Build "No Charge" and "Pro Bono" time entries", stage 2; then "don't deploy at each stage. Give me the deployments at stage 5. If you need a deployment first, such as an API give me that."

## Stages

1. API: contracts, rules, queries, tool sandbox, openapi. **Done (API patch 150).**
2. Billing screens and invoices. **Done (this change set).**
3. Bulk billing entry tool: the kinds "No Charge" and "Pro Bono" with real hours, the GPT rules, the JSON format, the checks and the examples.
4. Correcting entries saved the old way, with the requester's review. Needs the API and web live first.
5. Deployments, all together.

## Completed by this patch

- `EditTimeAndFeeDialog`: Entry type **No Charge** and **Pro Bono**; the value beside 0.00, the reason in the title, Save waits for hours above 0, the Billing status stays a choice. Changing back to Time leaves the entry unchanged.
- Every save sends `noChargeReason` (`BillingClientPanel`, `newTimeEntryBody`, the dialog), null for any other entry.
- `NoChargeChip` before the description in Time & Fees, Add Open Time & Fees, the invoice editor and Move under a fee. The invoice editor's provider summary reads "Time (2.5 hr, 1.5 not billed)".
- Print view: the hours and "No charge" or "Pro bono", never the standard rate (`packages/documents`).
- Help tour `billing-time-entry` version 5 and its narration (contracts `narrations/billing.ts`).
- Tests: `noCharge.test.tsx`. Web AGENTS 4.78.
- Checked in a browser on a temporary page with made-up entries (Time & Fees, the dialog, Add Open Time & Fees, both invoice options); nothing was saved to the database.

## Still open

- **Record the narration again** after the deploy: `pnpm narrations:record` (the `billing-time-entry` words changed).
- Not checked signed in to KR Homebase; the invoice editor, Move under a fee and the email are checked only by tests.
- Carried: a help tour for Time & Fees (web patch 714, the requester's answer); the Details dialog of a tool on kit 1.5.0 (web patch 718).
- Not deployed (stage 5).
