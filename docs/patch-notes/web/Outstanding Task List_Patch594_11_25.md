# Outstanding Task List: Web Patch 594

<small>Version 1.1</small><br>
<small>Updated Nov 25, 2026 1:26pm</small>

**Track:** Web (`apps/web/package.json`)
**Version:** 1.1.5  **Patch:** 594  **Patch date:** 11-25
**Previous list:** `Outstanding Task List_Patch593_11_25.md` (not committed yet)
**Same change set:** none. Web only: the API already takes `activityAt` on create and change, so there is no API change and no migration. Branch `impeccable-11-09`.

## Completed by this patch

- **The date of the work (the requester, Nov 25, 2026; item C1 of the WorkStream usability review):** an entry can now say when the work was done, for example a note written today about yesterday's call.
  - **The chip:** "When: Now" sits at the right end of the editor's formatting row in the composer (main WorkStream view), + AddActivity and Edit note (`WorkstreamWorkDate.client.tsx`, `data-kr-element="workstream-work-date"`).
  - **Choosing a time:** pressing the chip opens a row (`workstream-work-date-editor`) with a date and time field, plus Now, Yesterday (this time yesterday) and Done. Enter or Escape closes only the row. The field refuses a time after the end of today.
  - **Adding:** Now leaves the time to the API, so the entry gets the time of the save as before. A chosen time is sent as `activityAt`, and the chip then shows it in the accent color. After a send, the chip goes back to Now.
  - **Editing:** Edit note starts the chip at the entry's own time, and a changed time is sent with the save (only when it changed). The change counts for "Leave without saving?" (web patch 592). This also covers item C3 (fixing the date of a saved entry).
  - **Order:** a saved or re-dated entry takes its place in the client's WorkStream list by its time (`mergeSavedActivity`), as the API orders the list. In the main feed, a just-sent entry still shows at the top until the feed reloads.
  - **HELP:** the quick-entry help has a "When." paragraph.
  - **Helpers:** `workstreamWorkDate.ts` (field value and back in this computer's time zone, the end-of-today limit, Yesterday, the chip's words).
- **Found in the browser check (Nov 25, 2026, after the requester signed in) and fixed in this patch:**
  - **A chosen time did not stand out.** The chip carried both its plain and its accent colors, and Tailwind's stylesheet order (not the class order) kept the plain grey. The chip now gets one color set or the other (`chipNow`, `chipChosen`).
  - **A time changed alone was lost in + AddActivity and Edit note.** The shared editor reports its draft in an effect whose inputs did not include the chosen time, so the dialog never heard of the change: Close did not ask, and Save would have sent the old time. The time is now among the effect's inputs (`WorkStreamRTE.client.tsx`). The main composer was not affected (it reads the time when sending).
- **Tests:** `workstreamWorkDate.test.tsx` (6 tests: the chip test now also checks that only one color set is on the chip; a new test checks that the draft report runs again when the time changes, read from the source because apps/web has no DOM test setup) and one more in `workstreamEditorTags.test.tsx` (the chip starts at the entry's time).
- `apps/web/AGENTS.md` 3.61.

### Checks

- `pnpm check`: see the final report.
- Tried by Claude in the browser pane, signed in, without saving anything (Nov 25, 2026):
  - Main composer: the chip opens its row; Yesterday sets "When: Nov 24, 2026, 1:23 PM" in the accent color (after the fix); Escape closes only the row; Now returns the grey "When: Now".
  - + AddActivity (client 090): the chip is there; Yesterday and Escape keep the dialog open; Close then asks "Leave without saving?" (after the fix); Leave closed it.
  - Edit note on an entry: the chip starts at the entry's time (Nov 17, 2026, 8:04 AM); Cancel with no change goes straight back to the full view.
  - Not tried: sending or saving with a chosen time (that writes the live database).

## Immediate (the requester)

1. Commit with web patches 592 and 593 and repository patch 81, then run `pnpm.cmd deploy:hot`.
2. Check, signed in (saves write the live database; use a test client):
   - **Composer:** press When: Now, then Yesterday. The chip shows yesterday's date in the accent color. Send a short note: the entry's row shows yesterday's date, and the chip is back to Now.
   - **Client tab:** use + AddActivity, choose a date two days back and save. The row sits among that day's entries, not at the top.
   - **Edit note:** change the time of an entry and save. Its row moves to the new date. Change it, then press Cancel: "Leave without saving?" appears.
   - **Limit:** the field does not take tomorrow.

## Later

- Keep the chosen time in the composer's browser draft (FB-0026 drafts keep the text, types, client, matter and people, not the time yet).
- Item C2: a `/d:` command (`/d:yesterday 3pm`, `/d:11/24`) typed in the note.
- The main feed could place a back-dated entry by its date at once (it is put at the top until the feed reloads).
- The rest of the WorkStream usability review: editing in place with drafts (A1, A2, B2, B3), feed editing and preview (D1, D2), and search (D3).
