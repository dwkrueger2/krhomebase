# Flat Fee Work and Financial Reports: Plan

<small>Version 1.0</small><br>
<small>Updated Dec 21, 2026 10:29pm</small>

**Asked for:** the requester, Dec 21, 2026: "I like the concept of marking time under work part of flat fee. I think we should also allow that for expenses. It is better for us to do better in tracking internal time on projects. We will need to consider the bulk billing entry tool as well since we are changing how items can be classified. I would like you to build in a reporting plan. ... We will not do the reporting yet we will just develop the plan for future implementation. But I need to do some bulk billing of flat fee work and need to record time."

**Status:** a plan only. Nothing here is built. Part A (work under a flat fee) is the part needed first; Part B (financial reports) is for later.

## Headline

1. **Part A:** a time entry or an expense may be marked **work under a flat fee**. It is always $0.00, it keeps the person's hours and standard rate, and it points at the flat fee it belongs to. The invoice can show it to the client (hours and descriptions, or a total), or hide it. The bulk billing entry tool learns the new kind.
2. **Part B:** fourteen financial reports, from AR aging to revenue by provider and flat fee profitability, read-only, built on one shared set of rules, tested against a made-up ledger whose answers are worked out by hand.
3. **Until Part A is built** (section 3): enter flat-fee work as Time at rate 0, amount 0, Not Billable, with the fee named in the description. Stage A3 moves those entries under their fee later.

## Contents

