# Outstanding Task List: API Patch 112

<small>Version 1.0</small><br>
<small>Updated Dec 6, 2026 5:13pm</small>

**Track:** API  **Version:** 1.2.0  **Patch:** 112  **Patch date:** 12-06
**Previous list:** `Outstanding Task List_Patch111_12_06.md`
**Same change set:** web patch 667, repository patch 131.

## Completed by this patch

- **The lead in the one-contact read.** The requester, Dec 6, 2026: the editor's header should say Lead. No migration.
  - `GET /v1/contacts/{contactId}` gives `leadLcid`, the LCID of the person's newest lead that is not converted.
  - The list (`INDIVIDUAL_LIST_COLUMNS`) and a business give null, to keep the list light.
  - Contract: `leadLcid` in `packages/contracts/src/contacts.ts`, optional.
- `openapi.json` and `tool-calls.json` were rewritten. `pnpm tool-calls` accepted the new optional field, so no call number changed and the tool kit's copy did not change.
- **Tests:** `contact-edits.test.ts`. The stage 1 lead test also reads the contact back: `leadLcid` is `L042` in the one-contact read and null in the list.
- **Guide:** `apps/api/AGENTS.md` 2.7 (Contacts).

## Checks

- `pnpm check`: see the report of this change set.

## Immediate (the requester)

1. Deploy with web patch 667: `pnpm deploy:hotDelay3`. No migration.
2. Commit.

## Open

- docs/17 stages 4 to 7 wait for the requester's word.
