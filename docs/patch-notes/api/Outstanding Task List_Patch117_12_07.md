# Outstanding Task List: API Patch 117

<small>Version 1.0</small><br>
<small>Updated Dec 7, 2026 1:58am</small>

**Track:** API  **Version:** 1.2.0  **Patch:** 117  **Patch date:** 12-07
**Previous list:** `Outstanding Task List_Patch116_12_07.md`
**Same change set:** web patch 674, repository patch 138. No migration.

## Completed by this patch

- **A merge into an account member is no longer refused** (the requester, Dec 7, 2026: merging the duplicate "Clint Edward Yates", S7PH5WJ, into Clint Yates, U9UR4HK, answered "contact maintenance target client not linked").
  - The browser sends the account a contact is listed under. For a member (Clint, the Executor on 091) that is not the contact's own account, and `client()` looked only for an account the contact owns.
  - `contact-maintenance/queries.ts`: `client()` now treats an account the contact is a member of (`client_member`) as a tie and answers the contact's own account (usually none). The new `isMember()` checks it.
  - `rules.ts`: `CONTACT_MAINTENANCE_SOURCE_CLIENT_NOT_LINKED` and `_TARGET_CLIENT_NOT_LINKED` are only for an account the contact neither owns nor belongs to.
  - A merge never moves memberships: the duplicate is hidden by its `contact_resolution` row, as before.
- **Test:** `contact-maintenance.test.ts`, "merges into a member of an account it does not own".

## Immediate (the requester)

1. Deploy with web patch 674: `pnpm deploy:hotDelay3`.
2. Nothing to merge for Clint now: the duplicate `ind_seed_carddetails_d62c47495b991e37` (S7PH5WJ) was deleted on Dec 7, 2026 at 1:45am (audit `contact_delete`). Goldie's duplicate was merged into A15ETIS at 1:41am.

## Open

- Link a person who died to their estate's contact (an entity contact role such as "Decedent"). This needs a `lookup` row and the editor; it was not built.
