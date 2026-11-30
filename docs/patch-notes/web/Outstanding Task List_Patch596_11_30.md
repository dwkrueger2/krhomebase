# Outstanding Task List: Web Patch 596

<small>Version 1.1</small><br>
<small>Updated Nov 30, 2026 4:40pm</small>

**Track:** Web (`apps/web/package.json`)
**Version:** 1.1.5  **Patch:** 596  **Patch date:** 11-30
**Previous list:** `Outstanding Task List_Patch595_11_25.md` (not committed yet)
**Same change set:** none. Web only: no API change and no migration. Branch `impeccable-11-09`.

## Completed by this patch

- **The date pop-up fits (the requester, Nov 30, 2026: "The text does not fit in the box"):**
  - **The cause:** the row with the time field and the buttons was wider than the pop-up. In a grid, that pushed the calendar past the right edge, which cut off Saturday.
  - **The fix:** the pop-up's one column is now held to its width.
- **A small time field (the requester: "The pop up on the time is huge"):**
  - **What went:** the browser's own time field, whose picker was far larger than the pop-up.
  - **What replaces it:** a small typed field (`4:02 PM`, `4pm`, `16:02`; Enter or leaving the field takes it). Beside it, a list of every half hour, 76 × 136 pixels with 18-pixel rows, opens upward over the calendar.
  - **Errors and closing:** a time that cannot be read, or one after now today, is marked in orange. Escape closes the list only.
  - **Found in the browser check and fixed:** opening the list first used `scrollIntoView` to show the current time, which also scrolled the page around it. Now only the list scrolls.
- **One set of type buttons (the requester: bring the filters into one component, DRY):**
  - **The component:** `WorkstreamTypeButtons` draws "All activity" and the seven types the same way in all three places:
    - the Workstream section's filter row;
    - the client tab's SHOW row;
    - the composer's "Log as" row.
  - **The look:** every button has its icon and colors. The chosen look is the one from patch 590: a doubled inner border and a brighter fill, with unchosen buttons dimmed a little.
  - **The client tab:** its SHOW row now takes several types at once, as the Workstream section does.
- **"All activity" readable when pressed (the requester):** on the client tab it carried two text colors, and Tailwind's stylesheet order kept the muted one. It now has one color set, the same as in the Workstream section.
- **Tag tips (the requester: make the link more descriptive):** a matter chip's tip names its client and its title, for example "Open matter 090.0 · Best In Class LLC · Client General Matters" (`workstreamTagTitle`). Chips saved before keep their old tip.
- **Editing in place, no pop-up (the requester: replace the Expanded view with a dialog-like view and an edit pencil):**
  - **The expanded row:** on the client tab it now draws the entry's full view under its line (`WorkstreamEntryDialog` with `inline`). That view holds the title, a pencil, the context line, the matter, the note, the next steps and the document link, plus Reassign, Delete entry and Close.
  - **Ways in:** the pencil goes straight to the editor, in the row. A row's double-click, the card's Open full view and its Edit note open the entry in its row instead of a pop-up.
  - **Leave without saving?** It is asked before a changed in-place edit is folded by its chevron, by Single Line, or by a SHOW filter.
  - **Where the pop-up stays:** + AddActivity and a followed WSID link.
- **Tests:**
  - `clientWorkstream.test.tsx`: the in-place view, the shared SHOW buttons, and the readable All.
  - `workstreamWorkDate.test.tsx`: the typed time and the half-hour list.
  - `workstreamTags.test.tsx`: the matter tip.
- `apps/web/AGENTS.md` 3.63.

### Checks

- `pnpm check`: see the final report.
- **Tried by Claude in the browser pane, signed in, without saving anything (Nov 30, 2026):**
  - **Pop-up:** the content is 234 of 234 pixels wide, and Saturday sits inside the edge.
  - **Time list:** 76 × 136 pixels, about seven times at once, opened at the current time; the page no longer moves (after the fix above). Picking 3:00 PM gave "Nov 30, 3:00 PM". Escape closed only the list. The chip was set back to Now.
  - **Workstream filter row:** it shows the shared buttons. A pressed "All activity" is light text on dark blue (rgb 220, 233, 255 on 31, 52, 80).
  - **Client 306's SHOW row:** it has icons and keeps Notes and Tasks pressed together (0 rows, since the client has none). Adding Email Note showed 36 rows, and All showed 36.
  - **In place:** expanding PCHA8OT showed its full view in the row (`workstream-entry-inline-PCHA8OT`) with the pencil and no pop-up. The pencil opened the editor in the row, with the payment receipt's date locked.
  - **Leave without saving?** After a word was added to the title, the row's arrow asked the question. Stay kept the word; Leave folded the row and threw it away, and the saved title is unchanged.
  - **Side card:** Edit note opened the editor in the row with no pop-up; Cancel went back to the view, and Close folded the row.
  - **Tag tip:** `##090` gave a chip whose tip reads "Open matter 090.0 · Best In Class · Client General Matter". The test text was removed.
  - **Not tried:** saving an edit in place (it writes the live database).

## Immediate (the requester)

1. Commit with web patches 592 to 595, API patch 62 and repository patch 81, then run `pnpm.cmd deploy:hot`.
2. Check, signed in:
   - **Pop-up:** open the date chip. Saturday shows in full. Type `4pm` in the time field, and open the time list (it is small).
   - **Client tab:** press Tasks and Notes on the SHOW row; both stay chosen. Press All activity; its words are readable.
   - **In place:** expand a row. Its full view shows under the line. Press the pencil, change a word, then press the row's chevron: "Leave without saving?" appears.
   - **Tips:** type `##090` and pick the matter. Its tip names the client.

## Later (the rest of the WorkStream usability review)

- A2: the composer on the client tab (adding becomes "type, Send").
- A3: the title and next steps in the composer.
- B2: drafts for edits, by WSID.
- B3: Save Changes in Signal Orange only while the editor holds changes.
- C2: the `/d:` command.
- C4: "Nov 21 (recorded Nov 24)" on rows.
- Keep the chosen time in the composer's draft.
- D1: edit on feed rows.
- D2: a preview beside the feed.
- D3: search in both views.
- D4: filter chips in the feed.
- E1 to E4: fewer clicks (Reassign from the row, keys, Undo after Send, types from tags).
- F1: Auto AI suggestions.
