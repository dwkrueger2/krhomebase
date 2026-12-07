# Outstanding Task List: API Patch 113

<small>Version 1.0</small><br>
<small>Updated Dec 6, 2026 5:50pm</small>

**Track:** API  **Version:** 1.2.0  **Patch:** 113  **Patch date:** 12-06
**Previous list:** `Outstanding Task List_Patch112_12_06.md`
**Same change set:** web patch 669, repository patch 133.

## Completed by this patch

- **"See Lead L012" on a new lead's person.** The requester, Dec 6, 2026: a lead has notes of its own, so the person should point to the lead ("See Lead [Lead ID]"), not carry the lead's notes. No migration.
  - Applies to every path that makes a person with a lead (`POST /v1/contacts` with `lead`, `POST /v1/leads` with `person`): `See Lead <LCID>` is added at the end of the person's notes, after any notes sent.
  - `ContactCreateExtra.contactNote` gives the line. On each try, `createContact` now builds the extra rows first (the LCID is chosen before the person's row is written) and saves them after the person.
  - The contract's `lead` field describes it; `openapi.json` was rewritten. `pnpm tool-calls` changed nothing (call numbers unchanged).
- **Tests:** `contact-edits.test.ts` covers the line alone and after notes; `leads.test.ts` covers `POST /v1/leads` with `person`.
- **Guide:** `apps/api/AGENTS.md` 2.8.

## Immediate (the requester)

1. Deploy with web patch 669 (API first): `pnpm deploy:hotDelay3`. No migration.
2. Commit.

## Open

- A lead made for a person already here (`individualId`) adds no line. The requester may want it.
