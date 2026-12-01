# Outstanding Task List: Web Patch 599

<small>Version 1.0</small><br>
<small>Updated Nov 30, 2026 7:15pm</small>

**Track:** Web (`apps/web/package.json`)
**Version:** 1.1.5  **Patch:** 599  **Patch date:** 11-30
**Previous list:** `Outstanding Task List_Patch598_11_30.md` (not committed yet)
**Same change set:** API patch 64 (`docs/patch-notes/api/Outstanding Task List_Patch064_11_30.md`). No migration. Branch `impeccable-11-09`.

## Completed by this patch

- **Edit and delete one's own comment (the requester, Nov 30, 2026):**
  - **The tools:** the person who wrote a comment has a pencil and a wastebasket on it. Nobody else sees them, and the API refuses others too.
  - **Pencil:** the comment becomes a box with Cancel and Save Changes. Save Changes is Signal Orange and keeps its place; it shows only while the text differs (the Unsaved Changes Standard). Ctrl+Enter saves.
  - **Changed comments** read "· edited" with the time.
  - **Wastebasket:** asks "Delete comment?" first (`U6ConfirmationDialog`). The entry's count drops in the row and in the feed.
  - **Unsaved work:** a comment being changed counts, as a typed new one does. Leaving asks "Leave without saving?" ("Your comment has not been saved.").
- **Indented comments (the requester: "indent the comments so that it looks different than the main message block"):**
  - **The block:** the whole Comments block sits 16px in from the note, with a thin guide line on its left.
  - **Each comment:** sits on the raised surface.
  - **The note:** keeps its teal edge, so the replies read as nested under the entry.
- **Calls:** `updateWorkstreamComment` and `deleteWorkstreamComment` in `api.client.ts`.
- **`initialComments`:** `WorkstreamComments` takes a known list, which is then not read again. The test uses it.
- **Tests (`clientWorkstream.test.tsx`):** the indent and guide line, the tools only on the writer's comment, and the "edited" time.
- `apps/web/AGENTS.md` 3.66.

### Checks

- `pnpm check` passed (Nov 30, 2026): contracts 62, API 1274, sandbox 151 (no route open to tools changed, so `pnpm deploy:sandbox` is not needed), web 709, and the other packages.
- **Tried by Claude in the browser pane, signed in, in a tab of its own, without saving anything (Nov 30, 2026):**
  - **Reply** on the newest feed entry put the cursor in the comment box.
  - **The Comments block** measured 16px in from the note, with 8px padding and a 2px guide line on its left.
  - **Not tried:** adding, changing and deleting a comment, because all three write the live database. The tests cover the tools and the "edited" time.

## Immediate (the requester)

1. Commit with web patch 598 and API patches 63 and 64, then run `pnpm.cmd deploy:hot` (the API goes first).
2. Check, signed in:
   - **Add a comment:** the pencil and wastebasket appear on it. Change it, and it says "edited". Delete it, and the badge count drops.
   - **Another person's comment:** shows no tools.

## Later

- The rest of the WorkStream usability review (A2, A3, B2, B3, C2, C4, D2 to D4, E, F), as listed in `Outstanding Task List_Patch596_11_30.md`.
