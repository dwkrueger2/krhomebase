# Outstanding Task List: Web Patch 671

<small>Version 1.0</small><br>
<small>Updated Dec 6, 2026 7:05pm</small>

**Track:** Web  **Version:** 1.1.5  **Patch:** 671  **Patch date:** 12-06
**Previous list:** `Outstanding Task List_Patch670_12_06.md`
**Same change set:** API patch 115, repository patch 135. No migration.

## Completed by this patch

The requester, Dec 6, 2026: "Follow the recommendation "show the matches and let the person choose" Then build stage 6" (docs/17 stage 6, section 13).

- **Add user shows the contacts that may be this person.** Create user looks in the contact list first (`features/users/userContactMatches.ts`: people without an account, the same email or phone, or a similar name, through `findDuplicatesOf` and `quickBoxQuestion`).
  - With matches: "Add user <name>?" with the duplicate cards (`DuplicateGrid`), **Use this contact** on each, **Make a new contact** and **Cancel**.
  - Then "Create User?" as before, naming the contact chosen; the result line says "Uses the contact ...".
  - The contact chosen is sent as `individualId` (`createBody(form, individualId)`).
  - With no matches it works as before.
- Styling: the existing `STYLES` map, the shared `DuplicateGrid` and `U6ConfirmationDialog`; no new classes.
- **Tests:** `users.test.tsx` (`userContactMatches`, `createBody` with and without a contact).
- **Guide:** `apps/web/AGENTS.md` 4.32.

## Checks

- `pnpm check`: see the report of this change set.
- **Checked in the browser** (`pnpm dev`), with nothing saved: a contact's name in Add user showed "Add user Katie Feldman?" with that contact's card; Use this contact led to "Create User?" naming it; Cancel and Discard closed it.
- **Help tour:** Add user has none; none was asked for in this change.

## Immediate (the requester)

1. Deploy with API patch 115 (API first): `pnpm deploy:hotDelay3`. No migration.
2. Commit.

## Open

- Next in docs/17: stage 7 (Data Import uses the API's duplicate check).
- Carried from web patch 670: a saved address that never said its kind; the people in pasted text in the editor's column; the editor's Notes label for a Lead; the Default office set after the contact is made; the Save Changes colour; stage D7.
