# Outstanding Task List: API Patch 102

<small>Version 1.0</small><br>
<small>Updated Dec 4, 2026 8:36pm</small>

**Track:** API  **Version:** 1.2.0  **Patch:** 102  **Patch date:** 12-04
**Previous list:** `Outstanding Task List_Patch101_12_04.md`
**Same change set:** web patch 653, repository patch 117. No database change. No route or contract change.

## Completed by this patch

- **A flat fee is never billed as hours × rate** (the requester, Dec 4, 2026: a flat fee with a leftover billing rate showed the rate on the invoice, added to the fee). In `features/billing/rules.ts`:
  - `entryAmount`: a flat fee is its stored amount only. Before, a flat fee whose stored amount was 0 fell through to hours × rate, and that figure reached the record, the invoice total, the register posting and the billing plan fee.
  - `timeEntryValues`: a flat fee is saved with rate 0 (outside tools' flat fees too).
  - An invoice's flat-fee line is quantity 1 at its own amount (`unit_rate` was the leftover hourly rate).
- `scripts/activeSessions.ts` and `scripts/check-active-sessions.ts`: who is signed in, for the deploy (repository patch 117); `test/activeSessions.test.ts`.
- Test: `billing.test.ts`, "keeps no rate on a flat fee, and never bills a tracked flat fee as hours × rate".

### What the live data shows (read-only SELECTs, Dec 4, 2026 8:30pm)

- 3 flat-fee entries hold a leftover rate (380); all have 0 hours, so none was billed as hours × rate. Their amounts are as typed.
- 9 invoice lines of type flat fee have a `unit_rate` that differs from their total (the leftover rate). The printed and emailed invoices never show it (a flat fee prints a dash), so nothing the client saw is wrong. Not changed: they are history; new and re-saved invoices write the line correctly.

## Immediate (the requester)

1. Deploy with web patch 653.

## Open

- **Tool call numbers:** the time entry `POST` (open to tools with `billing:write`) now stores a flat fee's rate as 0. Treated as a correction, not a change a tool could depend on, so `callNumber` was not raised. Raise it if the requester sees it otherwise (`apps/api/AGENTS.md`, "Call numbers").
- Billing plan invoices (B2) and the office state (C) are planned in the web task list (patch 653).
