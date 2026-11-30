# Outstanding Task List: Web Patch 592

<small>Version 1.0</small><br>
<small>Updated Nov 24, 2026 8:15am</small>

**Track:** Web (`apps/web/package.json`)
**Version:** 1.1.5  **Patch:** 592  **Patch date:** 11-24
**Previous list:** `Outstanding Task List_Patch591_11_24.md`
**Same change set:** none (web only, no API or migration). Branch `impeccable-11-09`.

## Completed by this patch

- **The WorkStream entry dialog no longer throws work away (the requester, Nov 24, 2026; item B1 of the WorkStream usability review):**
  - **The bug:**
    - Escape closed `WorkstreamEntryDialog` (the client tab's + AddActivity, Edit note, a followed WSID) even while adding or editing, and so did Close. Cancel in edit mode didn't ask either.
    - Since web patch 590, an Escape pressed to close the tag list or the client suggestions also reached the dialog. It closed the dialog and lost the note.
  - **Now, while adding or editing:**
    - Escape, Close and Cancel ask "Leave without saving?" (Leave, Stay) when anything changed: the note or its formatting, the title, the types, a new entry's matter, the next steps or the task's people.
    - With no change, they close at once, as before.
    - Cancel on an edit returns to the full view with the saved values.
  - **An Escape the editor uses for itself** (the tag list, the suggestions, the link editor, the client lookup) is marked handled (`preventDefault`), and the dialog ignores a handled Escape.
  - **Log out asks too:** the change is reported to the page (`useReportUnsavedChanges`).
  - **Following a link:** a code followed from the context line no longer closes a changed dialog. The record opens behind it.
  - **Files:** `WorkstreamEntryDialog` (`workstreamEntryChanged`, the guard and the question), `WorkstreamEditor` (`onDirtyChange`), `WorkStreamRTE` (the link editor's Escape) and `WorkStreamEntrySelector` (the client lookup's Escape).
- **Tests:** `clientWorkstream.test.tsx` has 2 new tests for when the dialog has something to ask about.
- `apps/web/AGENTS.md` 3.59.

### Checks

- `pnpm check`: see the final report.
- Nothing was checked in a real browser in this session. The key presses need the live dialog; no browser test setup exists for them.

## Immediate (the requester)

1. Commit, then run `pnpm.cmd deploy:hot`.
2. Check, signed in, on a client's WorkStream tab:
   - **Escape on a change:** use + AddActivity, type a few words, press Escape. "Leave without saving?" appears. Stay keeps the text; Leave closes.
   - **Escape on the tag list:** type `@@a` so the tag list opens, then press Escape. Only the list closes.
   - **Cancel on an edit:** open an entry, press Edit note, change a word, press Cancel. The question appears. Leave shows the entry unchanged.
   - **No change:** open an entry without changing anything and press Escape. It closes at once.

## Later

- The rest of the WorkStream usability review: the date of the work (C1 to C3), editing in place with drafts (A1, A2, B2, B3), feed editing and preview (D1, D2), and search (D3).
