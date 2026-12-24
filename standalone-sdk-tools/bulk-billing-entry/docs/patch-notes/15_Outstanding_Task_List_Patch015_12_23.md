# Outstanding Task List: Bulk Billing Entry Patch 15

<small>Version 1.0</small><br>
<small>Updated Dec 23, 2026 9:38pm</small>

**Version:** 1.0.0  **Patch:** 15  **Patch date:** 12-23
**Previous list:** `14_Outstanding_Task_List_Patch014_12_23.md`
**Same change set:** none. No change to KR Homebase, no migration.
**Asked for:** the requester, Dec 23, 2026: a clearer warning when a description mentions a time, and the rows with a warning highlighted in pale orange.

## Completed by this patch

- `src/lib/format.ts`: the warning names the time in the description and the hours the entry reports, and asks to double-check that they do not conflict. The same for an entry of 0 hours.
- `src/components/Wizard.tsx`: every warning starts "Warning (you can still save)."
- `src/components/EntriesTable.tsx`: an entry with a warning is a pale orange row with a Signal Orange left edge and a "Check" label whose tip is the warning, in Validate, Inject and Review. A line under the table says what orange means.
- `README.md` 1.8.
- Checked: `pnpm.cmd run typecheck`, both builds (written outside the repository), and the table drawn in a browser with a made-up file. Not checked inside KR Homebase.

## Still open

- Carried from patch 14: the sandbox's own memory records Flat Fee Work as kind Time and keeps no `includedIn`; the tool kit's guide does not describe `noChargeReason` yet.

## Next (the requester)

1. `pnpm.cmd run deploy:sandbox`, then `pnpm.cmd run deploy:live`. Reload KR Homebase after it: a tool page already open keeps the old code.
