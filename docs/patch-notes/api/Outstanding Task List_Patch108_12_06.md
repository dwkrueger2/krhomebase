# Outstanding Task List: API Patch 108

<small>Version 1.0</small><br>
<small>Updated Dec 6, 2026 12:45am</small>

**Track:** API  **Version:** 1.2.0  **Patch:** 108  **Patch date:** 12-06
**Previous list:** `Outstanding Task List_Patch107_12_05.md`
**Same change set:** web patch 661, repository patch 123.

## Completed by this patch

- **More than one address on a contact** (the requester, Dec 6, 2026: "Fix the API to add another address"):
  - Every contact now carries `otherAddresses`: its current addresses after the primary one, oldest first, each with its address id (contracts `ContactOtherAddress`). The primary address is still `addressLine1` to `postalCode`.
  - `PATCH /v1/contacts/{contactId}` takes `otherAddresses` (at most 5; contracts `ContactOtherAddressInput`).
    - **Left out:** nothing changes. The Legacy editor and older browsers send nothing.
    - **Sent:** it is the whole list.
      - An entry with the id of an address the contact holds changes that address.
      - An entry without an id adds an address (`is_primary` 0).
      - An entry with every field empty, or an address left out of the list, is taken off. Its link gets `valid_to`; the `address` row stays.
    - An id the contact does not hold refuses the whole save: 422 `VALIDATION_ADDRESS_NOT_FOUND`.
    - The primary address is never changed by the list.
  - No migration: `individual_address` and `entity_address` already allow many rows per contact.
  - A contact's `updatedAt` now counts its other addresses too.
- `openapi.json` and `tool-calls.json` rewritten. The route is open to tools (`contacts:write`, call 1). The field is new and optional, so older tools are unaffected and the call number was not raised.
- Tests (`contact-edits.test.ts`):
  - add, change and take off, and leaving the list out;
  - an id belonging to someone else is refused and nothing is saved.
- Guide: `apps/api/AGENTS.md` 2.3 (Contacts).

## Immediate (the requester)

1. Deploy this API with web patch 661 (`pnpm deploy:hotDelay3`). The API goes first, as the script does, so the web app never sends `otherAddresses` to an API that refuses it.
2. Commit.

## Open

- **The kind of each phone** (Cell, Office, Home, Fax, Other) is shown in the contact editor's test design but not saved. The API holds an Office number, a Cell number (`Additional phone`) and a Fax. Saving the kind needs a change like this one, for contact methods. Plan it before building.
- **An address's kind** (home, mailing, business) is not recorded; every added address takes the first one's `use_context`.
- Carried from patch 107: see that list.
