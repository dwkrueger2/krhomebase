# Outstanding Task List: API Patch 116

<small>Version 1.0</small><br>
<small>Updated Dec 7, 2026 12:39am</small>

**Track:** API  **Version:** 1.2.0  **Patch:** 116  **Patch date:** 12-07
**Previous list:** `Outstanding Task List_Patch115_12_06.md`
**Same change set:** web patch 673, repository patch 137. **Needs migration 137 first.**

## Completed by this patch

The requester, Dec 7, 2026: the joint-account plan, approved.

- **Client accounts and their people** (new area `src/features/client-accounts/`):
  - `GET /v1/clients/{clientId}/account` (signed in, `contacts.read`).
  - `PUT /v1/clients/{clientId}/account`: the whole member list, the name, `makeJoint`, `expectedUpdatedAt` (office write roles, `contacts.update`).
  - `POST /v1/clients/joint`: a new joint account with its `.0` matter (office write roles, `contacts.create`).
  - Each save is one batch with its audit rows (resource `clients`; `MEMBERS`, `MAKE_JOINT`, `CREATE`).
  - Refusals:
    - `CLIENT_ACCOUNT_NOT_FOUND`;
    - `CLIENT_ACCOUNT_CONFLICT`;
    - `CLIENT_ACCOUNT_NOT_A_PERSON`;
    - `CLIENT_ACCOUNT_OWNER_MISSING`;
    - `VALIDATION_CLIENT_MEMBERS`;
    - `CLIENT_MEMBER_NOT_FOUND`;
    - `CLIENT_MEMBER_DECEASED`;
    - the client number codes.
  - Closed to tools.
- **Date of death.**
  - `POST` and `PATCH /v1/contacts` take `dateOfDeath`: a real date, not in the future, else 422 `VALIDATION_INVALID_DATE_OF_DEATH`.
  - The contact read gives `dateOfDeath` and `accountMemberships` (the accounts a person belongs to under another number).
- **Recipients.** `primary` now means a primary email of a person who receives bills. The account's own contact always counts. Members of every account type count, not only joint accounts. Deceased people are left out. Each recipient carries `receivesBills` and `role`.
- **The WorkStream entry names each person.**
  - A WorkStream email is titled "Email to Ann Client: ..." and adds a "To:" line with names and addresses.
  - Billing documents are titled "Invoice #12 emailed to Brian Yeang, Jennifer Yeang", with a "To:" line too (`namedAddresses`).
- **Guarantor.** `BillTo.label` (`guarantor`) is saved in `bill_to_json` only when chosen, and printed as the payer's heading.
- `openapi.json` rewritten. `pnpm tool-calls` rewrote `tool-calls.json` (new optional reply fields); call numbers unchanged; the kit's copy unchanged.
- **Tests:**
  - `clientAccounts.test.ts` (9);
  - `workstream.test.ts` (recipients, the named title and the To line);
  - the test database applies migration 137 (`test/fakes.ts`).
- **Guide:** `apps/api/AGENTS.md` 2.11.

## Immediate (the requester)

1. Apply migration 137 first, then deploy with web patch 673: `pnpm deploy:hotDelay3`.
2. Commit.

## Open

- A forced release of a client account that has history (docs/14).
