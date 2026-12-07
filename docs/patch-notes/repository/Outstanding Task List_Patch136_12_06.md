# Outstanding Task List: Repository Patch 136

<small>Version 1.0</small><br>
<small>Updated Dec 6, 2026 10:40pm</small>

**Track:** Repository  **Version:** 1.2.0  **Patch:** 136  **Patch date:** 12-06
**Previous list:** `Outstanding Task List_Patch135_12_06.md`
**Same change set:** none (a data fix; the API and web tracks did not change).

## Completed by this patch

- **Migration 136, a data fix** (`docs/Schema_8.0/migrations/Migration_Patch136_12_06_joint_account_291.sql`; the requester, Dec 6, 2026: fix Yeang 291 before invoice 12 is sent):
  - Client 291 becomes the joint (group) account "Brian Yeang and Jennifer Yeang".
  - Brian is the primary member. He receives bills and signs the engagement.
  - Jennifer is a spouse member and receives bills. Whether she signs the engagement is to be set by the requester in the file before applying.
  - Their relationship becomes spouse.
  - Matter 291.0, its 4 time entries and draft invoice 12 stay on the same account.
  - No schema change. No deploy is needed: the API and the web already read group accounts.

## Immediate (the requester)

1. In the file, set Jennifer's `signs_engagement` to 1 if she signed the engagement letter.
2. Run the file's "Check first" query, apply the file, then run its "Verify afterwards" query.
3. Open Brian Yeang and Jennifer Yeang in Contacts. Both should show 291 and the "Group Client" pill.
4. Open invoice 12. Check the printed name, then the To field of Send Invoice, before sending it.
5. Commit.

## Open

- **The joint-account plan** (account members editor, the editor's joint account, recipients by "receives bills", Guarantor or Bill to, estate accounts, date of death, the training module) waits for the requester's approval.
- **Until the members editor exists:** changing Client status or the client number on Brian or Jennifer is refused (`VALIDATION_CLIENT_NOT_LINKED`).
- Carried: docs/17 stage 7. The Save Changes colour (web patch 665 list).
