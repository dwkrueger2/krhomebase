# Outstanding Task List: API Patch 63

<small>Version 1.0</small><br>
<small>Updated Nov 30, 2026 6:55pm</small>

**Track:** API (`apps/api/package.json`)
**Version:** 1.2.0  **Patch:** 63  **Patch date:** 11-30
**Previous list:** `Outstanding Task List_Patch062_11_25.md`
**Same change set:** web patch 598 (`docs/patch-notes/web/Outstanding Task List_Patch598_11_30.md`). No migration: the table and its index are already in Schema 8.0.

## Completed by this patch

- **Comments, the replies to an entry (the requester, Nov 30, 2026: "We already have a table workstream_activity_comment ... Lets just make the reply to be a comment"):**
  - **`GET /v1/workstream/{wsid}/comments`:** the entry's comments, oldest first, each with its writer's name. Writes nothing.
  - **`POST /v1/workstream/{wsid}/comments`:** adds one comment as the signed-in person (`body`, plain text, 1 to 5,000 characters). It answers the comment and the entry's new count.
  - **Who:** every staff role, as the rest of WorkStream (D9).
  - **The write:** one batch: the `workstream_activity_comment` row (`wsc_<uuid>`), the audit row (`COMMENT`, with the comment's id and length, never its text) and the new count.
  - **Not here yet:** changing or deleting a comment. A comment goes with its entry when the entry is deleted (ON DELETE CASCADE, as before).
  - **Closed to outside tools:** neither route has `toolAccess`. Opening them needs the requester's choice.
- **Every entry carries `commentCount`** (list, feed, one entry, saves): read with a subquery on the index `idx_workstream_activity_comment_history`. The field is optional in the contract, so a browser can read an older API.
- **Tests (`workstream.test.ts`):** two people's comments in order, the count on the feed and on one entry, the audit rows without the text, the empty comment refused, an unknown entry refused, and the comments removed with the entry.
- `openapi/openapi.json` was rewritten.
- `apps/api/AGENTS.md` 1.65.

## Immediate (the requester)

- Deploy with web patch 598: `pnpm.cmd deploy:hot` (the API goes first). The web patch needs these routes; deploying the web alone would show the Comments box but every comment would be refused.
- **The tool sandbox:** the list, feed and detail routes are open to outside tools, and their reply has a new optional field (`commentCount`). The sandbox's compliance tests pass unchanged (`pnpm check`, Nov 30, 2026), so `pnpm deploy:sandbox` is not needed for this patch.

## Later

- Changing and deleting one's own comment (a `PATCH` and a `DELETE` on the comment; the table has `updated_at` for it).
- Opening the comment routes to outside tools (`workstream:read`, `workstream:write`), if the requester wants it.
