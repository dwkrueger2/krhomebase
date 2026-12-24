# Flat Fee Work: Plan

<small>Version 2.2</small><br>
<small>Updated Dec 23, 2026 10:04pm</small>

**Asked for:** the requester, Dec 21, 2026: "I like the concept of marking time under work part of flat fee. I think we should also allow that for expenses. It is better for us to do better in tracking internal time on projects. We will need to consider the bulk billing entry tool as well since we are changing how items can be classified. ... But I need to do some bulk billing of flat fee work and need to record time."

**Split (version 1.1, the requester, Dec 21, 2026):** "separate the financial reporting sections ... so that the financial reporting sits in its own document. And flat fee work will be in this and in 26." The financial reports are now `docs/27_Financial_Reports_Plan.md`; this file was `docs/26_Flat_Fee_Work_And_Financial_Reports_Plan.md`.

**Status:** stage A1 is built (the requester, Dec 21, 2026: "go ahead and bring stage A to go ahead and implement that"; repository patch 169, API patch 141, web patch 709, migration 169), with the recommended answers of section 7. Stage A2 is built (the requester, Dec 21, 2026: "Let's move to the next stage of this project"; repository patch 170, API patch 142, web patch 710, migration 170). Stages A3 and A4 are built (the requester, Dec 22, 2026: "continue on with A3-A6"; repository patch 172, API patch 145, web patch 714, bulk billing entry tool patch 10; no migration). Stages A5 and A6 are built (the requester, Dec 23, 2026: "use your recommendation to Use Expense Recovery", decision D7; repository patch 173, API patch 146, web patch 715, bulk billing entry tool patch 11; no migration). A1 to A6 are deployed (the requester, Dec 23, 2026: the API and web of patch 173, the sandbox, and the bulk billing entry tool's patch 11, sandbox and live). Stage A7 is built (the requester, Dec 23, 2026: "Let's move to stage A7"; repository patch 174, API patch 147, web patch 716, migration 174), not deployed. The billing record's call number is raised to 2 (the requester, Dec 23, 2026: "Raise it now", then "Release kit 1.4.1"; repository patch 175, API patch 148, tool kit 1.4.1 patch 13, bulk billing entry tool patch 12): a `stops-tools` entry, and the tool lists call 2 on the new kit. Not deployed.

## Headline

1. A time entry (and, from stage A5, an expense) may be marked **Flat Fee Work**: work included in a flat fee. It is always $0.00, it keeps the person's hours and standard rate, and it points at the flat fee it belongs to.
2. The invoice can show it to the client (hours and descriptions, or a total), or hide it (stage A2). The bulk billing entry tool learns the new kind (stage A4).
3. **Until stage A4 reaches the tool** (section 3): bulk-enter flat-fee work as Time at rate 0, amount 0, Not Billable, with the fee named in the description. Stage A3 moves those entries under their fee.

## Contents

1. [Where things stand](#1-where-things-stand)
2. [Work under a flat fee](#2-work-under-a-flat-fee)
3. [Recording flat-fee time before the tool knows the kind](#3-recording-flat-fee-time-before-the-tool-knows-the-kind)
4. [Stages](#4-stages)
5. [Tests](#5-tests)
6. [What the reports need from this](#6-what-the-reports-need-from-this)
7. [Decisions for the requester](#7-decisions-for-the-requester)

## 1. Where things stand

Checked against the code on Dec 21, 2026.

| What | Today | Where |
|---|---|---|
| Entry kinds | `Time` and `Flat Fee Service` only. | `packages/contracts/src/billing.ts` (`BillingEntryKind`) |
| Hours on a flat fee | One lump of hours on the fee entry itself, with **Track Time (internal)** ticked (`billing_mode` `flat_fee_tracked`, rate 0). Untracked: hours set to 0 (`flat_fee_billable`). | `EditTimeAndFeeDialog.client.tsx`, `apps/api/src/features/billing/rules.ts` (`projectTimeEntry`) |
| Flat fee on the invoice | One line, quantity 1 at its amount. Hours and rate are never printed for a Flat Fee line, on paper, in the PDF or in the email. | `rules.ts` (invoice lines), `packages/documents/src/invoiceData.ts` |
| Billing plans | One flat-fee entry per phase, billed in parts; the client sees fees, not hours. | `docs/16_Billing_Plans_Plan.md`, `billingPlans.ts` |
| Expenses | **Not built.** The table `expense_entry` exists (Schema 9.0) and no code reads or writes it. Invoice line type `expense` and ledger buckets `expense_paid`, `expense_recovery` exist unused. | `docs/Schema_9.0` |
| Unused columns meant for this | `time_entry.included_in_flat_fee`, `flat_fee_component_id` (to `matter_fee_component`), `display_on_invoice`; `matter_billing_profile.default_invoice_visibility` (`show_billable`, `show_all_time`, `hide_flat_fee_time`, `manual`); billing mode `no_charge`. Never written. | `schema_d1_v9_0.sql` |
| Bulk billing entry tool | Sends `Time` or `Flat Fee Service`; `internalTimeTracked` only on a flat fee; a Time entry's amount must be hours × rate. | `standalone-sdk-tools/bulk-billing-entry/src/lib/format.ts`, contracts `toolBilling.ts` |

## 2. Work under a flat fee

### 2.1 The idea

The fee is billed once, as today. The work done for it is recorded as ordinary dated entries (who, when, what, how long) that are **included** in that fee. They never add to a bill. They let the firm see what a flat fee really cost, and, when the matter says so, let the client see the work behind the fee.

### 2.2 What an included entry is

| Field | Rule |
|---|---|
| Kind (wire) | `Time`, with `includedIn` set. Shown as **Flat Fee Work**. (Keeping `kind` as `Time` leaves every tool that reads billing unaffected.) |
| `includedIn` | The flat-fee entry it belongs to (its id; the screens show its BCID and description). Must be a `Flat Fee Service` entry of the **same matter** and of this client. |
| Hours | Above 0, as for Time. |
| Rate | The person's standard rate, kept as the **value** of the work (for the reports). Never billed. |
| Amount | Always 0.00. The API stores 0; a body sending anything else is refused (`VALIDATION_INCLUDED_ENTRY_AMOUNT`). |
| Billing status | Stored as Not Billable; the screens show the fee's own state (the fee is what is billed). Never on an invoice: attaching one is refused (`VALIDATION_INVOICE_ENTRY_INCLUDED`). Stage A1 refinement: the plan first said the status follows the fee (Billed when the fee is billed); working it out from the fee on read gives the same answer with no second place to keep in step. |
| Database | `time_entry.included_in_flat_fee = 1`, `billing_mode = 'no_charge'`, new column `included_in_entry_id` (foreign key to `time_entry(id)`). `billing_mode` already allows `no_charge`, so the CHECK rule needs no table rebuild. |

`entryAmount` (`rules.ts`) returns 0 for an included entry whatever its hours and rate: before, `no_charge` would fall back to hours × rate.

A fee with work under it cannot be deleted, turned into Time, or moved to another matter (`VALIDATION_FEE_HAS_WORK`). The work may still be added while the fee is billed or on a locked plan phase.

### 2.3 Included expenses

An expense the firm pays and does not charge separately because the fee covers it (a filing fee in a flat-fee estate plan, a courier). **As built (A5, decision D7, API patch 146, web patch 715; no migration):** an Expense Recovery entry (`time_entry.entry_kind` `expense_recovery`, repository patch 171) with `includedIn`, the fee's id, by the rules of 2.2: billed at 0.00 (`billing_mode` `no_charge`, Not Billable), its cost kept as quantity × unit cost (`hours` × `rate`), never on an invoice. A Flat Fee Service is never included, and a fee is never an expense. On `PATCH`, left out keeps the fee while the kind stays Expense Recovery; null bills the expense again. The fee carries `includedExpenses` beside `includedHours` and `includedValue`; an expense's quantity is never counted as hours. The documents print it under its fee ("$45.00 cost"), and the summary line adds "Costs included: $45.00." (Work detail and Total hours alike). The entry dialog's **Covered by FFS** (`edit-time-fee-expense-included-in`) chooses the fee; Time & Fees shows a covered expense's "Covered" chip and the fee's "3.8 h work · $45.00 costs". The `expense_entry` table is not used.

### 2.4 On the invoice (stage A2)

What the client sees is chosen per matter, with an override per invoice:

| Choice | Prints under each flat-fee line |
|---|---|
| **Hidden** (default; today's behavior) | Nothing. |
| **Total hours** | "Work included in this fee: 12.4 hours." |
| **Work detail** | A small table: date, staff code, description, hours, and the total; no rates, no amounts; "Included in the flat fee; no additional charge." Included expenses list description and "Included". |

- Both invoice layouts, the invoice email and the Billing Plan invoice (`planInvoice.tsx`) draw it. A plan line's work prints under that phase.
- The invoice total never changes. A test checks it (section 5).
- The setting is a new `matter` column beside `bill_to_json` (decision D3); the invoice's override is a new column `invoice.included_work_view` (null = the matter's).
- **As built (A2, migration 170):** `matter.included_work_view` and `invoice.included_work_view`, each `hidden`, `total` or `detail` (null on the matter is Hidden; null on the invoice is the matter's). Work detail prints each piece of work as a row under its fee, in the itemized table's Date, Staff and Description columns ("Drafted the trust — 2.50 hrs"; the Rate and Amount columns stay empty), then the summary line with the note; under a plan phase the same rows span the plan table. The rule for which view applies is contracts `includedWorkViewOf`; the rows are built in `packages/documents/src/invoiceData.ts` (`includedWorkOf`) and drawn by `includedWork.tsx`. Included expenses print with stage A5.

### 2.5 The old Track Time (internal) box

Kept so old entries still read right, and counted by the reports as included hours on that fee. New work goes in included entries. The box is hidden on new flat fees once A1 is live (decision D5); an entry that already has it ticked still shows it.

### 2.6 Screens

- **Time & Fees (A1):** an included row shows **Flat Fee Work** in its kind and the fee's BCID; the fee's row shows its included hours ("12.4 h work").
- **Entry dialog (A1, `EditTimeAndFeeDialog`):** kind **Flat Fee Work** with a **Fee** list (the matter's flat fees, newest first, each named by its BCID, date, words and amount; since A2 a fee on a billing plan starts with its phase's label). Rate shows the person's standard rate, labeled "Value (not billed)"; the amount is 0.00 with the value beside it, and the status reads "Included in the fee". A matter with no flat fee says so and Save waits.
- **Add Open Time & Fees (A1):** never lists Flat Fee Work.
- **On the fee's row:** **+ Work**, opening the dialog with the fee chosen, moved to A3 (a row of Time & Fees is one button, so it cannot hold a second). Until then: Add billing entry, then Flat Fee Work; the matter's newest fee is chosen first.
- **Invoice editor (A2, built):** the fee line's Time cell shows its included hours ("3.9 h work"); **Client sees work** (the matter's choice, Hidden, Total hours, Work detail) sits in the details row beside Preferred Invoice State, above Bill to, draft only, and shows only when a fee on the invoice has work or the invoice has a choice of its own.
- **Matter dialog (A2, built):** **Flat fee work** with the same three choices ("Hidden on invoices", and so on), under Bill to.
- **Billing Plans tab (A2, built):** each line shows its included hours and value (" · 3.8 h work ($1,140.00 value)").

### 2.7 The bulk billing entry tool (stage A4)

The tool (`standalone-sdk-tools/bulk-billing-entry`) is built only with the released kit and has its own patch track and guide. Until A4, a tool that sends `includedIn` is refused (`VALIDATION_TOOL_ENTRY_REFUSED`). Changes, in order:

1. **KR Homebase first:** a tool's `TimeEntryBody` takes `includedInRef`: `{ bcid }` for a fee already saved, or `{ entryKey }` for a flat fee in the **same batch** (the tool does not know ids before saving). The API refuses a reference to a fee not saved yet (`VALIDATION_INCLUDED_FEE_NOT_FOUND`), so the tool saves a batch's flat fees before the work that points at them.
2. **Rules** (contracts `toolTimeEntryProblem`): an included Time entry needs hours above 0, its rate, amount 0, a reference, and the same matter as its fee. `pnpm tool-calls` decides whether the call number rises (the field is new and optional, so probably `keeps-tools`).
3. **Sandbox** (`apps/sandbox-api`) follows the same rule, or `pnpm check` fails.
4. **Kit release** (`pnpm release:tool-sdk`), then the tool: `src/lib/format.ts` (kind `Flat Fee Work`, field `includedIn`), `public/instructions/billing-instructions.md` (the GPT's rules: when notes say "flat fee", record the fee once and the sessions as Flat Fee Work under it), `example-entries.json`, the example notes and report, together (the tool's AGENTS rule 4).
5. **Expenses** (A6): kind `Expense Recovery`, with `includedIn` for one a flat fee covers.

- **As built (A4, API patch 145, tool patch 10):** `TimeEntryCreateBody.includedInRef` (contracts `ToolIncludedInRef`: exactly one of `bcid` or `entryKey`, never the entry's own key). `toolTimeEntryProblem` refuses `includedIn` from a tool and, with `includedInRef`, needs kind Time, hours above 0, amount 0 and Not Billable. The API (`toolEntryFee` in `rules.ts`) finds the fee by BCID, or by the id worked out from the tool, the batch key and the entry key, and refuses one that is not a flat fee of the entry's matter (another tool's entry key finds nothing); a rate of 0 takes the staff member's standard rate (`standardRateOf`, shared with A3). A person's save may not send `includedInRef` (`VALIDATION_TRACKING_TOOLS_ONLY`). `pnpm tool-calls` kept call 1 (a new optional field). The sandbox checks a BCID against its sample flat fee `BCSBX03` (client 901, matter 901.1) and takes an entry key as named. No kit release was needed: the kit holds no entry shapes, so the tool learned the field from the API reference. The tool: kind `Flat Fee Work` with `includedIn` `{ "row": n }` or `{ "bcid": ... }`, sent as Time with `includedInRef`, flat fees saved first, the client package listing the client's flat fees with their BCIDs, GPT rule 18, and the example's row 5.

## 3. Recording flat-fee time before the tool knows the kind

Once A1 is live, Flat Fee Work can be entered by hand in Billing. For the bulk billing tool until A4:

1. **The fee:** one `Flat Fee Service` entry per fee or phase, as today (`internalTimeTracked` left out).
2. **Each session:** a `Time` entry, the real date, staff and hours, **rate 0, amount 0, status Not Billable**, the description starting with the fee's name: `[Flat fee: Phase I - Estate plan] Drafted the trust.` The tool already accepts this (a Time entry's amount must be hours × rate, and 0 × hours is 0).
3. **Do not add these to an invoice.** Add Open Time & Fees lists Not Billable entries; leave them unticked.
4. **Stage A3** gives Time & Fees **Move under a fee** (since web patch 720, **Reclassify Selected**): select entries, choose the fee, and they become Flat Fee Work with the person's standard rate filled in. The `[Flat fee: ...]` words let the screen suggest the fee.

## 4. Stages

```
Flat Fee Work Stages
A1: included time entries: migration, API rules, Time & Fees and the entry dialog.   (built, not deployed)
A2: the client's view: matter setting, invoice override, both layouts, email and plan invoice.
A3: Move under a fee: turn entries recorded the interim way into Flat Fee Work.
A4: the bulk billing entry tool: contracts, sandbox, kit release, the tool's format and GPT instructions.
A5: expenses: included expense entries (billable ones built in repository patch 171).   (built, not deployed)
A6: the tool sends expenses.   (built, not deployed)
A7: work on an invoice: choose which pieces of a fee's work show under it on one invoice.   (built, not deployed)
```

- **A1** (repository, API, web; migration): `time_entry.included_in_entry_id`. Routes: the time entry `POST` and `PATCH` take `includedIn`; the record carries each entry's `includedIn` and each fee's `includedHours`. Deleting a fee with work under it is refused (`VALIDATION_FEE_HAS_WORK`).
- **A2** (repository, API, web, documents; migration for the two settings): the documents' builders take the included entries and the choice; `pnpm documents:css` after the templates change.
- **A3** (API, web): **+ Work** on a fee's row (from A1), and `POST .../time-entries/move-under-fee` (one batch with audit rows; only open, not invoiced, same matter; refuses a fee of another matter). **As built (API patch 145, web patch 714):** at most 100 entries (`MOVE_UNDER_FEE_MAX`); each must be Time with hours on the fee's matter, not under that fee already, not invoiced or billed and on no plan; a rate of 0 takes the person's standard rate; `[Flat fee: X]` is taken off the description; one `MOVE_UNDER_FEE` audit row each. Time & Fees has **Move under a fee** in its toolbar (`MoveUnderFeeDialog`: the fee, the matter's open Time entries ticked where their tag names the fee, Select all, Clear, the hours ticked) and **+ Work** at the end of each flat fee's row. Closed to outside tools. **Changed (API patch 152, web patch 720; the requester, Dec 23, 2026):** Move under a fee became **Reclassify Selected**: select entries in Time & Fees, then include them in a flat fee or remove them from one (`POST .../time-entries/remove-from-fee`, as Time, No Charge or Pro Bono, one `REMOVE_FROM_FEE` audit row each).
- **A4** (API, contracts, sandbox, tool kit, the tool): see 2.7.
- **A5** (repository, API, web, documents; no migration, decision D7): see 2.3.
- **A6:** the tool and its instructions. **As built (API patch 146, tool patch 11):** `toolTimeEntryProblem` lets a tool send Expense Recovery: quantity and unit cost above 0, the amount their product, never tracked time; with `includedInRef` amount 0 and Not Billable (a Flat Fee Service may not name a fee). `ToolBatchEntry.kind` is now every entry kind; `GET /v1/billing/time-entry-batches/{batchId}` kept call 1 (a `keeps-tools` entry: an older tool could not save an expense, so its batches hold none). The tool: kind `Expense Recovery` (quantity in `hours`, unit cost in `rate`, `includedIn` for a covered one), the expense categories in the client package, GPT rule 19, and the example's row 6 (the recording fee the example used to leave out). **Last step (the requester, Dec 22, 2026):** when the outside tools are updated, raise the tool-calls compatibility number of `GET /v1/billing/clients/{clientId}` from 1 to 2 (a `stops-tools` entry in `apps/api/src/platform/toolCallChanges.ts`, then `pnpm tool-calls`), not before. **Done** (API patch 148, Dec 23, 2026): call 2, kit 1.4.1, the tool's patch 12.
- **A7** (the requester, Dec 22, 2026: "we need to move the work on or off the invoice"; choice (a), approved): work stays off invoices (decision D2); an invoice may leave chosen pieces of its fees' work out of what it prints (Work detail and Total hours), saved per invoice. **As built (repository patch 174, API patch 147, web patch 716, migration 174):** `invoice.included_work_omitted_json`, a JSON list of time entry ids (null: none), sent and read as `includedWorkOmitted` (`InvoiceBody`, `BillingInvoice`; at most 500, `INCLUDED_WORK_OMITTED_MAX`). Left out on a save keeps the saved list; empty clears it; each id must be Flat Fee Work or a covered expense of the invoice's matter (422 `VALIDATION_INCLUDED_WORK_UNKNOWN`). A draft only, as the view choice. `invoiceReportFromRecord` leaves those pieces out of the rows, hours and costs it prints (both layouts, the plan invoice and the email); a fee whose work is all left out prints nothing under it. The invoice editor's **Work shown** (`invoice-included-work-choose`: "Choose work", or "Choose work · 2 left out" with a teal edge) opens `InvoiceWorkPicker` (each fee with its work, a tick per piece, Show all, Leave all out, Done); a fee's Time cell reads "2.5 of 3.9 h work" while some is left out. The work itself never changes. Since web patch 713 (the requester, Dec 22, 2026) work whose fee is on an invoice stays free: an open padlock names the invoice, and it may be changed, moved or deleted.
- **Expense Recovery (built ahead of A5, repository patch 171, API patch 144, web patch 713, migration 171; the requester, Dec 22, 2026):** a third entry type for costs the client owes (Filing fees, Postage, Printing, Travel recovery, Type your own): quantity × unit cost, `time_entry.entry_kind` `expense_recovery`, invoice line type `expense_recovery`, printed under "Expenses" after the services. Outside tools may send it since stage A6.

Each stage advances its tracks and writes its task lists (`AGENTS_01`); migrations follow `AGENTS_06` and are run by the requester.

## 5. Tests

| Test | Where |
|---|---|
| An included entry's amount is 0 whatever its hours and rate, on save and on read (`entryAmount`). | `apps/api/src/features/billing/flatFeeWork.test.ts` |
| A body with a non-zero amount, a fee of another matter, a fee that is not a flat fee, or a missing fee is refused with its code. | same |
| An included entry is never attached to an invoice. | same |
| Deleting a fee with work, turning it into Time or moving its matter is refused; deleting the work is allowed. | same |
| A tool sending `includedIn` is refused; it sends `includedInRef` (A4). | same |
| The invoice total, the register posting and the Statement of Account are the same with and without included work, for every view choice (A2). | `billing.test.ts`, `packages/documents` tests |
| Each view prints what 2.4 says, in both layouts, the email (HTML and text) and the plan invoice; Hidden prints nothing new (A2). | `packages/documents/src/*.test.tsx` |
| Move under a fee: moves only open, uninvoiced entries of the same matter, fills the standard rate, one audit row each (A3). | `flatFeeWork.test.ts` (API and web) |
| Tool: an entry pointing at a fee by BCID or by entry key in the same batch saves; a reference to a later or missing fee is refused; a retry saves nothing twice (A4). | `toolEntries.test.ts`, the sandbox's compliance test |
| Screens: the Flat Fee Work kind and its Fee list, the amount fixed at 0, Add Open Time & Fees leaving it out (A1). | `apps/web/features/billing/flatFeeWork.test.tsx` |
| An included expense saves at 0 with its cost kept, is counted in the fee's `includedExpenses` and not its hours, keeps or leaves its fee on `PATCH`, and never goes on an invoice; a Flat Fee Service is never included (A5). | `flatFeeWork.test.ts` (API) |
| An included expense prints its cost in the rows, the summary, both templates and the email, and changes no total (A5). | `packages/documents/src/includedWork.test.tsx` |
| Screens: Covered by FFS, the Covered chip and the fee's costs (A5). | `apps/web/features/billing/flatFeeWork.test.tsx` |
| Tool: a billed expense and one included in a fee of the same batch save; an expense's amount must be quantity × unit cost (A6). | `toolEntries.test.ts`, `flatFeeWork.test.ts` |
| An invoice's list of work left out is saved once and sorted, kept when left out, cleared with an empty list, refused for an entry that is not work of the matter, and changes no work or total (A7). | `flatFeeWork.test.ts` (API) |
| Work left out prints in no row, hour or cost, in either layout or the email; all left out prints nothing, and the total does not change (A7). | `packages/documents/src/includedWork.test.tsx` |
| Screens: Choose work's label, the picker's ticks, counts and read-only form, and shown hours (A7). | `apps/web/features/billing/flatFeeWork.test.tsx` |

## 6. What the reports need from this

The financial reports (`docs/27_Financial_Reports_Plan.md`) read Flat Fee Work this way: hours and value (hours × the saved rate) count as work done; they are never a write-down in realization (R7, R10); flat fee profitability (R8) divides the fee by its included hours. Until A3 moves them, entries recorded the interim way (section 3) would read as written down.

## 7. Decisions for the requester

Taken as recommended for stage A1 (the requester, Dec 21, 2026: "go ahead"); each can still be changed.

| # | Question | Recommended (in use) |
|---|---|---|
| D1 | Must Flat Fee Work name its fee, or may it be "under this matter's flat fee" when the matter has only one? | Always name it; the screens pick the only fee by themselves. |
| D2 | Keep the person's standard rate on Flat Fee Work as its value? | Yes: the reports need it, and it is never billed. |
| D3 | Where the matter's choice lives: `matter_billing_profile` (exists, needs a row per matter) or a new `matter` column. | A new `matter` column beside `bill_to_json`. |
| D4 | The default for what the client sees. | Hidden (no change for existing matters); set per matter. |
| D5 | Hide Track Time (internal) on new flat fees once A1 is live? | Yes; old entries keep it. |
| D6 | Expenses: a tab of their own in Billing, or a kind in Time & Fees? | A kind in Time & Fees, so one list holds all work. |
| D7 | Stage A5 (decided Dec 23, 2026: Expense Recovery): included expenses on the Expense Recovery entry built in repository patch 171 (`time_entry.entry_kind` `expense_recovery` with `includedIn`, billed at 0.00, its cost kept as quantity × unit cost), or on a new `expense_entry` table as section 2.3 says? | Expense Recovery with `includedIn`: one list, one save, one invoice line type, and the Flat Fee Work rules already written; no new table. Chosen; section 2.3 says what was built. |
