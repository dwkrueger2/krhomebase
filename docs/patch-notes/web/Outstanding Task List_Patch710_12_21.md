# Outstanding Task List: Web Patch 710

<small>Version 1.0</small><br>
<small>Updated Dec 21, 2026 11:37pm</small>

**Track:** Web  **Version:** 1.1.5  **Patch:** 710  **Patch date:** 12-21
**Previous list:** `Outstanding Task List_Patch709_12_21.md`
**Same change set:** repository patch 170 (migration 170) and API patch 142.
**Asked for:** the requester, Dec 21, 2026: "Let's move to the next stage of this project." (stage A2 of `docs/26_Flat_Fee_Work_Plan.md`), and "add, as one of the options near the top is EP work for estate planning work."

## Completed by this patch

- Matter dialog: **Flat fee work** (Hidden, Total hours or Work detail on invoices), sent only when changed; it counts for the Unsaved Changes Standard.
- Invoice editor: **Client sees work** in the details row (the matter's choice, or one of the three; a draft only; shown when a fee on the invoice has work). A fee with work shows "3.9 h work" in its Time cell.
- Print uses the invoice's choice, else its matter's.
- Billing Plans tab: each line adds its work's hours and value.
- Fee list: a fee on a billing plan starts with its phase's label (carried from patch 709).
- Time entry dialog: **EP Work** is the first activity category, its meaning in the option's tip.
- `apps/web/AGENTS.md` 4.71.

## Not done

- Not deployed; needs API patch 142 and migration 170.
- Not checked in the browser (the requester tests on the local server; a save there writes the live database).
- Help tours: none teaches the matter dialog or the invoice editor's details row, so no tour words changed.
