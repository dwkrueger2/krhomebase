# Outstanding Task List: Web Patch 712

<small>Version 1.0</small><br>
<small>Updated Dec 22, 2026 9:55am</small>

**Track:** Web  **Version:** 1.1.5  **Patch:** 712  **Patch date:** 12-22
**Previous list:** `Outstanding Task List_Patch711_12_22.md`
**Same change set:** none (no API change; the spoken script's words are in contracts).
**Asked for:** the requester, Dec 22, 2026: the entry dialog "is not showing that it is locked when it is attached to an invoice"; Flat Fee Work "do need to be different"; the info mark "is causing the selection to change"; a double-click in the invoice editor "pops up inside the invoice dialog". Plan approved, with the info box opened on click.

## Completed by this patch

- Flat Fee Work: pale Sea Teal banner with a teal left bar, and "- FFW" after the title.
- Assigned FFS info mark: opens a box with the requester's text on click (tip: "Click for more information"); it no longer changes the select, and it works on a read-only entry.
- Lock beside the entry's id whenever the entry is on an invoice (Flat Fee Work: when its fee is), naming the invoice and whether it is a draft or locked; a click opens the invoice. Attached: Move and Delete are off with the reason as their tip. On a locked invoice: read only, Cancel reads Close. The separate Read only badge now shows only for a billing reader.
- The invoice editor passes the invoice to the entry dialog (before, the dialog never knew it was on one), and a double-click opens the entry in its own window; when the browser blocks the window, the dialog is drawn over the page (portal, z 60), not inside the invoice dialog.
- A close X at the top right of the dialog.
- Help tour `billing-time-entry` version 2 (with its change line) and its spoken script updated together.
- docs/26 1.4: stage A7, work shown or left out per invoice (choice (a)), planned.
- Tests: six new cases in `flatFeeWork.test.tsx`.

## Not done

- Not checked in the browser (this session's browser is not signed in). Check the teal banner, the lock and the pop-out from the invoice editor on the local server.
- Stage A7 (choose which work shows under its fee on one invoice) is planned only.
- The spoken script is not recorded (`pnpm narrations:record`). Not deployed.
