# Outstanding Task List: Bulk Billing Entry Patch 8

<small>Version 1.0</small><br>
<small>Updated Dec 10, 2026 8:16am</small>

**Version:** 1.0.0  **Patch:** 8  **Patch date:** 12-10
**Previous list:** `07_Outstanding_Task_List_Patch007_12_03.md`
**Same change set:** Bulk Billing Entry tool 8 only. No KR Homebase change, no migration.

## Completed by this patch

- **The default billing status is Bill Next Invoice** (the requester, Dec 10, 2026). `billing-instructions.md` 1.6 (served as `01 Billing Instructions for the GPT.md`):
  - Rule 8: `Bill Next Invoice` when the notes do not say; `Delay Bill` when the notes say to bill later or hold, and for no-charge calls and texts unless the notes say otherwise.
  - Rule 17: `Delay Bill` is the usual status of a no-charge call or text, unless the notes say otherwise; `Not Billable` when the notes or the person say to keep it off the invoice. If the notes ask for `Bill Next Invoice` on one, the GPT writes `Delay Bill` and lists it under "Judgment calls", because KR Homebase refuses a 0-hour entry with that status.
- The example tells the same story: row 2 (Riley's call, no status in the notes) is now `Bill Next Invoice` in `example-entries.json` and `example-compliance.md` (totals and judgment call changed). Row 4 (the no-charge call) stays `Delay Bill`.
- `README.md` 1.5, "Rules it keeps", names the new default.
- Not changed: `src/lib/format.ts` (the allowed statuses and the 0-hour rule are the same; no default status is set in code) and the practice files (`practice-mistakes.json`, `practice-one-fails.json`), whose `Delay Bill` rows are still allowed.
- Checked: the example JSON parses; `pnpm.cmd run typecheck` passes. Not opened in KR Homebase.

## Next (the requester)

1. `pnpm.cmd run deploy:sandbox`, then download `01 Billing Instructions for the GPT.md` in the sandbox and check rule 8.
2. `pnpm.cmd run deploy:live`.
3. A GPT conversation that already holds the old file keeps the old rule: attach the new file in a new conversation.
