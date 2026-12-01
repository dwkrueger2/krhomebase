# Outstanding Task List: Web Patch 598

<small>Version 1.0</small><br>
<small>Updated Nov 30, 2026 6:55pm</small>

**Track:** Web (`apps/web/package.json`)
**Version:** 1.1.5  **Patch:** 598  **Patch date:** 11-30
**Previous list:** `Outstanding Task List_Patch597_11_30.md`
**Same change set:** API patch 63 (`docs/patch-notes/api/Outstanding Task List_Patch063_11_30.md`). No migration. Branch `impeccable-11-09`.

## Completed by this patch

- **Reply is a comment (the requester, Nov 30, 2026: "Lets just make the reply to be a comment"):**
  - **Before:** Reply only selected the entry for the attribution panel, which was removed in web patch 590, so it did nothing.
  - **Now:** in the Firm WorkStream feed, Reply opens the entry in place with the cursor in its comment box.
  - **Adding a comment:** Add comment, or Ctrl+Enter. It is saved as the signed-in person in `workstream_activity_comment` (API patch 63).
- **"Next things to do" is now Comments (the requester):**
  - **Where:** the entry's full view, in place and in the pop-up (`WorkstreamComments`). It lists the comments oldest first, with writer and time, and has the box that adds one.
  - **The editor:** the "Next things to do" field is gone.
  - **Older next steps:** one live entry has some. They stay shown, as "Next steps", and a save keeps them.
  - **Unsaved comment:** a typed comment not yet added counts as unsaved. Close, the pencil and Edit note ask "Leave without saving?" first.
- **Signifiers (the requester: "we need signifiers to have it indicate if there's a comment when the row is collapsed or in the Firm WorkStream feed"):**
  - **The badge** (`WorkstreamCommentBadge`): a speech bubble and the count, with the new `comment` icon in `KRHomebaseIcon`. An entry without comments shows none.
  - **Client tab:** the badge follows the row's title, folded or expanded.
  - **Feed:** the badge follows the type, expanded or folded. There it is a button that opens the entry with its comments.
  - **Side card:** it says how many comments there are, with Read comments (or Add a comment), which opens the entry in its row.
  - **Updates:** a comment added in place updates the count in the row and in the feed at once.
- **Calls:** `fetchWorkstreamComments` and `addWorkstreamComment` in `api.client.ts`.
- **Tests:**
  - `clientWorkstream.test.tsx`: Comments in place of the old field, older next steps kept, no field in the editor, the row badge folded and expanded, and the side card's count.
  - `communications.test.tsx`: Reply, and the feed badge expanded, folded and without the in-place view.
- `apps/web/AGENTS.md` 3.65.

### Checks

- `pnpm check` passed (Nov 30, 2026): contracts 62, API 1266, sandbox 151, web 708, and the other packages.
- **Tried by Claude in the browser pane, signed in, without saving anything (Nov 30, 2026):**
  - **The local API:** the feed now carries `commentCount` (0 on every live entry), and `GET .../PWS6WXE/comments` answered an empty list.
  - **Reply:** Reply on the newest entry opened it in place, with the cursor in the comment box. Comments sat where "Next things to do" was, and the old label was gone from the page.
  - **Unsaved comment:** a typed word, then Close, asked "Leave without saving?" with "Your comment has not been added." Leave folded the entry, and nothing was saved.
  - **Not tried:** adding a comment, and so the badge on a live entry, because both write the live database. The tests cover the badge.

## Immediate (the requester)

1. Commit with API patch 63, then run `pnpm.cmd deploy:hot`. The API goes first: these screens need the comment routes.
2. Check, signed in:
   - **Feed:** Reply on an entry opens it with the cursor in the comment box. Add a comment; the badge appears with 1.
   - **Client tab:** fold the row. The badge stays beside the title, and the side card counts it.

## Later

- Changing or deleting one's own comment (needs API routes).
- The rest of the WorkStream usability review (A2, A3, B2, B3, C2, C4, D2 to D4, E, F), as listed in `Outstanding Task List_Patch596_11_30.md`.
