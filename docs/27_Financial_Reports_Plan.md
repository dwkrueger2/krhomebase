# Financial Reports: Plan

<small>Version 1.0</small><br>
<small>Updated Dec 21, 2026 10:42pm</small>

**Asked for:** the requester, Dec 21, 2026: "I would like you to build in a reporting plan. Propose some Financial Reporting that should be done. ... Make proposals and suggestions for financial reports that are typical of managing billables, including AR, Aging, Revenue attributable to provider. etc... Make sure you build in recommended tests for the reporting. Build in functionality and dense usability guidelines. We will not do the reporting yet we will just develop the plan for future implementation." Split out of `docs/26_Flat_Fee_Work_Plan.md` (the requester, Dec 21, 2026: "separate the financial reporting sections ... so that the financial reporting sits in its own document").

**Status:** a plan only. Nothing here is built.

## Headline

Fourteen read-only financial reports, from AR aging to revenue by provider and flat fee profitability, built on one shared set of rules and tested against a made-up ledger whose answers are worked out by hand. Flat fee profitability (R8) needs the Flat Fee Work of `docs/26_Flat_Fee_Work_Plan.md`.

## Contents

1. [Where things stand](#1-where-things-stand)
2. [Goal and scope](#2-goal-and-scope)
3. [The report catalog](#3-the-report-catalog)
4. [Shared report rules](#4-shared-report-rules)
5. [How reports are built](#5-how-reports-are-built)
6. [Dense usability guidelines for reports](#6-dense-usability-guidelines-for-reports)
7. [Tests](#7-tests)
8. [Stages](#8-stages)
9. [Decisions for the requester](#9-decisions-for-the-requester)

## 1. Where things stand

Checked against the code on Dec 21, 2026.

| What | Today | Where |
|---|---|---|
| Reports | The Reports menu section holds Billing Document Samples only. The WIP view (`GET /v1/billing/wip`) is the only firm-wide billing read. No `reports` permission resource. | `navigation.ts`, `roleSets.ts` |
| Money tables | `invoice`, `invoice_line_item`, `payment`, `payment_application`, `ledger_entry` (buckets `receivable`, `trust`, `expense_paid`, ...), `bank_deposit`; all in use except the expense buckets. | Schema 9.0 |
| Who did the work | `time_entry.user_id` on every entry; the person's default rate class (`lk_kr_billing_rate_classes`). | `firm/billingRates` |
| Who owns a matter | `matter_staff_assignment` (`primary_attorney`, `responsible`, `originating_attorney`, ...) exists; no screen writes it. LEAP snapshots (`matter_balance_snapshot`) carry the old codes. | Schema 9.0 |
| Expenses | Not built (`docs/26` stage A5). | |
| Practice accounts | Must be left out of every cross-client read (`COALESCE(c.is_practice, 0) = 0`). | `apps/api/AGENTS.md`, Practice accounts |

## 2. Goal and scope

**Goal:** the figures a firm needs to run its billing: what is owed and how old it is, what came in, what each person produced, what each flat fee really cost, and what is waiting to be billed. Read-only: no report writes anything.

**Not in scope:** payroll, the general ledger and bank reconciliation of the operating account (the firm's accounting program does these); tax returns. Reports export CSV for the accountant.

## 3. The report catalog

Ordered by how much they are used. "Basis": **billed** means by invoice date (accrual); **collected** means by the date money was received (cash).

| # | Report | Answers | Main figures | Group by and filters |
|---|---|---|---|---|
| R1 | **AR Aging** | Who owes what, and how late. | Open balance per invoice in buckets: Current (not yet due), 1–30, 31–60, 61–90, 91–120, over 120 days past due; total; unapplied money shown beside, not netted (decision D1). | Client, matter, bill-to payer, responsible attorney, office. As of a date. Age by due date (default) or invoice date. |
| R2 | **AR Summary by client** | The list to call. | Balance, oldest open invoice, last invoice date, last payment date and amount, trust balance available, unapplied money. | Office, responsible attorney, balance over n. |
| R3 | **Collections (cash receipts)** | What came in. | Payments by received date, type (check, card, wire, cash, ACH), refunds as negatives, net; card payments sandbox kept apart. | Day, month, office, type, who posted. |
| R4 | **Revenue by provider** | What each person produced. | Per timekeeper: hours worked, value at standard rates, amount billed, amount collected (collected split back to the lines of each invoice in proportion, decision D2). | Period, basis, matter type, office. |
| R5 | **Origination and responsibility** | Credit for bringing and running work. | Billed and collected per matter's originating attorney and responsible attorney (`matter_staff_assignment`). | Period, basis. Needs stage R0's matter roles. |
| R6 | **Timekeeper hours and utilization** | Where time went. | Per person and week or month: billable hours, Flat Fee Work hours, non-billable hours, total; against a target (decision D3). | Person, team, period. |
| R7 | **Realization** | How much of the work's value turns into money. | Value at standard rates → billed (billing realization %) → collected (collection realization %); write-offs and Not Billable value between them. Flat Fee Work is never a write-down: it is shown as its own line. | Person, matter, client, period. |
| R8 | **Flat fee profitability** | Did the fee pay. | Per flat fee: fee, included hours, value of the work, **effective hourly rate** (fee ÷ hours), value ÷ fee, included expenses, billed, collected, plan phases. | Matter type, responsible attorney, period closed. |
| R9 | **Unbilled work (WIP) aging** | What is waiting to be billed. | Open time and billable expenses by age (0–30, 31–60, 61–90, over 90 days since the work), Delay Bill kept apart; flat fees and plan lines not yet billed. | Client, matter, person. |
| R10 | **Write-offs, discounts and voids** | What was given up. | Invoice Write Off amounts, voided invoices with their reason, Not Billable value of time (Flat Fee Work left out). | Person who did it, client, period. |
| R11 | **Invoice register (sales journal)** | The accountant's list. | Every invoice of the period: number, date, client, matter, fees, expenses, tax, write off, total, paid, balance, status; totals. CSV. | Period, office. |
| R12 | **Trust balances** | Money held for clients. | Trust balance per client and matter, deposits and disbursements in the period, money in trust while an invoice is open. A month-end list for the trust account review. | As of a date. |
| R13 | **Billing plan backlog** | Flat fees promised but not billed. | Per plan: fee, billed, not yet billed, paid, owed; phases done and waiting. | Status, matter type. |
| R14 | **Key figures** | One screen for the month. | Billed, collected, AR total and over 90 days, unbilled work, days sales outstanding (AR ÷ average billed a day), average days to pay, effective rate on flat fees; this month against the last 12. | Period, office. |

## 4. Shared report rules

Every report follows these, in one module, so two reports never disagree:

1. **Practice accounts are left out** (`COALESCE(c.is_practice, 0) = 0`), always; a super admin's **Include practice accounts** check box shows them alone, never mixed with real figures. (Root `AGENTS.md`, Practice accounts: "A new cross-client read or report must leave them out too.")
2. **Void invoices and void payments are left out**; a voided invoice appears only in R10.
3. **Trust money is its own account** (decision C3): it reaches receivables only as a payment posted to an invoice.
4. **Dates are Central Time calendar days** (`FIRM_TIME_ZONE`); "as of" means the end of that day.
5. **Money is added in cents**, rounded once per figure; a total is the sum of its rows, never computed again apart.
6. **The open balance of an invoice** as of a date is its total, less applications dated on or before it that are not closed (`isClosedApplication`), less its write off. The register's receivable rows must agree; a report that finds a difference says so (section 7, the agreement checks).
7. **Revenue billed** is the invoice line amounts (fees, expenses, plan parts and plan amounts), less write off, without tax. **Collected** is payment applications by applied date, less refunds by refund date.
8. **Value** of a time entry is hours × the rate saved on it; Flat Fee Work keeps its rate for this (`docs/26`, section 2.2). Old flat fees with Track Time (internal) count their hours at the person's default class rate on the entry's date (decision D4).
9. **Attribution to a person** follows `time_entry.user_id` for work; a flat fee's billed amount goes to its people in proportion to their included value, or to the fee entry's person when it has no included work (decision D2).
10. **Who may see what:** a new permission resource `financial_reports`, scope aware (own, team, all): a person with `own` sees their own production (R4, R6, R7), never the firm's AR. Pay rates (`employee_pay_rate`) are never read by a report.
11. **Every figure can be traced:** each total opens the rows behind it, down to invoices, payments and entries, with their codes as `KRCodeLink`s.

## 5. How reports are built

- **API:** `apps/api/src/features/reports/` (`routes.ts`, `rules.ts`, `queries.ts`, `reports.test.ts`) and one pure file `reportMath.ts` (buckets, allocations, rates; no database), allowed by the API guide's folder pattern. Routes `GET /v1/reports/{reportId}` with `asOf`, `from`, `to`, `basis`, `groupBy` and the filters; closed to outside tools at first (`reports:read` exists as a tool permission and stays closed until the requester opens it).
- **Contracts:** `packages/contracts/src/reports.ts`: each report's rows, totals and filters, with `.describe()` on every field; the shared rules of section 4 that the browser also needs (bucket names, period presets).
- **Queries:** fixed SQL with bound values; id lists through `json_each`; few trips to the database per report (one batch). A report over a long period reads month by month in one batch rather than row by row.
- **Speed:** live reads first. If a report on the real data takes more than 3 seconds, a month-end snapshot table is the later step (decision D5), never a second set of rules.
- **Web:** `apps/web/features/reports/` under the existing Reports section; each report a page inside it (`?section=reports&report=ar-aging`, the sub-page parameter the shell already has); print through `PrintDocument` and `PaginatedPrintPreview` (Letter landscape), CSV through one exporter.
- **Help:** one help document, `docs/help-docs/Financial-Reports.md`, saying for each report what each figure means and how it is worked out, the same words as the figures' tips.

## 6. Dense usability guidelines for reports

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

## 7. Tests

### 7.1 The made-up ledger

One fixture, `apps/api/test/reportLedger.ts`, built on `createTestD1({ fullSchema: true })`: three made-up clients (one with a bill-to payer), one practice account, two staff and one paralegal, hourly and flat-fee matters, a billing plan, Flat Fee Work and included expenses, invoices in four months with partial payments, a card payment and its refund, a write off, a voided invoice, unapplied money applied later, a trust deposit and a trust payment of an invoice. **Every expected figure is written in the test file by hand**, with the sum shown, and never computed by the code under test.

### 7.2 What is tested

| Kind | Tests |
|---|---|
| **Pure rules** (`reportMath.test.ts`) | Bucket edges: due today is Current; 1, 30, 31, 60, 61, 90, 91, 120, 121 days; no due date uses the invoice date; leap day; an as-of date at 11:59pm and 12:00am Central. Allocation of a payment over lines in cents, with the rounding cent going to the largest line; a refund in another month; realization with zero value; effective rate with zero hours. |
| **Each report on the ledger** (`reports.test.ts`) | Every row and total of R1 to R14 against the hand-worked figures, for at least two as-of dates and both bases where they apply. |
| **Agreement between reports** | Aging total = AR summary total = sum of clients' open balances = receivable register balance; revenue by provider sums to total billed; collected by provider sums to collections less refunds; invoice register totals = billed for the period; plan backlog's billed = plan parts on invoices that are not void; unbilled work + billed work = all work in the period. |
| **Generated ledgers** | Random made-up ledgers (fixed seed, a few hundred invoices and payments) checked only against the agreements above, so a mistake the hand-made ledger missed still breaks a rule. |
| **Left out** | Practice accounts never in any total (each report run once with and once without the practice account in the ledger; the figures must not change); voids only in R10; trust only in R12 and as applied payments; Flat Fee Work never counted as a write-down. A test that fails when a new report route forgets the practice filter (asked for in `docs/19`, section 8). |
| **Who may see** | No `financial_reports` grant: 403; `own`: only one's own rows in R4, R6, R7 and 403 for AR; `all`: everything. Unsigned: 401 (the automatic contract tests). |
| **Shape** | Every route in `openapi.json`, the envelope, `VALIDATION_FAILED` on a bad date or an unknown group (automatic contract tests). |
| **Speed and limits** | A generated ledger of 20,000 entries and 3,000 invoices: each report answers in one batch, uses no more than 100 bound values per statement, and stays under a set number of statements. |
| **Screens** (`apps/web/features/reports/*.test.tsx`) | The filter row in one line; totals row present; negatives in parentheses; the agreement line in both states; CSV escaping (`=SUM(A1)` becomes `'=SUM(A1)`), commas and quotes in names; print pages with the totals on the last; empty state words. |
| **Checked by hand before go-live** | The requester runs read-only `SELECT`s for three real clients and compares their AR and payments with their Statement of Account (no client data in the repository). |

## 8. Stages

```
Financial Reports Stages
R0: matter roles: a screen to set each matter's responsible and originating attorney (writes matter_staff_assignment).
R1: the report frame: permission, contracts, the shared rules, the made-up ledger, the filter row, print and CSV.
R2: AR Aging and AR Summary by client.
R3: Collections and the Invoice register.
R4: Revenue by provider, hours and utilization, and realization.
R5: Flat fee profitability and billing plan backlog (needs docs/26 stage A1).
R6: Unbilled work aging, write-offs and voids, trust balances.
R7: Origination and responsibility (needs R0), and Key figures.
```

## 9. Decisions for the requester

| # | Question | Recommended |
|---|---|---|
| D1 | AR aging: show unapplied money beside the buckets, or take it off the oldest invoice? | Beside, as its own column. |
| D2 | Collected revenue by provider: split each payment over the invoice's lines in proportion? Flat fee revenue to its people by included value? | Yes to both. |
| D3 | Utilization target hours per person (a setting on the employee, or one firm number)? | A firm number first, per person later. |
| D4 | Old flat fees with Track Time (internal): value their hours at the person's default class rate on the entry's date? | Yes. |
| D5 | A month-end snapshot table for speed, or live reads only? | Live reads first; a snapshot only if a report takes over 3 seconds. |
| D6 | Who may see firm-wide reports: super admins only at first, or a role set? | The new `financial_reports` resource, granted to Super Admin and a Billing role set. |
