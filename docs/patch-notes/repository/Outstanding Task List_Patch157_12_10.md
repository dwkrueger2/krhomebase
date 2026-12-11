# Outstanding Task List: Repository Patch 157

<small>Version 1.0</small><br>
<small>Updated Dec 10, 2026 7:53am</small>

**Track:** Repository  **Version:** 1.2.0  **Patch:** 157  **Patch date:** 12-10
**Previous list:** `Outstanding Task List_Patch156_12_10.md`
**Same change set:** API patch 133 and web patch 699. No migration (the column came with migration 155).
**Asked for:** the requester, Dec 10, 2026: "Where does the employee see their related practice client that's been assigned to them?", then "Follow Proposed Actions": put the practice account in `contact-identity-details`, under the SSN but at the bottom of the container, drawn as on the super admin's Edit User card.

## Completed by this patch

- `docs/19_Practice_Accounts_Plan.md` 1.3: section 8 says where each person finds their practice account.
- Root `package.json` patch 157.
- API patch 133 and web patch 699 (their lists).

## Not done

- Not checked in the browser: the line's place at the bottom of the card's left column was read from the code, not seen.
- Carried from list 156: `signoutAll:hot`, `warn`, `finish` and `cancel` not run yet; the banner says "Server Maintenance"; a hidden tab leaves only at its next call.
- Carried from list 155: Reset practice account; a practice switch in the Tasks list; a test for the practice filter in new reports; Schema 9.0 pages after migration 155; migration 155 and the deploy of API 132 and web 698 if not done yet.

## Immediate (the requester)

1. Migration 155 first, if not applied yet (list 155).
2. Deploy API 133 and web 699 together: `pnpm deploy:hotDelay3`.
