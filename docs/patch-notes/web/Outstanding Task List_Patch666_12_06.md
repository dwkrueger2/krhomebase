# Outstanding Task List: Web Patch 666

<small>Version 1.0</small><br>
<small>Updated Dec 6, 2026 4:35pm</small>

**Track:** Web  **Version:** 1.1.5  **Patch:** 666  **Patch date:** 12-06
**Previous list:** `Outstanding Task List_Patch665_12_06.md`
**Same change set:** API patch 110, repository patch 129.

## Completed by this patch

- **The contact editor saves the phone and address kinds.** The requester, Dec 6, 2026: "Yes build the phone and address kind API".
  - **The draft** holds `phoneKind`, `phoneSecondaryKind` and `addressType`, and each further address its `addressType`. They are read from the contact (`contactsStore.client.ts`, `draftFromContact`).
  - **Empty** means the saved label does not say a kind. The card then shows Office for the first number and Cell for the second (`shownPhoneKind`, `contactEditPaste.ts`).
  - **The phone rows** open with the saved kinds. A kind that changes, whether chosen, set by a paste or put back by a revert, is written back to the draft. A row that shows what the draft already shows writes nothing, so opening a contact does not make the form dirty.
  - **The change check** (`draftsMatch`) compares the kinds as shown. **The save** sends a kind only when it changed (`kindChanges`), so a label that never said one is left alone.
  - **Each address heading has a Kind list**: Home, Mailing, Billing, Business, Registered office.
    - The markers are `contact-edit-address-type` and `contact-edit-other-address-type-<n>`.
    - It shows while the address is folded.
    - It is saved with the address list.
  - The phone kind list's hover text no longer says "not saved yet".
- Tests (`contacts.test.tsx`):
  - the kinds read into the draft;
  - Office shown equals no kind;
  - a kind change counts;
  - only changed kinds are sent;
  - an address kind change counts.
- Guide: `apps/web/AGENTS.md` 4.27 (the contact editor bullet).

## Checks

- `pnpm check`: see the report of this change set.
- **Not tried in the browser:** signing in needs the Cloudflare human check. Still to see:
  - the Kind lists in the address headings, folded and open;
  - a changed phone kind showing Save Changes, then reading back after a save.

## Immediate (the requester)

1. Deploy with API patch 110 (API first): `pnpm deploy:hotDelay3`. No migration.
2. Commit.

## Open

- **Creating a contact still uses the older forms.** Add contact and Create new → Client or contact open `ContactCreateDialog`; Create Lead opens `LeadCreateDialog`. Making the editor the one create form is `docs/17_Contact_Creation_Review.md` 1.4, stages 1 to 4. They wait for the requester's word.
- The New contact box (WorkStream `++`) does not send kinds yet. It has no kind lists.
- Carried from web patch 665: the Save Changes colour, and stage D7 (Attendance's typed times).
