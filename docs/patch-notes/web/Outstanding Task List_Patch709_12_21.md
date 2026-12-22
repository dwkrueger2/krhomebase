# Outstanding Task List: Web Patch 709

<small>Version 1.0</small><br>
<small>Updated Dec 21, 2026 10:56pm</small>

**Track:** Web  **Version:** 1.1.5  **Patch:** 709  **Patch date:** 12-21
**Previous list:** `Outstanding Task List_Patch708_12_14.md`
**Same change set:** repository patch 169 (migration 169) and API patch 141.
**Asked for:** the requester, Dec 21, 2026: "go ahead and bring stage A to go ahead and implement that." (stage A1 of `docs/26_Flat_Fee_Work_Plan.md`), and in the same turn: "separate the financial reporting sections of document 26 ... so that the financial reporting sits in its own document. And flat fee work will be in this and in 26."

## Completed by this patch

- **The entry dialog** (`EditTimeAndFeeDialog`):
  - Entry type adds **Flat Fee Work** when the dialog is given the client's entries (`flatFees`). Time & Fees, the invoice editor, Entry Context's billing entry and the timers pass them.
  - A **Fee** list takes the place of Track Time: the matter's flat fees, newest first, each named by BCID, date, words and amount. A matter with no flat fee says so, and Save waits.
  - The rate is labeled "Value (not billed)". The amount is 0.00, with the value beside it, and the Billing status reads "Included in the fee".
  - Changing the matter moves the work to that matter's newest fee.
  - Track Time (internal) shows only on a flat fee saved with tracked time (decision D5).
- **Time & Fees:**
  - A work row shows a dashed **Flat Fee Work** chip, with the fee in its tip, and its rate muted.
  - A fee with work under it shows "3.8 h work".
- The invoice editor's open entries and Add Open Time & Fees never offer Flat Fee Work.
- Every save sends `includedIn` for a Time entry (null for ordinary time) and none for a flat fee: `BillingClientPanel` and `newTimeEntryBody`.
- The rules are in `features/billing/flatFeeWork.ts`. Tests: `flatFeeWork.test.tsx` (11 tests).
- `apps/web/AGENTS.md` 4.70: Billing has a Flat Fee Work entry.

## Not done

- Not deployed, and not tried in the browser. `pnpm dev` writes the live database, and migration 169 is not applied there.
- **+ Work** on a fee's row moved to stage A3: a Time & Fees row is one button and cannot hold a second. Until then, use Add billing entry, then Flat Fee Work.
- The Fee list does not name billing plan phases by their label (planned for A2).
- The Billing status filter counts Flat Fee Work under Not Billable, its stored status.
- Moving or copying work to another matter is refused by the API unless that matter's fee is chosen first.
- Help tours: no Billing tour teaches the entry dialog's Entry type, so none needed a change.
