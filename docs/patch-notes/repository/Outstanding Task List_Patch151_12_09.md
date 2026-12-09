# Outstanding Task List: Repository Patch 151

<small>Version 1.0</small><br>
<small>Updated Dec 9, 2026 2:05pm</small>

**Track:** Repository  **Version:** 1.2.0  **Patch:** 151  **Patch date:** 12-09
**Previous list:** `Outstanding Task List_Patch150_12_09.md`
**Same change set:** API patch 128 and web patch 694. No migration.
**Asked for (the requester, Dec 9, 2026):** "Yes build the multiple phone numbers", with these notes: "lets fix this to add up to 10 separate phone number but only list the 1st 4 on the contact card", whether several numbers of the same kind can be held ("multiple offices"), long WorkStream notes "truncated by design at 5 lines but expand as necessary" with a drop-down arrow and "....", and an "X" on the tour tab ("Step 6 of 7") to exit the tour.

## Completed by this patch

- Contracts (`contacts.ts`): `CONTACT_MAX_PHONES` (10), `CONTACT_MAX_OTHER_PHONES` (8), `ContactOtherPhone` and `otherPhones` on the contact record. (`contactEdits.ts`): `ContactOtherPhoneInput` and `otherPhones` (at most 8) on the create and update bodies.
- Several phones of the same kind are allowed (two Office numbers, for example); the kind is the phone's label, as since API patch 110. No migration: the phones are more rows of `individual_contact_method` and `entity_contact_method`.

## Not done

- The contact editor's help tour does not mention the extra phone rows; ask the requester whether to add a step.
- Read with AI and the WorkStream New contact box still fill two phones only.
- The browser check of the editor, the card, the note fold and the tour X was not done (sign-in needs the requester); `pnpm check` is the evidence.

## Immediate (the requester)

1. If migration 150 is not applied yet, apply it first (repository list 150), then `pnpm deploy:hotDelay3`. This change set needs no migration of its own.
