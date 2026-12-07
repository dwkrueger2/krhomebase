# Outstanding Task List: API Patch 115

<small>Version 1.0</small><br>
<small>Updated Dec 6, 2026 7:05pm</small>

**Track:** API  **Version:** 1.2.0  **Patch:** 115  **Patch date:** 12-06
**Previous list:** `Outstanding Task List_Patch114_12_06.md`
**Same change set:** web patch 671, repository patch 135. No migration.

## Completed by this patch

The requester, Dec 6, 2026: "Follow the recommendation "show the matches and let the person choose" Then build stage 6" (docs/17 stage 6, section 13).

- **Add user can use a contact already saved.** `POST /v1/users` takes `individualId` (contract `CreateUserBody`):
  - the contact keeps its saved name;
  - the login email is added only when the contact lacks it (not primary when it has another email);
  - the phone is added only when the contact has none;
  - "Became a KR Homebase user (login ...) on <date>." goes at the end of its notes, in the same batch; the audit row names the contact.
  - Refused: 422 `USER_PERSON_NOT_FOUND` (missing or merged away), 409 `USER_PERSON_ALREADY_USER`, 422 `USER_PERSON_MISMATCH` (an inactive account invited again keeps its own person).
- **Google sign-in uses a saved person only when certain.** When sign-in must make a person, `personForSignIn` first looks for exactly one person with the same first and last name as Google gives, an open email equal to the sign-in email and no account (`signInPersonMatch`). It uses that person and notes it there; otherwise it makes a new person as before.
- `openapi.json` rewritten; `pnpm tool-calls` changed nothing (the users routes are closed to tools).
- **Tests:** `users.test.ts` (the contact used, the email and phone rules, the note, every refusal); `auth.test.ts` (the match rule and the note); `authFlow.test.ts` (one person fits; a closed email or two that fit make a new person).
- **Guide:** `apps/api/AGENTS.md` 2.10.

## Immediate (the requester)

1. Deploy with web patch 671 (API first): `pnpm deploy:hotDelay3`. No migration.
2. Commit.

## Open

- Sign-in matches the name with the database's `=` (same letters and case), because the crud Worker searches people by name only. A person saved as "katie feldman" is not matched; a new person is made, as before.
- Sign-in cannot see `contact_resolution` through the crud Worker, so a person merged away could in principle be matched if their email is still open. Add user checks it.
- The non-user contact that shares a user's login email (found in the live counts) is still a second person; merging it is a separate decision. The merge tool does not move an account between people.
