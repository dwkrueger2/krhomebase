# Outstanding Task List: Web Patch 593

<small>Version 1.0</small><br>
<small>Updated Nov 25, 2026 9:45am</small>

**Track:** Web (`apps/web/package.json`)
**Version:** 1.1.5  **Patch:** 593  **Patch date:** 11-25
**Previous list:** `Outstanding Task List_Patch592_11_24.md` (not committed yet)
**Same change set:** repository patch 81 (the response header's date and time). No API change, no migration. Branch `impeccable-11-09`.

## Completed by this patch

- **Tags found nothing in the entry dialog (the requester, Nov 25, 2026):**
  - **The bug:** in `data-kr-id="workstream-summary-edit-dialog"` (Edit note, + AddActivity), typing `@@Harris` said "No clients match". The tags `##` and `$$` found nothing either. `WorkstreamEditor` never handed the browser's contact list to the shared editor (`WorkStreamRTE`), so the tag list searched an empty list. Web patch 590 had recorded this as "only leads can be tagged there".
  - **The fix:** `WorkstreamEntryDialog` passes the contact list (`contacts`) and the entry's client (`tagClientId`, found from the client number) to `WorkstreamEditor`. The editor gives both to `WorkStreamRTE`.
  - **Fixed context:** the context is fixed (`contextLocked`), so a tag in the dialog is a link in the note and never changes the entry's client or matter. The entry's client's matters list first under `##`.
- **Tests:** new `workstreamEditorTags.test.tsx` checks that the editor hands the contact list, the client and the fixed context to the shared editor.
- `apps/web/AGENTS.md` 3.60 (the Client WorkStream tab bullet).

### Checks

- `pnpm check`: see the final report.
- Not tried in a browser by Claude. The dev servers (3011, 8788) are running, so the requester can try it before deploying.

## Immediate (the requester)

1. Commit with web patch 592 and repository patch 81, then run `pnpm.cmd deploy:hot`.
2. Check, signed in, on a client's WorkStream tab (or on `localhost:3011` first):
   - Open an entry and press Edit note. Type `@@Harr`: the clients whose name holds Harr are listed. Pick one: the chip goes into the note, and the entry's client stays the same.
   - Type `##` followed by the entry's client number: that client's matters come first.
   - Press Escape: only the list closes (web patch 592).
   - Press Cancel without saving, so the test changes nothing.

## Later

- The dialog's prompt is still the older "Type the note; /pc, /email, /n, /t, /sub: and Client: work here..." (`WORKSTREAM_NOTE_PROMPT`). The composer's prompt names the tags since web patch 591.
- The rest of the WorkStream usability review: the date of the work (C1 to C3), editing in place with drafts (A1, A2, B2, B3), feed editing and preview (D1, D2), and search (D3).
