# Outstanding Task List: Repository Patch 154

<small>Version 1.0</small><br>
<small>Updated Dec 9, 2026 8:09pm</small>

**Track:** Repository  **Version:** 1.2.0  **Patch:** 154  **Patch date:** 12-09
**Previous list:** `Outstanding Task List_Patch153_12_09.md`
**Same change set:** API patch 131 and web patch 697. **Migration 154** (`docs/Schema_9.0/migrations/Migration_Patch154_12_09_time_entry_workstream_link.sql`).
**Asked for (the requester, Dec 9, 2026, bug entries B002 and B003 of `krh_open_bug_reports.md`, with the answers in `docs/21_WorkStream_WIP_Plan.md` section 5):**
- B002: Entry Context's billing button opens the one billing entry dialog with the note's words (no AI); the microphone and Tidy sit beside Billing description, Tidy does the AI work and marks the fields it changed (orange dashed, blue text); the same dialog from Time & Fees' Add, with no WSID; an entry can be deleted until it is locked to an invoice.
- B003: a small WIP button beside the WSID of a note with a billing entry (WIP+ for several) opens the dialog; the filter's "Work In Progress" becomes "WIP" in a brighter yellow and shows the billing entries made, grouped by person, client and day, each row opening the client's Time & Fees.
- Q3: the note is saved first, with "WS Note Saved". Q4: several entries from one note are allowed; the dialog shows its WSID; Read only moves to the header.

## Completed by this patch

- Migration 154: `time_entry.workstream_activity_id` and its index (tracks itself in `kr_schema_migration`).
- Contracts: `WorkstreamLinkedTimeEntry` and `timeEntries` on an entry; `wsid` on a time entry and its bodies; `BillingWipQuery`, `BillingWipGroup`, `BillingWipData`, `BILLING_WIP_DAYS_MAX`; the WIP colors in `BUILT_IN_THEME` (#f2c94c, #4a3f12, #ffe9a3).
- `docs/21_WorkStream_WIP_Plan.md` 1.2 (section 5.5); root `AGENTS.md` 2.74.
- The API and web lists 131 and 697 hold the rest.

## Not done

- Tasks from a billing entry (answer 7, later); no link for time entries made before this patch (answer 6).
- A firm theme or personal colors saved with the old WIP orange keep it until changed in the theme editors.
- The browser check waits for the requester's sign-in in the browser pane; a click-through would write a WorkStream note and a time entry to the live database.
- Schema 9.0 pages: regenerate after migration 154 is applied (`docs/Schema_9.0/README.md`, "Regenerating").

## Immediate (the requester)

1. Apply migration 154 (commands in the migration file's header), and verify it.
2. Then `pnpm deploy:hotDelay3` (the API of patch 131 reads the new column).
