# Outstanding Task List: Repository Patch 152

<small>Version 1.0</small><br>
<small>Updated Dec 9, 2026 6:42pm</small>

**Track:** Repository  **Version:** 1.2.0  **Patch:** 152  **Patch date:** 12-09
**Previous list:** `Outstanding Task List_Patch151_12_09.md`
**Same change set:** API patch 129 and web patch 695. No migration.
**Asked for (the requester, Dec 9, 2026, bug entry B001 "Support Primary and Secondary Email Addresses for Contacts"):** store and show a Primary Email and an optional Secondary Email for a person; allow more than one email on a contact; in `data-kr-element="contact-identity-details"` show two emails at most.

## Completed by this patch

- Contracts (`contacts.ts`): `emailSecondary` (optional, nullable) on the contact record. (`contactEdits.ts`): `emailSecondary` on the create and update bodies.
- **More than two emails** (the requester, Dec 9, 2026: "I thought I said that only two will display on the contact card, but we can add multiple emails"; then "Yes, up to ten"): contracts `CONTACT_MAX_EMAILS` 10, `CONTACT_MAX_OTHER_EMAILS` 8, `ContactOtherEmail` and `otherEmails` on the record; `ContactOtherEmailInput` and `otherEmails` (max 8) on the create and update bodies. The first build allowed two emails; that limit was not asked for.
- No migration: the second email is one more row of `individual_contact_method` or `entity_contact_method` (`contact_type` `email`, not primary, label "Secondary email"). It works for people and businesses.
- Read-only look at the live database (Dec 9, 2026): 11 people already hold two to four open emails, one primary each; their oldest other email now shows as the second email; their third and fourth are `otherEmails`, editable in the contact editor and named on the card by "+n more".

## Not done

- Email recipient lists (WorkStream email, billing documents) still offer only the primary email.
- Email 3 and on are always typed by hand: Read with AI, the paste and the WorkStream New contact box fill only the first email; `POST /v1/leads` with `person` (the New contact box's Lead) does not take a second email.
- The contact editor's help tour does not mention Email 2.
- The browser check of the editor and the card was not done (sign-in needs the requester); `pnpm check` is the evidence.

## Immediate (the requester)

1. `pnpm deploy:hotDelay3`. This change set needs no migration.
