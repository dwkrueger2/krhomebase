# Date and Time Picker Plan

<small>Version 1.3</small><br>
<small>Updated Dec 6, 2026 1:51pm</small>

**Status:** stages D1 to D6 built (Dec 6, 2026). The family lives in `apps/web/components/ui/date-time` and is used by every working screen that took a date, except the Attendance time card (D7, not started). The development page `/test/components/date-time-pickers` draws the family and its key table; the old pickers it showed beside them are gone. Section 7 holds the requester's second set of decisions (Dec 6, 2026), the keys as built now and the screens changed; it replaces section 6's key table where they differ.

**The request** (the requester, Dec 5, 2026, in summary):
- Find every place the app takes a date and plan one picker, or one family of pickers, to replace them.
- The accounting date picker behaves well (`billing-time-fee-date` in the time and fee dialog).
- The look of the WorkStream work date editor (`workstream-work-date-editor`) is good, but its time box does not behave like the accounting date picker.
- The time box should also take + and − to step the hour and Ctrl + and Ctrl − to step the minutes, as well as the date letters.

## 1. Where dates are entered today

There are three kinds of picker. A fourth, the task due date, wraps the browser's own box. No page uses the browser's own `time` or `datetime-local` box.

| Kind | Component | Used in | Takes | Value |
|---|---|---|---|---|
| **Accounting date** | `AccountingDatePicker` (`features/billing`) | Time and fee (`billing-time-fee-date`), the invoice date, Bill from plan, the register entry, Post Payment's posting date | date | MM/DD/YYYY text |
| **Work date and time** | `WorkstreamWorkDate` (`features/communications`) | The WorkStream entry editor (`workstream-work-date-editor`) | date and time | ISO time in UTC, or Now (null) |
| **Browser date box** | `<input type="date">` | Date of birth and formation date (contacts), matter opened, task create, bar admissions, pay period, employee documents, the WorkStream filters' From and To, the billing note test | date | YYYY-MM-DD |
| **Task due date** | `TaskDueCell` (`features/tasks`) | The task lists, the task card, the WorkStream task strip | date | YYYY-MM-DD, or none |
| **Typed time** | text boxes read by `parseTypedTime` (`features/timekeeping`) | Attendance time card cells, Missed punch | time on a known day | ISO time in UTC, in the firm's zone |

### The keys each one reads

- **Accounting date:**
  - T: today.
  - M and H: a month back and a month ahead.
  - Y and R: a year back and a year ahead.
  - Typing 1204, 120426, 12/4/2026 or 2026-12-04 is rewritten as MM/DD/YYYY on leaving.
  - **It has no + or − today.** QuickBooks uses those keys for a day back and a day ahead, and an older version had them.
  - Its calendar is the browser's own calendar.
- **Work date and time:**
  - In the pop-up, type "11/24 3pm" or "yesterday 9am" and press Enter.
  - The time box reads 4:02 PM, 4pm, 16:02 or 9a, and the Down arrow opens a half-hour list.
  - No letter keys and no + or −.
  - It never takes a time after today.
  - Its calendar is its own month grid.
- **Browser date box:** the browser's own keys (arrows step the part in focus). No T, no words.
- **Task due date:** the quick choices Today, Tomorrow, Next week and No date, then a browser date box.
- **Typed time (Attendance):** needs am or pm ("11:59 PM", "830p").

### What does not agree

1. **Value formats.** Billing uses MM/DD/YYYY. Most other places use YYYY-MM-DD. The work date and Attendance use ISO time in UTC.
2. **Today.** The browser's own day (Tasks, Billing, WorkStream); a fixed `America/Chicago` (`chicagoToday` in the matter editor, the IT screens); the firm's time zone setting (Attendance).
3. **Time parsing.** Attendance needs am or pm and reads "830p". WorkStream reads 24-hour time and does not read "830p".
4. **Errors.** Red with `aria-invalid` (the accounting date, Attendance), an orange border (WorkStream), a Save that stays off (Tasks), or nothing at all (the browser boxes).
5. **Calendars.** The browser's (the accounting date, the browser boxes) or WorkStream's own month grid.
6. **Future dates.** Refused by the work date and the posting date; taken everywhere else.
7. `dateInputValue` is written twice in the contact editor files.

