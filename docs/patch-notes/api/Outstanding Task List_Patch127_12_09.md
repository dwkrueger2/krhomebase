# Outstanding Task List: API Patch 127

<small>Version 1.0</small><br>
<small>Updated Dec 9, 2026 1:39pm</small>

**Track:** API  **Version:** 1.2.0  **Patch:** 127  **Patch date:** 12-09
**Previous list:** `Outstanding Task List_Patch126_12_09.md`
**Same change set:** web patch 693 and repository patch 150. Migration 150 goes first.
**Asked for:** see repository list 150.

## Completed by this patch

- **A person's Related Entities from the person's side:** `PATCH /v1/contacts/{contactId}` and `POST /v1/contacts` take `relatedEntityIds` for a person (ignored for a business). Only `entity_contact` rows with the role Related contact (`lk_entity_contact_role_related_contact`) are touched: a business left out of the list ends its row (`end_date`, audit `ended`), one added back restores its earlier row, a new one inserts `ect_<uuid>`. Point of contact, registered agent and every other role are left alone. Left out of the body: nothing changes. A business that does not exist refuses the save (422 `VALIDATION_RELATED_ENTITY_NOT_FOUND`), nothing saved. Same batch and audit as the rest of the save.
- **Employee** (`client_member.member_role` `employee`, migration 150): accepted by `PUT /v1/clients/{clientId}/account` through contracts `CLIENT_MEMBER_ROLES`; it is an `accountMemberships` entry, never the Client (`CLIENT_MEMBER_CLIENT_ROLES` unchanged).
- `openapi.json` and `tool-calls.json` rewritten (POST and PATCH `/v1/contacts` are open to tools; the field is new and optional).
- `apps/api/AGENTS.md` 2.21: Contacts and Client accounts sections.

## Not done

- More phones on one contact (repository list 150).

## Checks

- `contact-edits.test.ts`: link, keep when left out, end, restore the same row, the point of contact untouched, the GET shows the business, a missing business refused with nothing saved, a new person created with a business. `clientAccounts.test.ts`: an Employee saved and labeled. `pnpm check`: see web list 693.

## Immediate (the requester)

1. Migration 150 first, then `pnpm deploy:hotDelay3` (API and web together).
