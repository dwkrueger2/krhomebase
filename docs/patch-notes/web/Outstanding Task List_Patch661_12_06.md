# Outstanding Task List: Web Patch 661

<small>Version 1.0</small><br>
<small>Updated Dec 6, 2026 12:51am</small>

**Track:** Web  **Version:** 1.1.5  **Patch:** 661  **Patch date:** 12-06
**Previous list:** `Outstanding Task List_Patch660_12_05.md`
**Same change set:** API patch 108, repository patch 123.

## Completed by this patch

### The deployed app (needs API patch 108)

- **Other addresses reach the browser.** The contact list carries `otherAddresses` (`types.ts`, `contactsStore.client.ts`); a cache written before is reloaded in full once (`cacheLacksNewFields`). The Legacy editor shows none of them yet and sends nothing, so its saves do not change them.
- `ContactEditDialog` sends `otherAddresses` only when the draft's list differs from the saved one (`otherAddressesMatch`, `draftsMatch`), and names the field in a refused save (`contactSaveProblems.ts`).
- New icon `addAddress` (a house with a plus) in `KRHomebaseIcon`.
- Test: `contacts.test.tsx` (other addresses from the API, in the draft, in `draftsMatch`).

### The contact editor's test design (`apps/test/client-editor-dialog`; the requester, Dec 6, 2026)

- **The paste box** is a 150 by 76 square. Once text is in it, it becomes the button **Input received - click to view**, which opens a pop-up half the card's width and height (scrolls; **Clear input**, and the X icon to close; Escape closes only the pop-up).
- **Read again after a new paste.** Emptying the box and pasting again reads the new text (`takePasteText` forgets the last reading when the box is emptied).
- **Two columns on top:** on the left the paste square with Read with AI and Revert all (or Re-apply) beside it; on the right the client account (Is Client, its number, Is Attorney for a person, Default office).
- **One grid** for every section (88px label, 262px, 60px, the rest), so the boxes line up from row to row.
- **Phone kinds:** each phone has a list (Cell, Office, Home, Fax, Other) in place of the word Phone. The kind is not saved yet (its tip says so).
- **Frames:** email and phones, and the addresses, have the Legacy editor's darker rounded frame.
- **More addresses:** the house-with-plus icon (with its tip) adds an "Address n" row, up to 5, each with a wastebasket. They are saved with the contact (API patch 108).
- The two hint lines ("not saved", "sent to the firm's AI model") are tips now.
- **A new person from the text** (Read with AI) is shown in a column of its own: an Active Blue frame and the band "New contact n of m", with a line saying it is a different person from the one being edited, and the form dimmed behind it.

### Date and time pickers (`apps/test/components/date-time-pickers`; plan `docs/16_Date_Time_Picker_Plan.md`, section 6)

- **The page** `/test/components/date-time-pickers` (`app/test/components/date-time-pickers/page.tsx`, a development-only door; a production build gives the 404 page). The `/test` index links to it.
- **The orange T** in the browser tab on every `/test` page (`apps/test/route/useTestFavicon.client.ts`).
- The gallery moved from `apps/test/date-time-pickers/` to `apps/test/components/date-time-pickers/`.
- **Built:** `KRDatePicker` (the Accounting picker, condensed calendar), `KRDateTimePicker` (the WorkStream picker; date only for the Filters), `KRTaskDuePicker`, over `dateTimeRules.ts`, `KRMonthGrid`, `KRTimeBox`, `KRDateTimePopup` and `pickerTones.ts`. Central Time; + − a day or an hour, Alt + − a minute. Tests: `dateTimeRules.test.ts` (22), `datePickers.test.tsx` (5).
- Not used by any working screen. The Attendance time card's picker is unchanged.

- Guides: `apps/web/AGENTS.md` 4.22 (boundary rule 6), `apps/test/README.md` 1.2.

## Checks

- `pnpm check` passed (every package; 1,017 web tests).
- `pnpm build:web` passed; none of the `apps/test` code is in the built Worker (searched for the pickers' and the test page's own names).
- In the browser (contact 306, nothing saved): paste, the button and pop-up, Clear input, Revert all and Re-apply, the same text pasted again, Add address and remove, Close. The date pickers: every key and the Dark switch.
- Not tried in the browser: the new-person column (Read with AI writes usage rows); Alt pressed alone in the time box in Chrome on Windows.

## Immediate (the requester)

1. Deploy with API patch 108: `pnpm deploy:hotDelay3` (the API goes first). No migration.
2. Commit.

## Open

- **Phone kinds are not saved.** The API holds an Office, a Cell (Additional phone) and a Fax slot. Saving a kind for each number needs an API change (API patch 108 list).
- **The Legacy editor** does not show other addresses.
- **Date picker decisions** (plan section 6, "Open"): M, H, Y, R go to the first or end of the month or year before stepping (the deployed one steps); words typed from scratch in the typing line; Escape cancels; Down in the time box; Alt alone in Chrome.
- **Stage D4** of the plan: move the pickers to `apps/web/components/ui/date-time/` and replace Billing's accounting date, on the requester's word.
- DESIGN.md still names Signal Orange for Save Changes (the test design uses Active Blue).
- In the test design, pasted text not yet applied does not count as unsaved work.
- Carried from web patch 660: see that list.