## 2. The proposal: one family over one set of rules

- **One rules module.** It reads typed dates and times, applies the keys, gives "today" in one zone, formats, and checks limits. It joins `accountingDate.ts`, `workstreamWorkDate.ts` and `timeInput.ts`, with their tests. Pure functions with tests beside them, as now.
- **Three parts drawn from it:**
  - **Date picker:** a text box with the keys, and the WorkStream month grid as its calendar in place of the browser's.
  - **Time box:** the WorkStream time box with the keys below and the half-hour list.
  - **Date and time picker:** the WorkStream chip and pop-up, with the date picker and the time box inside.
- **One look.** Error, focus, hover and disabled states follow DESIGN.md. Every picker carries a `data-kr-element`.
- **Options each screen sets:**
  - the earliest and latest date (no future for the work date and the posting date);
  - quick choices (Tasks' Today, Tomorrow, Next week; WorkStream's Now and Yesterday);
  - "no date" allowed or not;
  - read only, and locked.
- **The value stays what each screen sends today.** The picker holds YYYY-MM-DD (or ISO for date and time). The Billing screens turn it into MM/DD/YYYY until the requester decides otherwise (Billing's contracts already take both forms). No API change.

### The keys (proposed)

| Key | In a date box | In a time box |
|---|---|---|
| T | today | now |
| M, H | a month back, a month ahead | (the date part's keys still act on the day) |
| Y, R | a year back, a year ahead | (as M and H) |
| + (also =), − | a day ahead, a day back | an hour ahead, an hour back |
| Ctrl + , Ctrl − | (nothing; the browser's zoom) | a minute ahead, a minute back (see decision 3) |
| Up, Down arrows | as + and − | as + and − |
| Enter | apply | apply |
| Escape | close the calendar, else put the value back | as for a date |

## 3. Stages

Each stage is shown on `/test` beside the old pickers before any screen changes. A stage moves into `apps/web` only on the requester's word.

| Stage | Does |
|---|---|
| D1 | The rules module and its tests: parsing (every form the old pickers read), keys, today, limits. In `apps/test/components/date-time-pickers`. Done (web patch 661). |
| D2 | The date picker on `/test`, beside the accounting date. Done (web patch 661). |
| D3 | The time box, and the date and time picker, on `/test`, beside the work date. Done (web patch 661). |
| D4 | Move into `apps/web/components/ui/date-time/`. Replace the accounting date in Billing's five places: same value and same keys, plus + and −. Done (Dec 6, 2026; section 7). |
| D5 | Replace the WorkStream work date. Its look stays; its time box gains the keys. Done (Dec 6, 2026; section 7). |
| D6 | Replace the browser date boxes, one screen at a time (contacts, matters, tasks, users, firm, employee documents, the WorkStream filters). Done (Dec 6, 2026; section 7), with the task due date. |
| D7 | Attendance's typed times, if the requester wants them in the family. |

## 4. Risks

- **Ctrl + and Ctrl − zoom the page** in every browser. A focused box can stop that in Chrome and Edge, but a person who uses those keys to zoom loses them while in the box. Decision 3 offers other keys.
- **On a US keyboard, + is Shift and =,** and the number pad has its own + and −. All of them are read.
- **A − typed in a date box** could also be part of a typed date ("2026-12-04"). The key steps the day only when the box holds a whole date and the text is selected, or the caret is at the end; otherwise it is typed. This needs testing in D2.

## 5. Decisions for the requester

1. **Which "today":** the firm's time zone setting (as Attendance), or the browser's own day (as Billing and Tasks)?
2. **+ and − in a date box:** a day ahead and a day back (QuickBooks)?
3. **Minutes:** Ctrl + and Ctrl − as asked, knowing they replace the browser's zoom inside the box? Or Shift + and Shift −, or Alt + and Alt −? And by 1 minute, 5 or 15?
4. **The calendar:** WorkStream's own month grid everywhere, in place of the browser's?
5. **Billing's MM/DD/YYYY:** keep it on the wire for now (no change), or move Billing to YYYY-MM-DD later?
6. **Date of birth and other far-back dates:** keep the browser box (its year part is quick for old years), or use the new picker with Y and R?

## 6. The requester's decisions and what was built (Dec 6, 2026, web patch 661)

**Decisions** (the requester, Dec 6, 2026):

1. **Today is Central Time (Dallas).** Every picker reads today and now in `America/Chicago`.
2. **+ and −** step a day in a date box and an hour in a time box. **Alt + and Alt −** step a minute in a time box. Ctrl + and Ctrl − stay the browser's zoom everywhere.
3. **The Accounting picker comes first,** with a condensed calendar (less padding on the days). The browser date boxes and the date of birth use it.
4. **The WorkStream picker is its own component** with the same T, M, H, Y, R and + − keys. Adding and editing an entry use the same one. The WorkStream Filters use it without the time.
5. **The task due date** keeps Today, Tomorrow, Next week and No date; its last choice opens the WorkStream picker.
6. **Each picker has its own file** in a components folder.
7. **The Attendance time card's picker** (`attendance-time-card-table-KRModuleCard`) is not changed.

**Built** in `apps/test/components/date-time-pickers/`:

| File | What it is |
|---|---|
| `dateTimeRules.ts` (and its test) | The rules: parsing, the keys, today in Central Time, limits. Reuses Billing's `parseAccountingDate`, WorkStream's clock reading and Tasks' due choices by import. |
| `KRMonthGrid.client.tsx` | The condensed month grid shared by every picker (20px days, 1px gaps, month and year lists). |
| `KRDatePicker.client.tsx` | The Accounting picker: a typed box with the keys and the grid. Value `YYYY-MM-DD` or empty. |
| `KRTimeBox.client.tsx` | The time box: + − an hour, Alt + − a minute, the half-hour list from its ▾ button. |
| `KRDateTimePopup.client.tsx`, `KRDateTimePicker.client.tsx` | The WorkStream picker: the chip and pop-up. With a time its value is ISO in UTC (or null for Now); `withTime={false}` gives `YYYY-MM-DD`. |
| `KRTaskDuePicker.client.tsx` | The task due menu, its last choice opening the WorkStream picker. |
| `pickerTones.ts`, `pickerHooks.client.ts` | Two looks (`page`, which follows light and dark through `--kr-theme-*`, and `work`, WorkStream's dark Communication Colors), today, and a press outside. |
| `DateTimePickerGallery.client.tsx`, `DateTimePickersPage.client.tsx`, `DatePickerGallery.client.tsx` | The test page: one card per picker, the key table, a Light and Dark switch, and the old pickers underneath. |

**The keys as built** (they replace section 2's table):

| Key | Date box (also the typing line and the grid) | Time box |
|---|---|---|
| T | today | now |
| M, H | first, end of the month; pressed again, the month before, after | typed (for am and pm) |
| Y, R | first, end of the year; pressed again, the year before, after | typed |
| + (also =, number pad +), Up | a day ahead | an hour ahead (midnight moves the date) |
| − (also number pad −), Down | a day back | an hour back |
| Alt + , Alt − (and Alt Up, Down) | left to the browser | a minute ahead, back |
| Ctrl + , Ctrl − | the browser's zoom | the browser's zoom |
| Enter | takes the typed text | takes the typed time |
| Escape | closes the calendar, else puts back the date the box had | puts back the typed time; again, closes the pop-up and puts back its first value |

- A − typed while a date is being typed is typed; it steps only when the box is empty, all selected, or holds a whole date with the caret at the end.
- A two-digit year falls in the past when this century's year would be after the latest date allowed, so `4/12/61` is 1961 for a date of birth.

**One picker or a family?** A family: one shared core (the rules, the grid, the time box, the pop-up, the tones) and three thin components. Light and dark need no option (the `page` tone follows the theme). What differs is how each opens and what it gives back (a typed `YYYY-MM-DD`, a chip with ISO or Now, a menu with a date or none); one component with a variant option would carry those different values behind one list of options, which is harder to read and test. At stage D4 the core and the three components move together to `apps/web/components/ui/date-time/`.

**Open, for the requester:**

1. **M, H, Y and R now differ from the deployed accounting picker,** which moves a month or year back and ahead. The new ones go to the first or end of the month or year first (QuickBooks), then step. Keep them?
2. **Words in the typing line:** a letter acts as a key while the line is empty or all selected, so "yesterday 9am" cannot be typed from scratch (pasted words still work; T then −, or Yesterday, do the same). Or keys in the grid only?
3. **Escape cancels** the pop-up (puts back the value it opened with); WorkStream's pop-up only closes today.
4. **Down in the time box** is now an hour back, so the half-hour list opens only from its ▾ button (Down opened it in WorkStream).
5. **Alt alone** in the time box: whether pressing and releasing it still moves focus to Chrome's menu needs a try in Chrome on Windows.

## 7. The second decisions, stages D4 to D6 (Dec 6, 2026)

**Decisions** (the requester, Dec 6, 2026; they answer section 6's open items and replace its key table):

1. **The time box:** Up and Down step an hour; **Ctrl+Up and Ctrl+Down step a minute**. Alt + and Alt − are gone, and Alt is not handled at all (section 6, open item 5, no longer applies). + and − still step the hour. The browser keeps Ctrl + and Ctrl − (zoom), Alt+Down (opens a date box's calendar), Tab, Home, End, Ctrl+A, C, V, X and Z, and plain Left and Right; a box calls `preventDefault` only for a key it uses.
2. **No words in the typing line.** "yesterday 9am" and the like are no longer read; the typing line and the date boxes take typed dates and times only (`1204`, `12/4/2026`, `11/24 3pm`, `2026-11-24 15:00`). The letters T, M, H, Y, R and N are always keys (section 6, open item 2).
3. **N is now.** In a time box and in the WorkStream date and time pop-up, N gives now (the WorkStream pop-up's own Now value when it has one, else the current time). In a date box, N is today, as T.
4. **M, H, Y, R, Escape and Central Time stay as built** (section 6, open items 1 and 3).
5. **Help:** the key table below is drawn by one component, `KRPickerKeyTable` (`KRPickerKeys.client.tsx`), used by the test page and by each picker's help. A small info button (`KRPickerHelp`, the `info` icon) in the date picker's calendar and in the date and time pop-up opens a compact panel (`role="dialog"`, `kr-picker-help-panel`); Escape closes the panel only.
6. **Stages D4 to D6** move the family into `apps/web` and replace the pickers on the screens (below). The Attendance time card is not changed.

**The keys as built** (`PICKER_KEY_ROWS` in `KRPickerKeys.client.tsx`; this replaces section 6's table):

| Key | Date box (also the typing line and the grid) | Time box |
|---|---|---|
| T | today | now |
| N | today (a date and time pop-up: Now) | now (in a pop-up: its Now) |
| M, H | first, end of the month; pressed again, the month before, after | typed (am, pm) |
| Y, R | first, end of the year; pressed again, the year before, after | |
| + (also =, number pad +), Up | a day on | an hour on (midnight moves the date) |
| − (also number pad −), Down | a day back (typed inside a date being typed) | an hour back |
| Ctrl Up, Ctrl Down | the browser's | a minute on, back |
| Alt Down | opens the calendar (a date box) | |
| Ctrl + , Ctrl − | the browser's zoom | the browser's zoom |
| Enter | takes the typed date (a pop-up: and closes) | takes the typed time |
| Escape | closes the calendar, else puts the date back (a pop-up: closes and puts back its first value) | puts the time back; again, closes and puts back the first value |
| Typed | `1204`, `120426`, `12/4/2026`, `2026-12-04` (with a time: `11/24 3pm`, `2026-11-24 15:00`) | `4:02 PM`, `4pm`, `16:02`, `830p` |

**Where the family lives** (`apps/web/components/ui/date-time/`): `dateTimeRules.ts` (with `dateTimeRules.test.ts`), `KRMonthGrid`, `KRTimeBox`, `KRDateTimePopup`, `KRDatePicker`, `KRDateTimePicker`, `KRTaskDuePicker`, `KRPickerKeys` (the table and the help), `KRPickerLayer` (draws a pop-up in place, or into the page's body so a dialog or a scrolling list does not cut it off; `isInPickerLayer` for a host's outside-press rule), `pickerTones.ts`, `pickerHooks.client.ts` and `datePickers.test.tsx`. A component never imports a feature, so the rules keep their own copies of Billing's date reading and WorkStream's clock reading (section 6 said they were imported). The test page (`apps/test/components/date-time-pickers`) imports the family from there.

**Screens changed:**

| Screen | Was | Now |
|---|---|---|
| Billing: time and fee date, invoice date, Bill from plan, register entry, Post Payment's posting date | `AccountingDatePicker` (its own field and keys) | `AccountingDatePicker`, now a thin wrapper around `KRDatePicker` (the wire stays MM/DD/YYYY; the text typed is still the value, so a dialog is dirty while typing; limits and markers kept) |
| WorkStream editor's work date (composer, + AddActivity, Edit note) | `WorkstreamWorkDate` | `KRDateTimePicker` (same value, ISO in UTC or null for Now; no future; padlock when locked; the look kept) |
| WorkStream More filters: From, To | `<input type="date">` | `KRDateTimePicker withTime={false}` (`layer="portal"`) |
| A task row's due date (`TaskDueCell`) | its own menu and browser date box | `KRTaskDuePicker` |
| New task's due date (`TaskCreateCard`) | `<input type="date">` | `KRDatePicker` |
| Contact editor: date of birth; a business's formation date (the Legacy design, and the test design in `apps/test/client-editor-dialog`) | `<input type="date">` | `KRDatePicker` (no future) |
| Matter editor: Opened | `<input type="date">` | `KRDatePicker` |
| Users: bar admissions (admitted, expires) | `<input type="date">` | `KRDatePicker` |
| Firm Settings: pay-period start | `<input type="date">` | `KRDatePicker` |
| Employee documents: Received | `<input type="date">` | `KRDatePicker` |
| Billing note test: date of the work | `<input type="date">` | `KRDatePicker` |

**Removed:** `features/communications/components/WorkstreamWorkDate.client.tsx`, `features/communications/workstreamWorkDate.ts` and its test; Billing's QuickBooks key helpers (`accountingDateKey`, `shiftAccountingDate`, `ACCOUNTING_DATE_KEYS_TIP`, `toNativeDateValue`) and their tests; the `apps/test` copies of the family and the old-pickers gallery (`DatePickerGallery`).

**Kept** (the requester, Dec 6, 2026: "Keep All three behaviors"):

1. **Date of birth refuses a date after today** (the browser box allowed one).
2. **A task row's due button saves on each key** (T, N, + and −), one change at a time, as a choice from its menu does; the date pop-up behind "Pick a date..." saves once, on Done.
3. **Escape in the WorkStream pop-up** puts back the time it opened with (it only closed before).

**Still open:** **D7, Attendance's typed times:** not started; the time card keeps its own picker.

**Checked Dec 6, 2026 (repository patch 125):** no `<input type="date">`, `type="time"` or `datetime-local` is left in `apps/web` or `apps/test`; every date a person types in goes through the family except the Attendance time card (D7). The Holiday Calendar keeps its month and day lists on purpose (a holiday is a rule that repeats each year, not one date). Production code reaches `apps/test` only through the three development doors (`app/test/page.tsx`, `app/test/components/date-time-pickers/page.tsx`, and the contact editor's Test design); `apps/test` imports the family from `apps/web`, never the other way.

