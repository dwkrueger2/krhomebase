# Outstanding Task List: Web Patch 694

<small>Version 1.0</small><br>
<small>Updated Dec 9, 2026 2:05pm</small>

**Track:** Web  **Version:** 1.1.5  **Patch:** 694  **Patch date:** 12-09
**Previous list:** `Outstanding Task List_Patch693_12_09.md`
**Same change set:** API patch 128 and repository patch 151. No migration.
**Asked for:** see repository list 151.

## Completed by this patch

- **Up to ten phones in the contact editor** (`ContactEditPasteCard`): after the two phone slots, + Phone adds rows held in the draft's `otherPhones` (`contact-edit-other-phone-<n>`, kind `contact-edit-phone-kind-<n>`), any kind, the same kind more than once; Fax stays one number (choosing Fax on an extra row moves it to the fax; a fax made a phone with both slots full becomes an extra row). Removing a slot's row moves the first extra number into it. The "At most two phones and a fax" tip is now "At most 10 phones and a fax".
- Draft and save (`types.ts` `KRContactPhone`, `ContactEditDialog`): `otherPhonesMatch`, each extra number checked ("Phone 3: ..."), sent only when changed; a new contact sends them (`newContactDraft.ts`); a refused field is labeled "Other phones".
- Browser store: `otherPhones` read from the API, kept in the cache (`cacheLacksNewFields` reloads a cache without it once).
- **Contact card** (`ContactIdentityDetails`, `contact-identity-details`): the phone rows are the saved phones in order, labeled by kind, the first four only (`cardPhones`, `CARD_PHONE_LIMIT`), "+n more" past them (`contact-more-phones`), then Fax. The empty Home row is gone; no phone shows one "No phone recorded" row.
- **WorkStream notes fold at five lines** (`NoteFold`, `note-fold`): the feed's note bubble and the client tab's selected entry card show five lines, a fade, "...." and the `chevron` with Show more; open, Show less. Short notes show no indicator. The entry's own full view shows the whole note.
- **Tour X** (`TrainerCard`, `trainer-close`): a small X on the "Step n of m" tab ends the tour as Skip tour does. `components/trainer/DESIGN.md` 1.6.
- `apps/web/AGENTS.md` 4.52.

## Not done

- Browser check (sign-in needs the requester).
- The contact editor's tour does not show the extra phone rows.

## Checks

- `pnpm check` (result in the answer of Dec 9, 2026).
