# Outstanding Task List: Bulk Billing Entry Patch 6

<small>Version 1.0</small><br>
<small>Updated Dec 3, 2026 7:46am</small>

**Version:** 1.0.0  **Patch:** 6  **Patch date:** 12-03
**Previous list:** `05_Outstanding_Task_List_Patch005_12_03.md`
**Same change set:** repository 108, API 94, web 643, tool kit 10 (guide only), Bulk Billing Entry tool 6. No migration.

## Completed by this patch

- **No-charge calls and texts may be Delay Bill at $0.00** (the requester). Not Billable still works. Bill Next Invoice at 0 hours is refused.
- **`billing-instructions.md` 1.5** tells the GPT to use Delay Bill for them. The JSON example and the example report follow.
- Tried in a local sandbox with made-up client 901: checked, saved and listed. Not tried on live data.

## Next (the requester)

1. Deploy the KR Homebase API first (patch 94); the older API refuses these entries.
2. `pnpm.cmd run deploy:sandbox`, then `pnpm.cmd run deploy:live`.
3. Give the GPT the new file 01.
