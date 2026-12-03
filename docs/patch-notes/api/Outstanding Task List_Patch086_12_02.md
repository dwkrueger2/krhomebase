# Outstanding Task List: API Patch 86

<small>Version 1.0</small><br>
<small>Updated Dec 2, 2026 10:04pm</small>

**Track:** API (`apps/api/package.json`)
**Version:** 1.2.0  **Patch:** 86  **Patch date:** 12-02
**Previous list:** `Outstanding Task List_Patch085_12_02.md`
**Same change set:** Web patch 635. Branch `impeccable-11-09`. No migration.

## Completed by this patch

- `POST /v1/contacts` and a new person in `POST /v1/leads` take an address (street, suite, city, state, ZIP), a second phone and a website.
- A contact's website is read back and can be changed or removed with `PATCH /v1/contacts/{contactId}`. It uses the existing `web` contact method, so there is no migration. Only http and https addresses are taken (422 `VALIDATION_INVALID_WEBSITE`).
- Both take `duplicateCheck`: the same email, phone or name as any contact refuses the save (409 `CONTACT_POSSIBLE_DUPLICATE`) unless that contact was approved. Without it, nothing changes for other callers.
- The tool sandbox answers the same refusal.

### Checks

- `pnpm check` passed: contracts 76, tool kit 32, documents 39, API 1394, external API 5, sandbox 151, Feedback Viewer 54, web 882 tests.
- Not deployed. Not tried on the live database.
- Tests cover the website, the second phone, a match by email, phone and name, an approved match, a past client, no check asked for, and the saved address.

## Known limits

- The check and the save are two steps: two people saving the same person in the same instant could both succeed.
- A phone in KR Homebase with fewer than ten digits is not compared.

## Later

- From patch 85: an entry's note does not follow a later change to its task's description; a task whose entry was deleted gets a new one only when its client changes; a task for a lead can be made only on one of the lead's WorkStream entries.
