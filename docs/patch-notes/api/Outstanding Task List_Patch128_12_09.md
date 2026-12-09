# Outstanding Task List: API Patch 128

<small>Version 1.0</small><br>
<small>Updated Dec 9, 2026 2:05pm</small>

**Track:** API  **Version:** 1.2.0  **Patch:** 128  **Patch date:** 12-09
**Previous list:** `Outstanding Task List_Patch127_12_09.md`
**Same change set:** web patch 694 and repository patch 151. No migration.
**Asked for:** see repository list 151.

## Completed by this patch

- **Read** (`contacts/rules.ts`): `otherPhoneRows` (the open phone rows not in the two slots of `contactMethodSlots`, oldest first, at most 8) and `otherPhones` on every person and business (`id`, `phone`, `phoneKind` from the label).
- **Create** (`contact-edits/rules.ts`): `otherPhones` saved as more phone rows (not primary, labeled by kind or Additional phone, each a millisecond later than the one before so the order holds); an entry with an id is refused (422 `VALIDATION_PHONE_NOT_FOUND`); the extra numbers count in the duplicate check.
- **Edit** (`otherPhoneStatements`): left out, nothing changes; sent, the whole list: an id the contact holds after its first two changes that row (a new kind relabels it, an empty number ends it), no id adds a row, a row left out is ended (`valid_to`). Any other id refuses the save (422 `VALIDATION_PHONE_NOT_FOUND`), so the two slot rows and other contacts' phones are never touched. `VALIDATION_PHONE_NOT_FOUND` is on the POST and PATCH error lists.
- Tests (`contact-edits.test.ts`): create in order and the refused id; edit adds, changes, keeps the order, ends left-out and emptied rows, two of the same kind; an unknown id and a list of nine refused with nothing saved.
- `openapi.json` and `tool-calls.json` rewritten: the field is new and optional, so `pnpm tool-calls` kept call numbers (contacts POST and PATCH, call 1).
- `apps/api/AGENTS.md` 2.22: Contacts, "More phones".

## Not done

- The contact-reading answer (Read with AI) gives two phones and a fax only.
