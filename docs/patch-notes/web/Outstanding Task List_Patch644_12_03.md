# Outstanding Task List: Web Patch 644

<small>Version 1.0</small><br>
<small>Updated Dec 3, 2026 2:06pm</small>

**Track:** Web  **Version:** 1.1.5  **Patch:** 644  **Patch date:** 12-03
**Previous list:** `Outstanding Task List_Patch643_12_03.md`
**Same change set:** API 95. No migration.

## Completed by this patch (the requester, Dec 3, 2026)

- **Send invitation** on an account that is Pending with no invitation.
- **Resend** says where the invitation goes. An invitation to an earlier address says so.
- **Add user:** the field is "Google email", with a reminder that an alias does not work.
- **The login page** names the Google address that was chosen when it refuses one.
- The Edit page reads the users again after the person's email changes.

## Checks

- New tests in `users.test.tsx` and `authErrors.test.ts`. `pnpm check`: see the final report.
- Not tried in a browser: the screens need a sign-in, and an invitation sends a real email.

## Immediate (the requester)

1. Deploy API 95 and web 644 together.
2. Users → Pending invites → the pencil on Brynn, then on Inger → **Send invitation**.
3. Each person opens the link and picks their main Google account.

## Later

- A person whose main Google address changes still needs the login email changed in KR Homebase.
