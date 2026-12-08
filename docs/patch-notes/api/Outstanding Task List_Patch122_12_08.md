# Outstanding Task List: API Patch 122

<small>Version 1.0</small><br>
<small>Updated Dec 8, 2026 10:52am</small>

**Track:** API  **Version:** 1.2.0  **Patch:** 122  **Patch date:** 12-08
**Previous list:** `Outstanding Task List_Patch121_12_07.md`
**Same change set:** web patch 685 and repository patch 144 (voice notes stage V3, Tidy with AI; the requester, Dec 8, 2026: "Work on the AI tidy design. Keep the toggle but add a tidy button."). No migration.

## Completed by this patch

- **`src/features/note-cleanup/`** (new; registered in `app.ts` after Read with AI):
  - `POST /v1/workstream/note-cleanup` (staff roles, `WORKSTREAM_ROLES`): tidies one note. In order: switched off (409 `NOTE_CLEANUP_OFF`), the hourly limit (429 `NOTE_CLEANUP_LIMIT`), an uncovered Social Security-shaped number (422 `NOTE_CLEANUP_NUMBER_NOT_COVERED`), no model (409 `NOTE_CLEANUP_NO_MODEL`), then `generateGptText` with purpose `workstream-note-cleanup`, the audit row, and the reply's checks (502 `NOTE_CLEANUP_REPLY_UNREADABLE`, `NOTE_CLEANUP_REPLY_REFUSED` with `details.reason`).
  - `GET` (staff) and `PUT` (super admin) `/v1/firm/note-cleanup`: the `lookup` row `lk_kr_note_cleanup` (on, hourly limit; defaults on and 60), saved with its audit row (resource `firm_details`) in one batch.
  - Worker failures answer 503 `NOTE_CLEANUP_MODEL_UNAVAILABLE` or 502 `NOTE_CLEANUP_MODEL_FAILED` (an older GPT Worker's `VALIDATION_PURPOSE_NOT_ALLOWED` says to deploy it first).
- **The reply's check** is contracts `noteCleanupProblem` (shared): every token exactly once and no other, no new digits, email or web address, and 40% to 130% (plus five) of the note's words. Mentions must be words of the tidied note.
- **Never kept:** the note and the answer are not logged, audited or stored. The audit row (resource `workstream`, `NOTE_CLEANUP`) holds the model, characters and token counts.
- Closed to outside tools. `openapi.json` rewritten. `apps/api/AGENTS.md` 2.16 ("Tidy with AI (a note)"; the purposes list). `docs/Schema_9.0/table_lookup.html`: the `kr_note_cleanup` row.

## Checks

- `noteCleanup.test.ts` (10 tests, stand-in queries and model) and contracts `noteCleanup.test.ts` (9 tests).
- `pnpm check` passed (API 1751, web 1102).
- Not called against the deployed GPT Worker.

## Immediate (the requester)

1. Commit with web patch 685 and repository patch 144.
2. Deploy the GPT Worker before this API (repository list 144). No migration: the settings row is written on the first save; until then the defaults apply (on, 60 an hour).

## Open

- V3c: a Test route for a super admin, as Read with AI has.
- From list 121: the tools decision on lead create and convert; writes outside the API are not in `/v1/changes`; `CLIENT_HISTORY_TABLES` lacks `billing_plan.client_id`; a "Decedent" contact role; splitting a joint account.
