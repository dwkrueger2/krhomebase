# Outstanding Task List: Web Patch 720

<small>Version 1.0</small><br>
<small>Updated Dec 23, 2026 10:04pm</small>

**Track:** Web  **Version:** 1.1.5  **Patch:** 720  **Patch date:** 12-23
**Previous list:** `Outstanding Task List_Patch719_12_23.md`
**Same change set:** repository patch 180 and API patch 152 (needs API 152). No migration.
**Asked for:** the requester, Dec 23, 2026: the Time & Fees plan (row selection, colors, "Reclassify Selected"), "Approved, build both stages as written. But add a review and update of the Help Tab. We need to describe the different billing entry types and preferably show the cards different colors and how they are used."

## Completed by this patch

- Time & Fees rows select as Windows Explorer selects files; double-click or Enter opens the entry; the footer totals the selection.
- **Reclassify Selected** and `ReclassifyDialog` in place of Move under a fee.
- Entry dialog header colors by entry type (`entryTypeBanners.ts`).
- Help tab: a card for each entry type in its color, selecting entries, and Reclassify Selected. Definitions: Time entry and Fee entry (now cards) removed, Billing status added. Step 1's card said "the correct Client 120 matter"; it now says "the client’s correct matter" (the spoken words did not change).
- Tests: `rowSelection.test.tsx`, `flatFeeWork.test.tsx`, `noCharge.test.tsx`. Web AGENTS 4.79.

## Still open

- Checked in a browser on a temporary page with made-up entries, light and dark; not deployed, and not checked signed in to KR Homebase.
- Found, not changed: in dark mode the Time & Fees rows (and the Help tab's step headers) keep their pale light-theme color, so their words are hard to read. The rows read `--kr-theme-table-row-background`, which the theme does not define.
- The requester to decide: a help tour for Time & Fees and Reclassify Selected (carried from web patch 714).
- Carried: record the `billing-time-entry` narration again; the Details dialog of a tool on kit 1.5.0 (web patch 718).
