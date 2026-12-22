# Outstanding Task List: Repository Patch 170

<small>Version 1.0</small><br>
<small>Updated Dec 21, 2026 11:37pm</small>

**Track:** Repository  **Version:** 1.2.0  **Patch:** 170  **Patch date:** 12-21
**Previous list:** `Outstanding Task List_Patch169_12_21.md`
**Same change set:** API patch 142 and web patch 710.
**Asked for:** the requester, Dec 21, 2026: "Let's move to the next stage of this project." (stage A2 of `docs/26_Flat_Fee_Work_Plan.md`), with EP Work as an activity category near the top.

## Completed by this patch

- Migration 170 (`docs/Schema_9.0/migrations/Migration_Patch170_12_21_flat_fee_work_view.sql`): `matter.included_work_view` and `invoice.included_work_view`, opening with its own `kr_schema_migration` row. Schema pages `table_matter.html` and `table_invoice.html` list the columns.
- Contracts: `includedWork.ts` (the three views, labels, the note, `includedWorkViewOf`, `readIncludedWorkView`); the matter, invoice and record shapes; EP Work.
- Documents: Total hours and Work detail print under each fee and plan phase in both invoice options, the plan invoice and the email (HTML and text); Hidden prints nothing; totals unchanged. `pnpm documents:css` was run. Tests: `includedWork.test.tsx` (7). `packages/documents/AGENTS.md` 2.0.
- `docs/26_Flat_Fee_Work_Plan.md` 1.3: stage A2 built.

## Not done

- Migration 170 not applied (the requester applies it).
- Not deployed. The tool sandbox (`krhomebase-sandbox-api`) shares the contracts and goes with the main deploy.
- Stages A3 to A6.
