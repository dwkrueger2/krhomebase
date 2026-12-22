# Outstanding Task List: API Patch 141

<small>Version 1.1</small><br>
<small>Updated Dec 21, 2026 11:16pm</small>

**Track:** API  **Version:** 1.2.0  **Patch:** 141  **Patch date:** 12-21
**Previous list:** `Outstanding Task List_Patch140_12_14.md`
**Same change set:** repository patch 169 (migration 169) and web patch 709.
**Asked for:** the requester, Dec 21, 2026: "go ahead and bring stage A to go ahead and implement that." (stage A1 of `docs/26_Flat_Fee_Work_Plan.md`), and in the same turn: "separate the financial reporting sections of document 26 ... so that the financial reporting sits in its own document. And flat fee work will be in this and in 26."

## Completed by this patch

- **Flat Fee Work (docs/26 stage A1).** The time entry `POST` and `PATCH` take `includedIn`, the id of a flat fee on the same matter. Such an entry is saved at amount 0 with its hours and standard rate kept (`billing_mode` `no_charge`, `billing_status` `not_billable`, `included_in_flat_fee` 1, `included_in_entry_id` the fee).
- On `PATCH`, `includedIn` left out keeps the fee for a Time entry, and null makes the entry ordinary time.
- New refusals:
  - `VALIDATION_INCLUDED_FEE_NOT_FOUND` (422): the fee is missing, not a flat fee, or on another matter.
  - `VALIDATION_INCLUDED_ENTRY_INVALID` (422): a flat fee given a fee, or work with no hours.
  - `VALIDATION_INCLUDED_ENTRY_AMOUNT` (422): an amount other than 0.00.
  - `VALIDATION_FEE_HAS_WORK` (409): deleting a fee with work under it, turning it into Time, or moving it to another matter.
  - `VALIDATION_INVOICE_ENTRY_INCLUDED` (422): putting work on an invoice (invoice create and save).
- Work may still be added after its fee is billed.
- The billing record carries each entry's `includedIn`, and each fee's `includedHours` and `includedValue`.
- The WorkStream entry's time entry amounts read 0 for Flat Fee Work.
- Outside tools: `includedIn` is refused (contracts `toolTimeEntryProblem`, shared with the sandbox) until stage A4. `pnpm openapi` and `pnpm tool-calls` were run; the call numbers stay the same, because the field is new and optional and a tool sending it is refused.
- The test database applies migration 169 (`test/fakes.ts`).
- Tests: `src/features/billing/flatFeeWork.test.ts` (8 tests).
- `apps/api/AGENTS.md` 2.36: Billing has a Flat Fee Work entry.

## Not done

- Not deployed. Migrations 166 and 169 are applied and checked (Dec 21, 2026).
- Not tried against the live database.
