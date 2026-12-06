# Outstanding Task List: API Patch 110

<small>Version 1.0</small><br>
<small>Updated Dec 6, 2026 4:35pm</small>

**Track:** API  **Version:** 1.2.0  **Patch:** 110  **Patch date:** 12-06
**Previous list:** `Outstanding Task List_Patch109_12_06.md`
**Same change set:** web patch 666, repository patch 129.

## Completed by this patch

- **The phone and address kinds are saved.** The requester, Dec 6, 2026: "Yes build the phone and address kind API." No migration.
  - **Phones:** the kind is the contact method's `label`, as imported rows already had it:
    - office: "Work phone";
    - cell: "Mobile phone";
    - home: "Home phone";
    - other: "Other phone".
  - The contact read gives `phoneKind` and `phoneSecondaryKind` (`phoneKindOfLabel`). A label that does not say ("Phone", "Primary phone", "Additional phone") is null.
  - `POST /v1/contacts` and `PATCH /v1/contacts/{contactId}` take both kinds. When a kind is left out or null, the label stays. `PATCH` relabels a row only when its label does not already say that kind, so an imported "Mobile" is kept.
  - **Addresses:** the kind is the link's `address_type_lookup_id`, set from the `lookup` rows of category `address_type` (`lk_address_type_home`, `_mailing`, `_billing`, `_business`, `_registered_office`; checked read-only on `krhomebase`).
    - `addressType` is on the primary address and on each of `otherAddresses`.
    - Both routes read and take it. Left out or null, it is unchanged.
    - An audit row is written when it changes.
  - Contracts:
    - `CONTACT_PHONE_KINDS`, `ContactPhoneKind`, `CONTACT_ADDRESS_TYPES` and `ContactAddressType` in `contacts.ts`;
    - the new optional fields on the record, `ContactOtherAddress`, `ContactCreateBody`, `ContactUpdateBody` and `ContactOtherAddressInput`.
- `openapi.json` and `tool-calls.json` rewritten. `pnpm tool-calls` accepted the new optional fields, so no call number changed.
- Tests (`contact-edits.test.ts`):
  - saving each kind, then reading it back;
  - relabeling with a new kind;
  - a kind left out stays as it was;
  - an imported label that already says the kind is kept;
  - no kind is read where a label does not say one;
  - creating a contact with and without kinds.
- Guide: `apps/api/AGENTS.md` 2.5 (Contacts).

## Checks

- `pnpm check`: see the report of this change set.
- Not tried against the live database: nothing was saved from a browser.

## Immediate (the requester)

1. Deploy with web patch 666: `pnpm deploy:hotDelay3`. No migration. The API goes first in that script.
2. Commit.

## Open

- **One change in what shows where:** a second phone saved with a kind no longer says "Additional phone". When it is a contact's only phone, the read shows it as the first phone, with its kind. Nothing is lost.
- `docs/17_Contact_Creation_Review.md` 1.4, stage 1 ("The API saves a whole new contact in one save"): `POST /v1/contacts` should take everything `PATCH` takes, with a lead in the same save. It waits for the requester's word.
