# Outstanding Task List: Web Patch 660

<small>Version 1.0</small><br>
<small>Updated Dec 5, 2026 8:00pm</small>

**Track:** Web  **Version:** 1.1.5  **Patch:** 660  **Patch date:** 12-05
**Previous list:** `Outstanding Task List_Patch659_12_05.md`
**Same change set:** repository patch 122. No API change.

## Completed by this patch

Everything below is in `apps/test` and the development-only `/test` page. Nothing in the deployed app changes.

- **The contact editor's test design** (the requester, Dec 5, 2026, points 2 to 7):
  - **Boxes sized to what they hold.** Each row is a label and a line of boxes, each as wide as its value needs. Short labels sit between them (Born, SSN, Website, Phone 2, Fax, Suite, State, ZIP). A person's card is about 470px tall (was 535).
  - **Width check** (`apps/test/checks/fieldWidthCheck.client.ts`). A box more than twice as wide as its expected text and over 100px too wide gets a dashed red outline, a line under the card and a log line. Checked in the browser: an email box forced to 600px was flagged, and the flag cleared when it was put back.
  - **The client account comes first,** with the Default office on the same line.
  - **Save Changes is Active Blue** with white text. Under the pointer it turns Firm Navy with a 1px shadow (100ms).
  - **Darker text.** Values are 600 weight, and the lines saying what the paste and the AI did use the text color.
  - **Re-apply.** After Revert all, the button reads **Re-apply (n)** and puts the pasted values back, marked again (`undoAll`, `reapplyAll`, with tests).
  - **The address folds** behind one summary line. **+ Add address** shows where a second address would go; it is off.
- **The `/test` page** (`app/test/page.tsx`). It is a door to `apps/test/route/TestIndex.client.tsx` under `pnpm dev`; a production build gives the 404 page.
- **Date and time pickers.** Every picker in use today is drawn side by side on `/test` (`apps/test/date-time-pickers`). The plan is `docs/16_Date_Time_Picker_Plan.md` (repository patch 122).
- Guide: `apps/web/AGENTS.md` 4.21 (boundary rule 6).

## Immediate (the requester)

1. Look at `/test` and the contact editor's **Test design** under `pnpm dev`. `pnpm dev` writes the live database; Save Changes in the test design is a real save.
2. Commit. A deploy changes nothing on screen, since none of this is built, so it can wait for the next one.

## Open

- **The date picker plan's decisions** (`docs/16_Date_Time_Picker_Plan.md`, section 5): which "today", + and − for a day, the minute keys (Ctrl + and Ctrl − replace the browser's zoom), the calendar, Billing's MM/DD/YYYY, and date of birth.
- **More than one address or phone** needs an API change: the contact editor and the API carry one address and three phone slots. The database already holds many (`individual_address` and `individual_contact_method` with `is_primary`). Plan it before building.
- Steps 2 to 5 of the contact editor's test design: the people in the text in a side column; the paste box on one row; clarify; polish.
- DESIGN.md still names Signal Orange for Save Changes. It changes when the test design moves into `apps/web`, if the blue is kept.
- In the test design, pasted text not yet applied does not count as unsaved work.
