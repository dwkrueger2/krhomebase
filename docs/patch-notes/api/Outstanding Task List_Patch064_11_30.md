# Outstanding Task List: API Patch 64

<small>Version 1.0</small><br>
<small>Updated Nov 30, 2026 7:15pm</small>

**Track:** API (`apps/api/package.json`)
**Version:** 1.2.0  **Patch:** 64  **Patch date:** 11-30
**Previous list:** `Outstanding Task List_Patch063_11_30.md` (not committed yet)
**Same change set:** web patch 599 (`docs/patch-notes/web/Outstanding Task List_Patch599_11_30.md`). No migration.

## Completed by this patch

- **Changing and deleting one's own comment (the requester, Nov 30, 2026: "edit and delete for own comments"):**
  - **`PATCH /v1/workstream/{wsid}/comments/{commentId}`:** changes the text (`body`, 1 to 5,000 characters) and sets `updated_at`. The same text again writes nothing.
  - **`DELETE /v1/workstream/{wsid}/comments/{commentId}`:** removes the comment and answers the entry's new count.
  - **Who:** only the person who wrote the comment. Anyone else, a super admin too, gets 403 `WORKSTREAM_COMMENT_NOT_YOURS`. An unknown comment gets 404 `WORKSTREAM_COMMENT_NOT_FOUND`.
  - **The writes:** one batch each. The audit row (`COMMENT_EDIT`, `COMMENT_DELETE`) carries the comment's id and length, never its text. It goes in first, and only while the comment still belongs to that person. The change itself is also guarded by the writer's id.
  - **Each comment** now says `byViewer` (the signed-in person wrote it) and `updatedAt`. Both are optional in the contract.
  - **Closed to outside tools,** as the other comment routes are.
- **Tests (`workstream.test.ts`):** the writer changes and deletes their comment; a super admin is refused both; an empty text and an unknown comment are refused; `byViewer` on the list; the audit rows without the text.
- `openapi/openapi.json` was rewritten.
- `apps/api/AGENTS.md` 1.66.

## Immediate (the requester)

- Deploy with API patch 63 and web patches 598 and 599: `pnpm.cmd deploy:hot` (the API goes first).
- **The tool sandbox:** no route open to tools changed in this patch; see the `pnpm check` result in the web list.

## Later

- Whether a super admin should be able to delete anyone's comment (refused now, as the requester asked for "own comments").
