# Outstanding Task List: API Patch 133

<small>Version 1.0</small><br>
<small>Updated Dec 10, 2026 7:53am</small>

**Track:** API  **Version:** 1.2.0  **Patch:** 133  **Patch date:** 12-10
**Previous list:** `Outstanding Task List_Patch132_12_09.md`
**Same change set:** repository patch 157 and web patch 699. Needs migration 155 (already needed by API 132).
**Asked for:** see repository list 157.

## Completed by this patch

- Contracts `contacts.ts`: `clientPracticeOwnerUserId` on a contact (optional, nullable).
- `contacts/queries.ts`: `CLIENT_COLUMNS` reads `practice_owner_user_id`; `contacts/rules.ts` sends it for a practice account only (null otherwise), in the list and the one-contact read.
- Test: `practice.test.ts` "names its owner on the contact list".
- `pnpm openapi` and `pnpm tool-calls` rewritten (the field is new and optional; call numbers unchanged).
- `apps/api/AGENTS.md` 2.27.

## Not done

- See repository list 157.
