# Outstanding Task List: API Patch 114

<small>Version 1.0</small><br>
<small>Updated Dec 6, 2026 6:39pm</small>

**Track:** API  **Version:** 1.2.0  **Patch:** 114  **Patch date:** 12-06
**Previous list:** `Outstanding Task List_Patch113_12_06.md`
**Same change set:** web patch 670, repository patch 134.

## Completed by this patch

- **"See Lead L012" for a lead made later.** The requester, Dec 6, 2026, asked whether a lead made later for a person already saved should also add "See Lead": "Yes". No migration.
  - `POST /v1/leads` with `individualId`, for a person who has no lead, adds `See Lead <LCID>` at the end of their notes, in the lead's own batch (`LeadQueries.insert`).
  - A person who already has a lead gets that lead back (`created: false`) and no line.
  - The lead's audit row names the line.
  - The contract's `individualId` describes it; `openapi.json` was rewritten. `pnpm tool-calls` changed nothing.
- **Tests:** `leads.test.ts` covers the line alone, after notes, and no line for a person who already has a lead.
- **Guide:** `apps/api/AGENTS.md` 2.9.

## Immediate (the requester)

1. Deploy with web patch 670 (API first): `pnpm deploy:hotDelay3`. No migration.
2. Commit.

## Open

- docs/17 stage 6 (Add user and Google sign-in use the contact that has the email) is next for the API.
