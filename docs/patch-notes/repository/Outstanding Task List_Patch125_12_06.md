# Outstanding Task List: Repository Patch 125

<small>Version 1.0</small><br>
<small>Updated Dec 6, 2026 1:51pm</small>

**Track:** Repository  **Version:** 1.2.0  **Patch:** 125  **Patch date:** 12-06
**Previous list:** `Outstanding Task List_Patch124_12_06.md`
**Same change set:** web patch 663, API patch 109.

## Completed by this patch

- **`docs/17_Contact_Creation_Review.md` 1.0 (new).** Every way a contact is made:
  - six screens;
  - Google sign-in;
  - the firm profile;
  - outside tools.

  It finds that `ContactDetailEditDialog` is enough for one form, with four additions:
  - a create mode;
  - the type choice;
  - the duplicate question;
  - one create batch.

  It proposes stages C1 to C7 and asks three questions.
- **`docs/16_Date_Time_Picker_Plan.md` 1.3:**
  - the three behaviors kept (the requester, Dec 6, 2026);
  - the coverage check: no browser date box is left, and `apps/test` is reached only through its development doors.
- **`packages/contracts/src/contactReading.ts`:** `fax`, `phoneKind`, `phoneSecondaryKind` (API patch 109).
- **Guides:**
  - root `AGENTS.md` 2.56 (docs/17);
  - `apps/api/AGENTS.md` 2.4;
  - `apps/web/AGENTS.md` 4.24 (`registerTour`);
  - `apps/test/README.md` 1.4.

## Immediate (the requester)

1. Deploy with API patch 109 and web patch 663: `pnpm deploy:hotDelay3`. No migration.
2. Commit.

## Open

- docs/17's questions (WorkStream `++`, the create mode's first choice, Users and sign-in linking).
- Carried from repository patch 124: see that list.
