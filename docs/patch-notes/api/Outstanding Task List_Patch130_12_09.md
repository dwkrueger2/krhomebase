# Outstanding Task List: API Patch 130

<small>Version 1.0</small><br>
<small>Updated Dec 9, 2026 7:50pm</small>

**Track:** API  **Version:** 1.2.0  **Patch:** 130  **Patch date:** 12-09
**Previous list:** `Outstanding Task List_Patch129_12_09.md`
**Same change set:** web patch 696 and repository patch 153. No migration.
**Asked for:** see repository list 153 (B005).

## Completed by this patch

- `PATCH /v1/contacts/{contactId}/notes` (`updateContactNotesRoute` in `contact-edits/routes.ts`): the notes alone, for whoever may use the edit card; `expectedUpdatedAt` always compared (409 `CONTACT_CONFLICT`); `setNotes` in `queries.ts`; `updateContactNotes` in `rules.ts` (cleaned text, empty clears; the audit row holds the field and the length only); answers the notes, `updatedAt` and the contact's list copy. Closed to outside tools.
- Test (`contact-edits.test.ts`): saves, clears, refuses a stale save, never audits the text.
- `openapi.json` rewritten; `pnpm tool-calls` kept every call number (the route is closed to tools).
- `apps/api/AGENTS.md` 2.24.

## Not done

- See repository list 153.
