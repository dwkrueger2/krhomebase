# Outstanding Task List: Repository Patch 141

<small>Version 1.0</small><br>
<small>Updated Dec 7, 2026 8:24am</small>

**Track:** Repository  **Version:** 1.2.0  **Patch:** 141  **Patch date:** 12-07
**Previous list:** `Outstanding Task List_Patch140_12_07.md`
**Same change set:** documentation only. No API or web patch, no migration, no deploy.

## Completed by this patch

- `docs/19_Practice_Accounts_Plan.md` 1.0: the plan for practice accounts ("Santa Claus", client 304): the mark, sandbox-only money, staff-only emails with a notice in the Email dialog, a "not a real bill" line, left out of reports, six stages and eight decisions.
- Root `AGENTS.md` 2.66: the plan added to Important Documentation.

## Test on client 306 (Dec 7, 2026, `pnpm dev`, live database)

- Billing plan "Estate Plan Engagement Billing Plan": invoices #19 ($10, sent and locked), #20 ($11, draft) and #21 ($12, draft) made with Bill from plan, Amount, the invoice as a whole. Draft #17 ($2,750) untouched.
- #19 went to the requester's email **without a pay link or QR code**: `PAY_LINK_LIVE_LINK_OPEN` (306 holds the open live link ECZ6NQN on invoice #5, sent from krhomebase.com on Dec 5). Working as designed under `pnpm dev`.

## Immediate (the requester)

1. Answer the decisions in `docs/19_Practice_Accounts_Plan.md` section 7.
2. Decide where #20 and #21 are sent from (krhomebase.com gives live links with a QR code).
3. Void #19, #20 and #21 when the test is done.
4. Commit.

## Open

- Plan invoices count an unsent draft (#17) as "Billed on earlier invoices" on what the client sees.
- The invoice email's "balance due" is the account balance ($590 on the $10 invoice #19), not the invoice.