1. [Where things stand](#1-where-things-stand)
2. [Part A: work under a flat fee](#2-part-a-work-under-a-flat-fee)
3. [Recording flat-fee time before Part A is built](#3-recording-flat-fee-time-before-part-a-is-built)
4. [Part A stages](#4-part-a-stages)
5. [Part A tests](#5-part-a-tests)
6. [Part B: financial reports](#6-part-b-financial-reports)
7. [The report catalog](#7-the-report-catalog)
8. [Shared report rules](#8-shared-report-rules)
9. [How reports are built](#9-how-reports-are-built)
10. [Dense usability guidelines for reports](#10-dense-usability-guidelines-for-reports)
11. [Part B tests](#11-part-b-tests)
12. [Part B stages](#12-part-b-stages)
13. [Decisions for the requester](#13-decisions-for-the-requester)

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
| Who did the work | `time_entry.user_id` on every entry; the person's default rate class (`lk_kr_billing_rate_classes`). | `firm/billingRates` |
| Who owns a matter | `matter_staff_assignment` (`primary_attorney`, `responsible`, `originating_attorney`, ...) exists; no screen writes it. LEAP snapshots (`matter_balance_snapshot`) carry the old codes. | Schema 9.0 |
| Reports | The Reports menu section holds Billing Document Samples only. The WIP view (`GET /v1/billing/wip`) is the only firm-wide billing read. No `reports` permission resource. | `navigation.ts`, `roleSets.ts` |
| Bulk billing entry tool | Sends `Time` or `Flat Fee Service`; `internalTimeTracked` only on a flat fee; a Time entry's amount must be hours × rate. | `standalone-sdk-tools/bulk-billing-entry/src/lib/format.ts`, contracts `toolBilling.ts` |

## 2. Part A: work under a flat fee

### 2.1 The idea

The fee is billed once, as today. The work done for it is recorded as ordinary dated entries (who, when, what, how long) that are **included** in that fee. They never add to a bill. They let the firm see what a flat fee really cost, and, when the matter says so, let the client see the work behind the fee.

### 2.2 What an included entry is

| Field | Rule |
|---|---|
| Kind (wire) | `Time` or `Expense`, with `includedIn` set. Shown as **Flat Fee Work** (time) or **Included Expense**. |
| `includedIn` | The flat-fee entry it belongs to (its id; the screens show its BCID and description). Must be a `Flat Fee Service` entry of the **same matter**. |
| Hours | Above 0, at most 24, tenths of an hour, as for Time. |
| Rate | The person's standard rate, kept as the **value** of the work (for Part B). Never billed. |
| Amount | Always 0.00. The API sets it; a body sending anything else is refused (`VALIDATION_INCLUDED_ENTRY_AMOUNT`). |
| Billing status | Follows its fee: open while the fee is not billed, **Billed** when the fee is fully billed (a plan line: when the line is fully billed), open again when that invoice is voided. Never set by hand. |
| Database | `time_entry.included_in_flat_fee = 1`, `billing_mode = 'no_charge'`, new column `included_in_entry_id` (foreign key to `time_entry(id)`). `billing_mode` already allows `no_charge`, so the CHECK rule needs no table rebuild. |

`entryAmount` (`rules.ts`) must return 0 for an included entry whatever its hours and rate: today `no_charge` would fall back to hours × rate. This is the first test of stage A1.

### 2.3 Included expenses

An expense the firm pays and does not charge separately because the fee covers it (a filing fee in a flat-fee estate plan, a courier). The same rules as 2.2 on `expense_entry` (new columns `included_in_flat_fee`, `included_in_entry_id`; `amount` stays the real cost, because the firm really paid it, and the **billed** amount is 0). Billable and non-billable expenses, which do not exist yet either, are built in the same stage (A5): an expense entry with date, category, description, quantity, unit cost, amount, status; a billable one goes on an invoice as an `expense` line.

### 2.4 On the invoice

What the client sees is chosen per matter, with an override per invoice:

| Choice | Prints under each flat-fee line |
|---|---|
| **Hidden** (default; today's behavior) | Nothing. |
| **Total hours** | "Work included in this fee: 12.4 hours." |
| **Work detail** | A small table: date, staff code, description, hours, and the total; no rates, no amounts; "Included in the flat fee; no additional charge." Included expenses list description and "Included". |

- Both invoice layouts, the invoice email and the Billing Plan invoice (`planInvoice.tsx`) draw it. A plan line's work prints under that phase.
- The invoice total never changes. A test checks it (section 5).
- Where the setting lives is decision D3: `matter_billing_profile.default_invoice_visibility` already exists (this needs a profile row per matter, which nothing makes yet), or a new column on `matter` beside `bill_to_json`. The invoice's override is a new column `invoice.included_work_view` (null = the matter's).

### 2.5 The old Track Time (internal) box

Kept so old entries still read right, and counted by Part B as included hours on that fee. New work goes in included entries. Decision D5: hide the box on new flat fees once A1 is live.

### 2.6 Screens (stage A1 and A2)

- **Time & Fees:** an included entry shows under its fee, indented, with the fee's row showing "12.4 h of work" (folds with the `chevron`). Filter: All, Billable, Flat Fee Work, Not Billable.
- **Entry dialog** (`EditTimeAndFeeDialog`): kind **Flat Fee Work** with a **Fee** list (the matter's flat fees, newest first; plan phases named by label). Rate shows the person's standard rate, labeled "Value (not billed)".
- **On the fee's row:** **+ Work** opens the dialog with the fee chosen.
- **Invoice editor:** the fee line shows its included hours; a **Client sees** list (Hidden, Total hours, Work detail) beside Bill to, draft only.
- **Matter dialog:** **Flat fee work on invoices** with the same three choices.
- **Billing Plans tab:** each line shows its included hours and value.

### 2.7 The bulk billing entry tool

The tool (`standalone-sdk-tools/bulk-billing-entry`) is built only with the released kit and has its own patch track and guide. Changes, in order:

1. **KR Homebase first:** `TimeEntryBody` takes `includedIn` (an id) or, for tools, `includedInRef`: `{ bcid }` for a fee already saved, or `{ entryKey }` for a flat fee in the **same batch** (the tool does not know ids before saving). The API saves the batch's flat fees before the work that points at them, or refuses a reference to a fee not saved yet (`VALIDATION_INCLUDED_FEE_NOT_FOUND`).
2. **Rules** (contracts `toolTimeEntryProblem`): an included Time entry needs hours above 0, its rate, amount 0, a reference, and the same matter as its fee. `pnpm tool-calls` decides whether the call number rises (the field is new and optional; a stricter rule for old tools is not made, so probably `keeps-tools`).
3. **Sandbox** (`apps/sandbox-api`) follows the same rule, or `pnpm check` fails.
4. **Kit release** (`pnpm release:tool-sdk`), then the tool: `src/lib/format.ts` (kind `Flat Fee Work`, field `includedIn`), `public/instructions/billing-instructions.md` (the GPT's rules: when notes say "flat fee", record the fee once and the sessions as Flat Fee Work under it), `example-entries.json`, the example notes and report, together (the tool's AGENTS rule 4).
5. **Expenses** (after A5): kind `Expense`, with `includedIn` for an included one.

## 3. Recording flat-fee time before Part A is built

So the bulk billing can go ahead now:

1. **The fee:** one `Flat Fee Service` entry per fee or phase, as today (`internalTimeTracked` left out).
2. **Each session:** a `Time` entry, the real date, staff and hours, **rate 0, amount 0, status Not Billable**, the description starting with the fee's name: `[Flat fee: Phase I - Estate plan] Drafted the trust.` The tool already accepts this (a Time entry's amount must be hours × rate, and 0 × hours is 0).
3. **Do not add these to an invoice.** Add Open Time & Fees lists Not Billable entries; leave them unticked.
4. **Stage A3** gives Time & Fees **Move under a fee**: tick entries, choose the fee, and they become Flat Fee Work with the person's standard rate filled in. The `[Flat fee: ...]` words let the screen suggest the fee.

What this costs until A3: the hours sit as Not Billable time, so a report written now would count them as written down. Part B is not built, so nothing reads them that way yet.

## 4. Part A stages

```
Flat Fee Work Stages
A1: included time entries: migration, API rules, Time & Fees and the entry dialog.
A2: the client's view: matter setting, invoice override, both layouts, email and plan invoice.
A3: Move under a fee: turn entries recorded the interim way into Flat Fee Work.
A4: the bulk billing entry tool: contracts, sandbox, kit release, the tool's format and GPT instructions.
A5: expenses: billable, non-billable and included expense entries, and expense lines on invoices.
A6: the tool sends expenses.
```

- **A1** (repository, API, web; migration): `time_entry.included_in_entry_id`; `invoice.included_work_view` and the matter's setting may wait for A2. Routes: the time entry `POST` and `PATCH` take `includedIn`; the record carries `includedIn` and each fee's `includedHours` and `includedValue`. Deleting a fee with work under it is refused (`VALIDATION_FEE_HAS_WORK`); a plan entry's lock covers its work's link, not the work itself (work may still be added to a locked phase).
- **A2** (repository, API, web, documents; migration for the two settings): the documents' builders take the included entries and the choice; `pnpm documents:css` after the templates change.
- **A3** (API, web): `POST .../time-entries/move-under-fee` (one batch with audit rows; only open, not invoiced, same matter; refuses a fee of another matter).
- **A4** (API, contracts, sandbox, tool kit, the tool): see 2.7.
- **A5** (repository, API, web, documents; migration for the two `expense_entry` columns): expense routes beside time entries, the Expenses tab in Billing (or a kind in Time & Fees, decision D6), expense lines on invoices and their register posting.
- **A6:** the tool and its instructions.

Each stage advances its tracks and writes its task lists (`AGENTS_01`); migrations follow `AGENTS_06` and are run by the requester.

## 5. Part A tests

| Test | Where |
|---|---|
| An included entry's amount is 0 whatever its hours and rate, on save and on read (`entryAmount`). | `apps/api/src/features/billing/billing.test.ts` |
| A body with a non-zero amount, a fee of another matter, a fee that is not a flat fee, or a missing fee is refused with its code. | same |
| Billing the fee marks its work Billed; voiding the invoice opens it again; a plan line marks its work Billed only when fully billed. | `billing.test.ts`, `billingPlans.test.ts` |
| The invoice total, the register posting and the Statement of Account are the same with and without included work, for every view choice. | `billing.test.ts`, `packages/documents` tests |
| Each view prints what 2.4 says, in both layouts, the email (HTML and text) and the plan invoice; Hidden prints nothing new. | `packages/documents/src/*.test.tsx` |
| Deleting a fee with work is refused; deleting the work is allowed while open. | `billing.test.ts` |
| Move under a fee: moves only open, uninvoiced entries of the same matter, fills the standard rate, one audit row each. | new `includedWork.test.ts` |
| Tool: an entry pointing at a fee by BCID or by entry key in the same batch saves; a reference to a later or missing fee is refused; a retry saves nothing twice. | `toolEntries.test.ts`, the sandbox's compliance test |
| The tool's format and instructions agree (its own tests on `format.ts` and the example files). | the tool's tests |
| Screens: the fee row's hours, the dialog's Fee list, the invoice editor's Client sees list (draft only). | `apps/web/features/billing/*.test.tsx` |

## 6. Part B: financial reports

**Goal:** the figures a firm needs to run its billing: what is owed and how old it is, what came in, what each person produced, what each flat fee really cost, and what is waiting to be billed. Read-only: no report writes anything.

**Not in scope:** payroll, the general ledger and bank reconciliation of the operating account (the firm's accounting program does these); tax returns. Reports export CSV for the accountant.

## 7. The report catalog

Ordered by how much they are used. "Basis": **billed** means by invoice date (accrual); **collected** means by the date money was received (cash).

| # | Report | Answers | Main figures | Group by and filters |
|---|---|---|---|---|
| R1 | **AR Aging** | Who owes what, and how late. | Open balance per invoice in buckets: Current (not yet due), 1–30, 31–60, 61–90, 91–120, over 120 days past due; total; unapplied money shown beside, not netted (decision D7). | Client, matter, bill-to payer, responsible attorney, office. As of a date. Age by due date (default) or invoice date. |
| R2 | **AR Summary by client** | The list to call. | Balance, oldest open invoice, last invoice date, last payment date and amount, trust balance available, unapplied money. | Office, responsible attorney, balance over n. |
| R3 | **Collections (cash receipts)** | What came in. | Payments by received date, type (check, card, wire, cash, ACH), refunds as negatives, net; card payments sandbox kept apart. | Day, month, office, type, who posted. |
| R4 | **Revenue by provider** | What each person produced. | Per timekeeper: hours worked, value at standard rates, amount billed, amount collected (collected split back to the lines of each invoice in proportion, decision D8). | Period, basis, matter type, office. |
| R5 | **Origination and responsibility** | Credit for bringing and running work. | Billed and collected per matter's originating attorney and responsible attorney (`matter_staff_assignment`). | Period, basis. Needs stage R0's matter roles. |
| R6 | **Timekeeper hours and utilization** | Where time went. | Per person and week or month: billable hours, Flat Fee Work hours, non-billable hours, total; against a target (decision D9). | Person, team, period. |
| R7 | **Realization** | How much of the work's value turns into money. | Value at standard rates → billed (billing realization %) → collected (collection realization %); write-offs and Not Billable value between them. | Person, matter, client, period. |
| R8 | **Flat fee profitability** | Did the fee pay. | Per flat fee: fee, included hours, value of the work, **effective hourly rate** (fee ÷ hours), value ÷ fee, included expenses, billed, collected, plan phases. | Matter type, responsible attorney, period closed. |
| R9 | **Unbilled work (WIP) aging** | What is waiting to be billed. | Open time and billable expenses by age (0–30, 31–60, 61–90, over 90 days since the work), Delay Bill kept apart; flat fees and plan lines not yet billed. | Client, matter, person. |
| R10 | **Write-offs, discounts and voids** | What was given up. | Invoice Write Off amounts, voided invoices with their reason, Not Billable value of time. | Person who did it, client, period. |
| R11 | **Invoice register (sales journal)** | The accountant's list. | Every invoice of the period: number, date, client, matter, fees, expenses, tax, write off, total, paid, balance, status; totals. CSV. | Period, office. |
| R12 | **Trust balances** | Money held for clients. | Trust balance per client and matter, deposits and disbursements in the period, money in trust while an invoice is open. A month-end list for the trust account review. | As of a date. |
| R13 | **Billing plan backlog** | Flat fees promised but not billed. | Per plan: fee, billed, not yet billed, paid, owed; phases done and waiting. | Status, matter type. |
| R14 | **Key figures** | One screen for the month. | Billed, collected, AR total and over 90 days, unbilled work, days sales outstanding (AR ÷ average billed a day), average days to pay, effective rate on flat fees; this month against the last 12. | Period, office. |

## 8. Shared report rules

Every report follows these, in one module, so two reports never disagree:

1. **Practice accounts are left out** (`COALESCE(c.is_practice, 0) = 0`), always; a super admin's **Include practice accounts** check box shows them alone, never mixed with real figures. (Root `AGENTS.md`, Practice accounts: "A new cross-client read or report must leave them out too.")
2. **Void invoices and void payments are left out**; a voided invoice appears only in R10.
3. **Trust money is its own account** (decision C3): it reaches receivables only as a payment posted to an invoice.
4. **Dates are Central Time calendar days** (`FIRM_TIME_ZONE`); "as of" means the end of that day.
5. **Money is added in cents**, rounded once per figure; a total is the sum of its rows, never computed again apart.
6. **The open balance of an invoice** as of a date is its total, less applications dated on or before it that are not closed (`isClosedApplication`), less its write off. The register's receivable rows must agree; a report that finds a difference says so (section 11, the reconciliation checks).
7. **Revenue billed** is the invoice line amounts (fees, expenses, plan parts and plan amounts), less write off, without tax. **Collected** is payment applications by applied date, less refunds by refund date.
8. **Value** of a time entry is hours × the rate saved on it; Flat Fee Work keeps its rate for this (section 2.2). Old flat fees with Track Time (internal) count their hours at the person's default class rate on the entry's date (decision D10).
9. **Attribution to a person** follows `time_entry.user_id` for work; a flat fee's billed amount goes to its people in proportion to their included value, or to the fee entry's person when it has no included work (decision D8).
10. **Who may see what:** a new permission resource `financial_reports`, scope aware (own, team, all): a person with `own` sees their own production (R4, R6, R7), never the firm's AR. Pay rates (`employee_pay_rate`) are never read by a report.
11. **Every figure can be traced:** each total opens the rows behind it, down to invoices, payments and entries, with their codes as `KRCodeLink`s.

## 9. How reports are built

- **API:** `apps/api/src/features/reports/` (`routes.ts`, `rules.ts`, `queries.ts`, `reports.test.ts`) and one pure file `reportMath.ts` (buckets, allocations, rates; no database), allowed by the API guide's folder pattern. Routes `GET /v1/reports/{reportId}` with `asOf`, `from`, `to`, `basis`, `groupBy` and the filters; closed to outside tools at first (`reports:read` exists as a tool permission and stays closed until the requester opens it).
- **Contracts:** `packages/contracts/src/reports.ts`: each report's rows, totals and filters, with `.describe()` on every field; the shared rules of section 8 that the browser also needs (bucket names, period presets).
- **Queries:** fixed SQL with bound values; id lists through `json_each`; few trips to the database per report (one batch). A report over a long period reads month by month in one batch rather than row by row.
- **Speed:** live reads first. If a report on the real data takes more than 3 seconds, a month-end snapshot table is the later step (decision D11), never a second set of rules.
- **Web:** `apps/web/features/reports/` under the existing Reports section; each report a page inside it (`?section=reports&report=ar-aging`, the sub-page parameter the shell already has); print through `PrintDocument` and `PaginatedPrintPreview` (Letter landscape), CSV through one exporter.
- **Help:** one help document, `docs/help-docs/Financial-Reports.md`, saying for each report what each figure means and how it is worked out, the same words as the figures' tips.

## 10. Dense usability guidelines for reports

The Density Contract (`apps/web/DESIGN.md`, Layout) applies in full. On top of it, for reports:

1. **One filter row**, one line high, above the table: As of (or From and To, with This month, Last month, This quarter, This year, Last year, Custom), Group by, Basis where it applies, then the filters as chips; **Run** only when a filter changed. No form stacked above a report.
2. **Rows of data are the Client Accounting register's rows** (10pt, 1px padding, about 20px a row, hairlines): about 25 rows show in a 1280 by 720 window under the filter row.
3. **Numbers:** right-aligned `tabular-nums` under centered headings; negatives in parentheses; zero as an em dash in detail rows and 0.00 in totals; currency sign in the total row only; hours to one decimal.
4. **Totals stay in view:** the total row sticks to the bottom of the table and repeats on every printed page's last row; group rows (22px to 26px) carry their own totals and fold with the `chevron`; Collapse all and Expand all.
5. **Aging buckets** are colored only by a thin left mark on the over-90 and over-120 columns' figures (Signal Orange), never a filled cell; the totals row is never colored.
6. **Every figure is a door:** a click on a total opens the rows behind it in the record panel (or beside the table at 1024px and wider); codes are `KRCodeLink`s; a client's balance opens their Billing at Payments.
7. **Every figure explains itself:** the heading's tip says how the column is worked out, in the help document's words; the footer line says the basis, the as-of time, "practice accounts left out" and the row count.
8. **Reconciled:** under the totals, one line when the report's total agrees with its check figure ("Agrees with the receivable register: 48,210.55"), and an orange line naming the difference when it does not.
9. **Saved views:** each person's last filters per report are kept as a preference (one key, `reports`), never in the address with names.
10. **Print and CSV:** Print opens the print view (letterhead off by default, title, filters, as-of time, page n of m); CSV holds the same rows and totals, and every text cell starting with `=`, `+`, `-` or `@` gets a leading apostrophe (spreadsheet formula injection).
11. **Waiting:** RainbowBusySpinner in place of the table, the filter row still usable; a slow report says "Still working..." after 3 seconds; an empty report says what was asked and that nothing matched.
12. **Widths:** desktop shows every column; tablet folds the less used columns into the row's tip; mobile shows the first column and the total, with the row opening its detail. Nothing scrolls sideways at 320px.
13. **Charts are secondary:** a report is a table first. R14 may add small trend lines (12 months) beside figures, drawn per the data visualization guidance; no chart without its table.

## 11. Part B tests

### 11.1 The made-up ledger

One fixture, `apps/api/test/reportLedger.ts`, built on `createTestD1({ fullSchema: true })`: three made-up clients (one with a bill-to payer), one practice account, two staff and one paralegal, hourly and flat-fee matters, a billing plan, included work and included expenses, invoices in four months with partial payments, a card payment and its refund, a write off, a voided invoice, unapplied money applied later, a trust deposit and a trust payment of an invoice. **Every expected figure is written in the test file by hand**, with the sum shown, and never computed by the code under test.

### 11.2 What is tested

| Kind | Tests |
|---|---|
| **Pure rules** (`reportMath.test.ts`) | Bucket edges: due today is Current; 1, 30, 31, 60, 61, 90, 91, 120, 121 days; no due date uses the invoice date; leap day; an as-of date at 11:59pm and 12:00am Central. Allocation of a payment over lines in cents, with the rounding cent going to the largest line; a refund in another month; realization with zero value; effective rate with zero hours. |
| **Each report on the ledger** (`reports.test.ts`) | Every row and total of R1 to R14 against the hand-worked figures, for at least two as-of dates and both bases where they apply. |
| **Agreement between reports** | Aging total = AR summary total = sum of clients' open balances = receivable register balance; revenue by provider sums to total billed; collected by provider sums to collections less refunds; invoice register totals = billed for the period; plan backlog's billed = plan parts on invoices that are not void; unbilled work + billed work = all work in the period. |
| **Generated ledgers** | Random made-up ledgers (fixed seed, a few hundred invoices and payments) checked only against the agreements above, so a mistake the hand-made ledger missed still breaks a rule. |
| **Left out** | Practice accounts never in any total (each report run once with and once without the practice account in the ledger; the figures must not change); voids only in R10; trust only in R12 and as applied payments. A test that fails when a new report route forgets the practice filter (asked for in `docs/19`, section 8). |
| **Who may see** | No `financial_reports` grant: 403; `own`: only one's own rows in R4, R6, R7 and 403 for AR; `all`: everything. Unsigned: 401 (the automatic contract tests). |
| **Shape** | Every route in `openapi.json`, the envelope, `VALIDATION_FAILED` on a bad date or an unknown group (automatic contract tests). |
| **Speed and limits** | A generated ledger of 20,000 entries and 3,000 invoices: each report answers in one batch, uses no more than 100 bound values per statement, and stays under a set number of statements. |
| **Screens** (`apps/web/features/reports/*.test.tsx`) | The filter row in one line; totals row present; negatives in parentheses; the reconciliation line in both states; CSV escaping (`=SUM(A1)` becomes `'=SUM(A1)`), commas and quotes in names; print pages with the totals on the last; empty state words. |
| **Checked by hand before go-live** | The requester runs read-only `SELECT`s for three real clients and compares their AR and payments with their Statement of Account (no client data in the repository). |

## 12. Part B stages

```
Financial Reports Stages
R0: matter roles: a screen to set each matter's responsible and originating attorney (writes matter_staff_assignment).
R1: the report frame: permission, contracts, the shared rules, the made-up ledger, the filter row, print and CSV.
R2: AR Aging and AR Summary by client.
R3: Collections and the Invoice register.
R4: Revenue by provider, hours and utilization, and realization.
R5: Flat fee profitability and billing plan backlog (needs Part A stage A1).
R6: Unbilled work aging, write-offs and voids, trust balances.
R7: Origination and responsibility (needs R0), and Key figures.
```

## 13. Decisions for the requester

| # | Question | Recommended |
|---|---|---|
| D1 | Must Flat Fee Work name its fee, or may it be "under this matter's flat fee" when the matter has only one? | Always name it; the screens pick the only fee by themselves. |
| D2 | Keep the person's standard rate on Flat Fee Work as its value? | Yes: Part B needs it, and it is never billed. |
| D3 | Where the matter's choice lives: `matter_billing_profile` (exists, needs a row per matter) or a new `matter` column. | A new `matter` column beside `bill_to_json`. |
| D4 | The default for what the client sees. | Hidden (no change for existing matters); set per matter. |
| D5 | Hide Track Time (internal) on new flat fees once A1 is live? | Yes; old entries keep it. |
| D6 | Expenses: a tab of their own in Billing, or a kind in Time & Fees? | A kind in Time & Fees, so one list holds all work. |
| D7 | AR aging: show unapplied money beside the buckets, or take it off the oldest invoice? | Beside, as its own column. |
| D8 | Collected revenue by provider: split each payment over the invoice's lines in proportion? Flat fee revenue to its people by included value? | Yes to both. |
| D9 | Utilization target hours per person (a setting on the employee, or one firm number)? | A firm number first, per person later. |
| D10 | Old flat fees with Track Time (internal): value their hours at the person's default class rate on the entry's date? | Yes. |
| D11 | A month-end snapshot table for speed, or live reads only? | Live reads first; a snapshot only if a report takes over 3 seconds. |
| D12 | Who may see firm-wide reports: super admins only at first, or a role set? | The new `financial_reports` resource, granted to Super Admin and a Billing role set. |
