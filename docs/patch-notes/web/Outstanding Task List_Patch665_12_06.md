# Outstanding Task List: Web Patch 665

<small>Version 1.0</small><br>
<small>Updated Dec 6, 2026 3:15pm</small>

**Track:** Web  **Version:** 1.1.5  **Patch:** 665  **Patch date:** 12-06
**Previous list:** `Outstanding Task List_Patch664_12_06.md`
**Same change set:** repository patch 127.

## Completed by this patch

- **The Legacy contact editor is removed.** The requester, Dec 6, 2026: "I think this concludes the contact editor design. Remove Legacy editor".
  - The Paste & fill design moved from `apps/test/client-editor-dialog` into `features/contacts`:
    - `components/ContactEditPasteForm.client.tsx` (was `ContactEditPreview`);
    - `components/ContactEditPasteCard.client.tsx`;
    - `contactEditPaste.ts`;
    - `personDuplicates.ts`;
    - `trainer/contactEditorTour.tsx`;
    - their tests.
  - `ContactEditDialog` draws it directly. The **Test design** switch, the `kr.contactEditor.preview` choice and the lazy `@test` import are gone.
  - Removed: `ContactEditCard.client.tsx` and `EntityEditSections.client.tsx`, which only the Legacy card used.
  - The parts others still use are moved unchanged into `components/ContactEditParts.client.tsx`:
    - `getIndividualDisplayName`;
    - `ClientNumberAvailability`;
    - `ClientEditCardCurrentMatters`;
    - `ClientEditCardRelatedContacts`.
  - The tour is listed in `app/trainerTours.ts` and named in the trainer's Impeccable brief (1.4). It opens the first time someone opens the editor.
  - The development-only width check (`apps/test/checks`) is no longer drawn in the editor.
  - Tests:
    - `contactEditPasteCard.test.tsx`: every field still shows, and no width check;
    - `contacts.test.tsx`: draws the new card.
  - Guides:
    - `apps/web/AGENTS.md` 4.26;
    - `apps/test/README.md` 1.5, with a new "Moved out" section;
    - the `/test` index no longer lists the contact editor.
- **New contact box: an X beside the tour flag.** The requester: "The cancel ... is below the fold ... Add an X up next the flag".
  - It does what **Cancel** does, which stays at the bottom with Create. With unsaved work it asks "Leave without saving?" first, as the standard requires.
  - It is left out when the box is popped out, because that window has its own X.
- **Feedback: KR Homebase's own close.** The requester: leaving without saving "still response with system alert dialog ... This should be a krhomebase dialog".
  - The Feedback window's blue header has an X. With unsent work it asks "Discard changes without saving?" in that window.
  - On Discard, the browser's warning is turned off first and the window then closes, so no browser box shows.
  - The window's own title-bar X, and reloading the main window, can still only show the browser's "Leave site?". No page can replace that box (Unsaved Changes Standard, item 4).
- **The New contact tour's paste step** names "Input received". Its version is not raised: the change is a wording change.

## Checks

- `pnpm check`: see the report of this change set.
- **Not tried in the browser:** signing in needs the Cloudflare human check. Still to see:
  - the editor;
  - the editor tour opening by itself;
  - the New contact X;
  - the Feedback header X.

## Immediate (the requester)

1. Deploy with web patches 663 and 664 (and API 109) if they are not out yet: `pnpm deploy:hotDelay3`. No migration.
2. Commit.

## Open

- **Save Changes colour.** The editor, now deployed, uses Active Blue (web patch 660, the requester). The root `AGENTS.md` Unsaved Changes Standard (item 2) and `DESIGN.md` name Signal Orange. The requester decides which one is written down.
- In the editor, pasted text not yet applied does not count as unsaved work.
- Phone kinds other than Fax are not saved, and an added address's kind is not recorded (API patch 108 and 109 lists).
- `docs/17_Contact_Creation_Review.md`: stages C1 to C7 are not started.
- Stage D7 (Attendance's typed times) is not started.
