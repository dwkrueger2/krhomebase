# Outstanding Task List: Web Patch 595

<small>Version 1.0</small><br>
<small>Updated Nov 25, 2026 2:37pm</small>

**Track:** Web (`apps/web/package.json`)
**Version:** 1.1.5  **Patch:** 595  **Patch date:** 11-25
**Previous list:** `Outstanding Task List_Patch594_11_25.md` (not committed yet)
**Same change set:** API patch 62 (`docs/patch-notes/api/Outstanding Task List_Patch062_11_25.md`). No migration. Branch `impeccable-11-09`.

## Completed by this patch

- **`##` finds matters again (the requester, Nov 25, 2026: "## does not match or pull up client matters"):**
  - **The cause:** the matter tag reads the matters of each contact in the browser's contact list, but that list always carried an empty matter list. Only an opened contact's detail filled it, so `##` found nothing anywhere.
  - **The fix:** the list now carries each client account's matters (API patch 62), and `contactsStore.client.ts` reads and caches them.
  - **The cache:** a cache written before lacks them and is reloaded in full once (`cacheLacksNewFields`).
- **The editor's toolbar and the date picker (the requester: "Clicking the When Button ... consumes unnecessary space"):**
  - **Toolbar:** Bold, Italic, Underline and Link are symbols (B, I, U and a link icon) in 22px squares. Their names and keys are the tips: "Bold (Ctrl+B)" and so on.
  - **The date chip:** a calendar icon and the date alone ("Now", "Nov 24, 1:23 PM"). The words "When:" are gone.
  - **The pop-up:** pressing the chip opens a small pop-up (236 × 220 pixels) over the note instead of a row that pushed the note down. It holds:
    - a typing line (`11/24 3pm`, `11/24/2026 1:23 PM`, `yesterday 9am`; Enter takes it and closes);
    - the month with its days (no day after today);
    - the time;
    - Now, Yesterday and Done.
  - **Closing:** Escape, a click outside, Done, or Enter in the typing line. Escape closes the pop-up only, never the dialog around it.
  - **Days and times:** a day keeps the chosen time of day, and a new time keeps the day.
  - **New icons:** `calendar` and `link` in `KRHomebaseIcon.client.tsx`.
- **Locked dates (the requester: "These are automatic and should not be able to edit the date"):**
  - **Which entries:** KR Homebase writes two kinds of entries itself:
    - billing documents it emailed (invoices, statements, payment receipts, including those sent for online payments, refund notices, and re-sends);
    - emails sent from WorkStream.
  - **What changes:** Edit note on such an entry shows its date with a padlock and a tip, and no picker. The rule is contracts `workstreamDateLocked`, and the API refuses a new date for these entries (API patch 62).
- **The search on narrow screens (the requester: "In the smaller view port we lose the search tool"):**
  - **Under 768px**, where the frame stacks, the search is drawn in its own row between the header and the menu (`ApplicationShell`'s `narrowSearch`, `ApplicationSearch placement="row"`).
  - **From 768px up**, that row is hidden and the title bar's search shows as before.
- **HELP:** the "When." paragraph describes the date chip, typing a date, and the padlock.
- **Tests:**
  - `workstreamWorkDate.test.tsx` has 10 tests: typed dates, the month, the day and the time, the short words, and the locked chip. The chip test was updated for the new words.
  - `photoAndEntities.test.tsx` has 1 new test: the matters from the list, the cache, `##`, and the full reload of an older cache.
- `apps/web/AGENTS.md` 3.62.

### Checks

- `pnpm check`: see the final report.
- **Tried by Claude in the browser pane, signed in, without saving anything (Nov 25, 2026):**
  - **Toolbar:** B, I, U, the link icon and the "Now" chip show.
  - **Pop-up:** it floats over the note. The 20th gave "Nov 20, 2:35 PM" in the accent color. "yesterday 9am" with Enter gave "Nov 24, 9:00 AM" and closed it. Escape and a click outside close it, and Now returns "Now".
  - **`##`:** it lists matters of several clients in the firm feed, and `##307` finds "307.0 Client General Matters · John Harris". The test text was removed.
  - **Narrow search:** at the pane's width (563px) the search row shows above the menu. Typing 306 found client 306 and opened it. At 1100px the row is hidden and the title bar's search shows.
  - **Padlock:** a payment receipt on client 306 (WSID PCHA8OT) shows "Nov 16, 12:31 PM" with the padlock in Edit note, with no picker. It was closed with Cancel and Close, and nothing changed.
  - **Not tried:** sending or saving an entry (both write the live database), and the API's refusal from the screen. The refusal is covered by the API tests.

## Immediate (the requester)

1. Commit with API patch 62, web patches 592 to 594 and repository patch 81. Then run `pnpm.cmd deploy:hot`; it deploys the API first, which this patch needs for `##`.
2. Check, signed in:
   - **Matters:** type `##` in the WorkStream composer. Matters of several clients are listed.
   - **Picker:** press the date chip. Pick a day, type `11/20 3pm` and press Enter, and use Now.
   - **Padlock:** open a payment receipt or an "Email to …" entry and press Edit note. The date shows a padlock.
   - **Narrow search:** narrow the window under 768px. The search sits above the menu.

## Later

- Keep the chosen time in the composer's browser draft.
- Item C2: a `/d:` command typed in the note.
- The main feed could place a back-dated entry by its date at once.
- The rest of the WorkStream usability review: editing in place with drafts (A1, A2, B2, B3), feed editing and preview (D1, D2), and search (D3).
