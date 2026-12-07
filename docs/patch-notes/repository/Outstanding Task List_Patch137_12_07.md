# Outstanding Task List: Repository Patch 137

<small>Version 1.0</small><br>
<small>Updated Dec 7, 2026 12:39am</small>

**Track:** Repository  **Version:** 1.2.0  **Patch:** 137  **Patch date:** 12-07
**Previous list:** `Outstanding Task List_Patch136_12_06.md`
**Same change set:** API patch 116, web patch 673. Migrations 137 (schema) and 138 (data fix).

## Completed by this patch

The requester, Dec 7, 2026: "Plan otherwise approved. Try and continue on with out further requests from me."

- **Migration 136 updated for the record.** Jennifer Yeang signs the engagement (the requester set `signs_engagement` to 1 before applying, Dec 6, 2026). The file now says so, and says it was applied.
- **Migration 137** (`Migration_Patch137_12_07_account_people_date_of_death.sql`, tested in memory):
  - `individual.date_of_death`;
  - `client_member` rebuilt with the roles executor, administrator, trustee, guardian and agent;
  - five lookup rows (grandparent, grandchild; executor, administrator and trustee as entity contact roles).
- **Migration 138, a data fix** (`Migration_Patch138_12_07_yates_estate_091.sql`, tested in memory). Client 091 becomes the account of the "Estate of Goldie Fay Yates, Deceased", with Clint Edward Yates as Executor:
  - the name as on the death certificate, with both spellings in Goldie's notes;
  - Goldie's membership ended;
  - the family relationships (spouses, grandparents);
  - the merges are left to KR Homebase.
- **Contracts:** `clientAccounts.ts` (roles, member rules, account shapes); `dateOfDeath` on contacts; recipients' `receivesBills` and `role`; the Bill to `label` (Guarantor). Tests in `clientAccounts.test.ts`.
- **Documents:** the invoice prints "Guarantor" over the payer when chosen (both templates and the email).
- **Help:** `docs/help-docs/Client-and-Matter-Numbering.md` 1.2.0. "Shared Client accounts" is rewritten into four cases: a joint account, Bill to or Guarantor, an estate or trust as the Client, one person.
- **Plan:** `docs/18_Training_Certification_Plan.md` 1.0 (an outline, nothing built), with the estate account setup notes for staff.
- **Schema 8.0 pages:** `table_individual.html` (`date_of_death`), `table_client_member.html` (the roles) and `table_lookup.html` (the new rows).
- **Guides:** `AGENTS.md` 2.64 (docs/18 listed).

## Immediate (the requester), in this order

1. Migration 137: Check first, apply, verify (the commands are in the file's header and in the session's answer).
2. Deploy API patch 116 and web patch 673: `pnpm deploy:hotDelay3`.
3. Migration 138: Check first, apply, verify.
4. In KR Homebase, as super admin:
   - merge "Clint Edward Yates" (S7PH5WJ) into Clint Yates (U9UR4HK);
   - merge "Goldie Faye Yates" (M37O189) into Goldie Fay Yates (A15ETIS).
5. Enter the dates of death of Goldie and Ralph Yates on their contacts (the Died row).
6. Commit.

## Open

- **Clint and Emily Yates's own account:** to be made later through KR Homebase (the requester, Dec 7, 2026).
- **Training plan:** the questions in `docs/18` section 7, then stage 1 (lessons only).
- **Relationship types have no chooser in the editor.** Grandparent and grandchild show as labels only; a chooser is a possible later stage.
- Carried: docs/17 stage 7. The Save Changes colour (web patch 665 list).
