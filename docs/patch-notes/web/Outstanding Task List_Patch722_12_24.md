# Outstanding Task List: Web Patch 722

<small>Version 1.0</small><br>
<small>Updated Dec 24, 2026 10:05am</small>

**Track:** Web  **Version:** 1.1.5  **Patch:** 722  **Patch date:** 12-24
**Previous list:** `Outstanding Task List_Patch721_12_24.md`
**Same change set:** none. The API and repository tracks are unchanged. No migration.
**Asked for:** the requester, Dec 24, 2026: "Build the tour" (Time & Fees and Reclassify Selected; carried from web patches 714 and 720).

## Completed by this patch

- Help tour **Time & Fees** (`billing-time-fees`, six steps): filters, Add billing entry, selecting and opening entries, + Work, the totals, Reclassify Selected. Steps for parts not on the screen are left out.
- Help tour **Reclassify Selected** (`billing-reclassify`, five steps): include, remove, what it does to the bill, the entries, the save. It opens before the tab's tour.
- A tour flag at the end of the Time & Fees header, and beside the X of Reclassify Selected.
- New markers: `time-fee-add-entry`, `time-fee-add-work`, `time-fee-reclassify`, `time-fee-row-cells`, `time-fee-footer`.
- Web AGENTS 4.81; the trainer brief 1.6.

## Still open

- Checked in a browser on a temporary page with made-up entries, light and dark, started from the flag; not checked signed in to KR Homebase, and the first-time opening by itself was not watched. Not deployed.
- Neither tour is read aloud. The requester to decide which tour gets a voice next (carried from patch 721).
- Carried from patch 720: in dark mode the Time & Fees rows (and the Help tab's step headers) keep their pale light-theme color, so their words are hard to read; the rows read `--kr-theme-table-row-background`, which the theme does not define.
- Carried: the Details dialog of a tool on kit 1.5.0 (web patch 718).
