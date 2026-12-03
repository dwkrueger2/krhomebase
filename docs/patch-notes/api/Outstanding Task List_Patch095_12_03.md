# Outstanding Task List: API Patch 95

<small>Version 1.0</small><br>
<small>Updated Dec 3, 2026 2:06pm</small>

**Track:** API  **Version:** 1.2.0  **Patch:** 95  **Patch date:** 12-03
**Previous list:** `Outstanding Task List_Patch094_12_03.md`
**Same change set:** web 644. No migration, no new route. (API 96 is another session's work.)

## Completed by this patch (the requester, Dec 3, 2026)

- **Resend** sends to the account's email now. It used the address of the earlier invitation.
- **Changing a login email** closes that account's open invitations.
- **Inviting a waiting account again** keeps the same account, person, employee and role sets, and closes its older invitations.
- **The Users list** keeps an invitation to an earlier address on its waiting account.
- **A refused sign-in** passes the Google address to the login page in a two-minute cookie, never in the web address.

## Checks

- New tests in `users.test.ts`, `contact-edits.test.ts` and `authFlow.test.ts`. `pnpm check`: see the final report.

## Immediate (the requester)

- In web list 644.
