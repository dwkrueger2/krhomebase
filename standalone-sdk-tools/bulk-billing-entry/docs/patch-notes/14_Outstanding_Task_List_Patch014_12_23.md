# Outstanding Task List: Bulk Billing Entry Patch 14

<small>Version 1.0</small><br>
<small>Updated Dec 23, 2026 7:35pm</small>

**Version:** 1.0.0  **Patch:** 14  **Patch date:** 12-23
**Previous list:** `13_Outstanding_Task_List_Patch013_12_23.md`
**Same change set:** none. It uses `noChargeReason` of KR Homebase API patch 150. No change to KR Homebase, no migration.
**Asked for:** the requester, Dec 23, 2026: No Charge and Pro Bono time entries, stage 3: add the two kinds with real hours, keep 0 hours only when the notes give no time, and do not repeat the time in the description.

## Completed by this patch

- `src/lib/format.ts`: kinds `"No Charge"` and `"Pro Bono"`: hours above 0, amount 0, a rate or null (the usual rate), any of the three statuses, on no fee. A warning when a description repeats the length of the work, and when a Time entry of 0 hours gives a length in its description. A 0-hour no-charge entry is accepted as before.
- `src/lib/homebase.ts`, `src/lib/run.ts`: sent as kind Time with `noChargeReason`. The "already in Billing" warning compares the description of every 0.00 entry, so two short calls on one day are not taken for the same one.
- `src/lib/practice.ts`, `HistoryTab.tsx`, `PracticeBilling.tsx`: the reason is kept and shown after the billing status, "Bill Next Invoice (Pro Bono)".
- `billing-instructions.md` 2.0: rules 5, 6, 8, 11 and 17, the format table, the report's totals and check 4. The example notes, JSON and report have a No Charge call, a Pro Bono explanation and a no-charge text with no time.
- `README.md` 1.7: the two kinds, and Flat Fee Work and expenses (carried from patch 13).
- Checked: `pnpm.cmd run typecheck`; both builds (written outside the repository); a check outside the repository that ran the tool's own code against KR Homebase's entry rules (`toolTimeEntryProblem`): the example is accepted whole and its totals match the example report, every status is accepted for both kinds, mistakes are refused before anything is sent, and the example and practice files of patch 13 send the same entries as before. Not checked on screen or with the real GPT.

## Still open

- The sandbox's own memory (`src/lib/practice.ts`) records Flat Fee Work as kind Time and keeps no `includedIn` (carried).
- The tool kit's guide does not describe `noChargeReason` yet. It waits for the next kit version.

## Next (the requester)

1. KR Homebase's API and web app, patches 151 and 719, go live first: an older API does not know `noChargeReason`. Then the tool sandbox (`krhomebase-sandbox-api`).
2. `pnpm.cmd run deploy:sandbox`, one practice run with a file from the GPT, then `pnpm.cmd run deploy:live`.
3. People download the instructions and the example again: copies saved before this patch still write no-charge work as 0 hours.
