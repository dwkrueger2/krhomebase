# Outstanding Task List: Web Patch 662

<small>Version 1.0</small><br>
<small>Updated Dec 6, 2026 10:40am</small>

**Track:** Web  **Version:** 1.1.5  **Patch:** 662  **Patch date:** 12-06
**Previous list:** `Outstanding Task List_Patch661_12_06.md`
**Same change set:** repository patch 124. No API change.

## Completed by this patch

### Date and time pickers in the working screens (plan `docs/16_Date_Time_Picker_Plan.md`, section 7; the requester, Dec 6, 2026)

- **The family moved** to `components/ui/date-time/`: `dateTimeRules.ts` (and its test), `KRMonthGrid`, `KRTimeBox`, `KRDateTimePopup`, `KRDatePicker` (the Accounting picker), `KRDateTimePicker` (the WorkStream picker), `KRTaskDuePicker`, `KRPickerKeys` (the key table and the help button and panel), `KRPickerLayer` (a pop-up drawn into the page body so a dialog does not cut it off), `pickerTones.ts`, `pickerHooks.client.ts`, `datePickers.test.tsx`. The `apps/test` copies are gone; the test page imports the family.
- **Keys:**
  - In the time box, Up and Down step an hour and Ctrl+Up and Ctrl+Down step a minute. Alt + and Alt − are gone, and Alt is no longer handled.
  - N is now (today in a date box).
  - No words are read in the typing line; letters are always keys.
- **Help:** an info button in the date picker's calendar and in the date and time pop-up opens the key table (`kr-picker-help-panel`; Escape closes only the panel).
- **Screens switched:**
  - Billing's five dates, through `AccountingDatePicker`, now a thin wrapper. MM/DD/YYYY stays on the wire.
  - The WorkStream work date: the composer, + AddActivity and Edit note.
  - The WorkStream filters' From and To (date only).
  - A task row's due date (`KRTaskDuePicker`).
  - These browser date boxes:
    - the new task's due date;
    - the date of birth and the formation date (both contact editor designs);
    - the matter's Opened;
    - bar admissions;
    - the pay-period start;
    - an employee document's Received;
    - the billing note test.
  - The Attendance time card is not changed.
- **Removed:** `WorkstreamWorkDate.client.tsx`, `workstreamWorkDate.ts` and its test; Billing's old key helpers in `accountingDate.ts` and their tests.
- **The WorkStream editor tour's** "when" step and the quick entry help name the new typing (`11/24 3pm`) and the info button.

### The contact editor's test design (`apps/test/client-editor-dialog`; the requester, Dec 6, 2026)

- **Clear input** resets the whole paste:
  - every pasted value goes back as it was saved;
  - the text goes;
  - the people in the text not yet created or chosen go.
- **Phones:**
  - **+ Phone** (new icon `addPhone`) adds a row, and the Fax box is gone.
  - Each row's list is Cell, Office, Home, Fax or Other, and each row has a bin.
  - The contact still holds two phone numbers and a fax. Choosing Fax moves the number into the fax, and leaving Fax moves it back to a phone.
  - Cell, Office, Home and Other are not saved.
- "This individual has a **KRHomebase** user account" (also in the Legacy editor).
- **The Default office list starts where the client number box starts** (measured in the browser: the same left edge).
- **The people column:**
  - **Ignore Other Contacts** on its band;
  - **Ignore this contact** under the person shown.
- **A likely duplicate asks first.** Create and relate on a person whose email, phone or whole name is already saved, or whose name is more than 80% like a saved contact's, opens "Create contact [name]?":
  - up to four contacts in a 2 by 2 grid, email and phone first;
  - **Oops - Don't Create** or **Yes - This is a new Person**.
  - The rules are in `personDuplicates.ts`, with tests.

## Checks

- `pnpm check`: see the report of this change set.
- `pnpm build:web`: see the report of this change set.
- In the browser (contact 306, nothing saved):
  - + Phone, the bin, Fax to Home moving the number;
  - paste, then Clear input putting the email and phone back;
  - the office alignment;
  - "Leave without saving?".
- The helper checked the pickers: N, Up and Down, Ctrl+Up and Ctrl+Down, Alt+Down, the help panel, dark, and the WorkStream chip. Once, two Ctrl+Down presses moved only one minute; it did not happen again.
- Not tried in the browser: the people column and the duplicate question (Read with AI writes usage rows).

## Immediate (the requester)

1. Deploy (web only; no API change, no migration): `pnpm deploy:hotDelay3`.
2. Commit.

## Open

- **Date of birth now refuses a date after today** (plan section 7, open item 1).
- **A task row's due button saves on each key** (T, N, + and −); "Pick a date..." saves once, on Done.
- **Escape in the WorkStream pop-up** puts back the time it opened with (it only closed before).
- **Phone kinds** other than Fax are not saved (API patch 108 list).
- Stage D7 (Attendance's typed times) is not started.
- Carried from web patch 661: see that list.
