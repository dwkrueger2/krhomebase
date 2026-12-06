# Outstanding Task List: API Patch 111

<small>Version 1.0</small><br>
<small>Updated Dec 6, 2026 4:51pm</small>

**Track:** API  **Version:** 1.2.0  **Patch:** 111  **Patch date:** 12-06
**Previous list:** `Outstanding Task List_Patch110_12_06.md`
**Same change set:** repository patch 130. The web track is unchanged (no screen sends the new fields yet).

## Completed by this patch

- **The API saves a whole new contact in one save** (docs/17 stage 1, section 7). The requester, Dec 6, 2026: "Yes, start stage 1". No migration.
  - `POST /v1/contacts` takes every field the edit card saves, all in the same batch:
    - the fax;
    - a person's title, date of birth and Social Security number (never in the audit row);
    - a business's partnership type, management structure, EIN, state and date of formation, entity status, Secretary of State file number, state taxpayer number, XT number, registered agent name, BOI status and BOI confirmation number;
    - a business's point of contact and registered agent;
    - `relatedContactIds`;
    - `otherAddresses`, new addresses only (an id is refused); with no first address, the first of them becomes the primary one;
    - with `createClient`, the Default office (`officeId`), checked against the firm profile.
  - `lead` makes the new person a lead in the same batch, with the next LCID; the reply adds `leadId` and `lcid`. A business is refused (`VALIDATION_LEAD_NEEDS_PERSON`).
  - `POST /v1/leads` with `person` now saves the person and the lead in one batch too. Before, a refused lead could leave the person saved without it.
  - An outside tool sending `lead` needs `leads:write` as well (403 `TOOL_FORBIDDEN`).
  - New refusals: `VALIDATION_OFFICE_NEEDS_CLIENT`, `VALIDATION_OFFICE_UNKNOWN`, `VALIDATION_LEAD_NEEDS_PERSON`; the route also lists `VALIDATION_RELATIONSHIP_INDIVIDUAL_NOT_FOUND`, `VALIDATION_ADDRESS_NOT_FOUND`, `VALIDATION_INVALID_WEBSITE` and `LEAD_LCID_EXHAUSTED`.
- **Code:**
  - Contracts: `ContactCreateLead` and the shared lead fields in `leads.ts`; the new fields of `ContactCreateBody` and `ContactCreateData` in `contactEdits.ts`.
  - `contact-edits/rules.ts`: `createContact` with `ContactCreateExtra` (rows added to its batch, built again on each try); `newContactAddressStatements`; `checkedNewClientOffice`.
  - `contact-edits/queries.ts`: the inserts write the new columns; `firmProfile`.
  - `leads/queries.ts`: `insertStatements` and `isLcidClash`. `leads/rules.ts`: `newLeadRows` and `createContactWithLead`.
- `openapi.json` and `tool-calls.json` rewritten. `pnpm tool-calls` accepted the change (new optional fields only), so no call number changed.
- **Tests:**
  - `contact-edits.test.ts`: a whole person, a whole business, more addresses with no first one, the Default office, the lead, and the refusals saving nothing.
  - `leads.test.ts`: a person and their lead are saved together or not at all, with eight tries on a taken LCID.
  - `tools.test.ts`: `lead` from a tool without `leads:write` is refused; with it, saved.
- Guide: `apps/api/AGENTS.md` 2.6 (Contacts).

## Checks

- `pnpm check` passed: API 1687 tests, web 1026, and the packages.
- Not tried against the live database: nothing was saved from a browser.

## Immediate (the requester)

1. Deploy: `pnpm deploy:hotDelay3`. No migration. Only the API changed; the web Worker may be deployed with it or left as it is.
2. Commit.

## Open

- docs/17 stages 2 and 3 (one new-contact draft and one duplicate check; the contact editor can create) are the next ones, then stage 4. They wait for the requester's word.
- The deploy tool check (`pnpm deploy:check-tools`) runs before the deploy; the new fields are optional, so no tool should stop.
