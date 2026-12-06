# Date and Time Picker Plan

<small>Version 1.1</small><br>
<small>Updated Dec 6, 2026 12:51am</small>

**Status:** stages D1 to D3 built in `apps/test/components/date-time-pickers` (web patch 661, Dec 6, 2026) and drawn on the development page `/test/components/date-time-pickers`, beside the pickers in use today. No working screen uses them yet. The requester's decisions and what was built: section 6, which replaces the proposed keys in section 2 where they differ.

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
| D4 | Move into `apps/web/components/ui/date-time/`. Replace the accounting date in Billing's five places: same value and same keys, plus + and −. |
| D5 | Replace the WorkStream work date. Its look stays; its time box gains the keys. |
| D6 | Replace the browser date boxes, one screen at a time (contacts, matters, tasks, users, firm, employee documents, the WorkStream filters). |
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
