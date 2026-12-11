# Outstanding Task List: Web Patch 699

<small>Version 1.0</small><br>
<small>Updated Dec 10, 2026 7:53am</small>

**Track:** Web  **Version:** 1.1.5  **Patch:** 699  **Patch date:** 12-10
**Previous list:** `Outstanding Task List_Patch698_12_09.md`
**Same change set:** API patch 133 and repository patch 157.
**Asked for:** see repository list 157.

## Completed by this patch

- `features/contacts/practiceAccounts.ts` (new): `practiceAccountOf` (a staff member's own practice account) and `practiceOwnerOf` (a practice account's owner), read from the browser's contact list.
- `ContactPracticeAccount.client.tsx` (new), placed at the bottom of `ContactIdentityDetails`' left column (`mt-auto`): the label, the striped Practice pill, the client number as a `KRCodeLink` and the name, as on the Edit User card; "None yet" for a user without one; "Practice account of" and the owner on a practice account's own card. Seen on User Settings → Employee File (the person's own card) and on every contact card.
- The contact list keeps `clientPracticeOwnerUserId` (an older cache is reloaded once).
- Billing's practice band names the owner ("Belongs to DWK1 - ..."; `practiceOwnerWords`).
- `docs/help-docs/Practice-Accounts.md` section 2 rewritten (version unchanged, 1.1.5).
- Test: `practiceAccounts.test.tsx` (new).
- `apps/web/AGENTS.md` 4.57.

## Not done

- Not seen in the browser (see repository list 157).
- No help tour step for the line (the requester decides).
