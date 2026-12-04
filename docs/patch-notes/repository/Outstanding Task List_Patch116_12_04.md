# Outstanding Task List: Repository Patch 116

<small>Version 1.0</small><br>
<small>Updated Dec 4, 2026 1:09pm</small>

**Track:** Repository  **Version:** 1.2.0  **Patch:** 116  **Patch date:** 12-04
**Previous list:** `Outstanding Task List_Patch115_12_04.md`
**Same change set:** repository 116, API 101, web 651. Migration 116.

## Completed by this patch

- **Billing plans** (the requester's plan, approved Dec 4, 2026; `docs/16_Billing_Plans_Plan.md` 1.0): a flat-fee engagement billed in parts. The parts are a deposit filled into the lines in order, then any part of each line, with the discount as the invoice's Write Off. API 101, web 651.
- Migration 116 (`billing_plan`, `billing_plan_line`), written and tested here, not applied: `docs/Schema_8.0/migrations/Migration_Patch116_12_04_billing_plan.sql`; `docs/Schema_8.0/README.md` 1.9.
- `packages/contracts`: `billingPlans.ts` (shapes, `allotPlanAmount`, `planPercentAmount`). Optional `planParts` on invoices and the invoice body, `plan` on time entries, `billingPlans` on the record.
- `packages/documents`: the plan parts and the **Billing plan** progress table on both invoice options and the invoice email (`planProgress.tsx`; `AGENTS.md` 1.5). The PDF stylesheet was rewritten (`pnpm documents:css`).
- Help: `docs/help-docs/Billing-Plans.md`.

## Immediate (the requester)

1. Commit and push this checkout.
2. **Apply migration 116 first** and verify it. The API reads the new tables on every client's billing record: an API deployed before the migration fails Billing for every client.
3. Deploy the API and web.
4. Make a test plan for a test client: a deposit by Percent, then By line, then void one invoice and see the plan unlock.

## Open

- A help tour for the Billing Plans tab: approved (the requester, Dec 4, 2026); waiting for the requester to say to start.
- An invoice has one Write Off. Several discount lines per invoice are not built.
- Trust is not part of plans.
- Carried from patch 115: the stage 5 watch is not yet seen on live data; Hello KRH and Chat Scraper have no list of calls; kit 1.4.0 is not uploaded to R2; the IT Overview lacks the two Bulk Billing Workers; `docs/patch-notes/README.md`, "Current lists", is out of date.
