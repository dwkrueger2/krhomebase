# Outstanding Task List: Web Patch 696

<small>Version 1.0</small><br>
<small>Updated Dec 9, 2026 7:50pm</small>

**Track:** Web  **Version:** 1.1.5  **Patch:** 696  **Patch date:** 12-09
**Previous list:** `Outstanding Task List_Patch695_12_09.md`
**Same change set:** API patch 130 and repository patch 153. No migration.
**Asked for:** see repository list 153 (B004 to B006).

## Completed by this patch

- **B006** (`OutsideToolsAdmin`): each tool's `tbody` alternates `--kr-theme-table-row-background-1` and `-2`; a 3px `--kr-theme-accent2` bar on the first cell of both its rows (the User Settings bar); the rule under each tool at half the line color. No padding added.
- **B005, Billing link** (`BillingTabHeader`, `BillingClientPanel`): the client number and name are a button (`billing-open-contact`) opening the client's Contact Detail through `BillingClientLinkContext`.
- **B005, billing button** (`ContactIdentityDetails`): Client Billing Account (`contact-detail-billing-account`), navy with white text, in the left column under the phones; disabled for a contact with no client account, as before. Removed from `ContactDetailCard`.
- **B005, notes** (`ContactNotesInline`, new): full width; a click on the text or the pencil edits it; leaving the box saves (`saveContactNotes`) with the spinner; Escape puts it back; Revert after a save, kept by `ContactDetailWorkspace` for that contact; the store gets the saved contact; `useReportUnsavedChanges('contact-notes', ...)`; only for people who may edit the contact.
- **B004** (`FeedbackRequestForm`): the microphone and the wand above the text (`feedback-text-tools`), the text box 24px shorter so the form still fits; `DictationButton` and `NoteTidyButton` work on a `<textarea>` (`insertDictatedInField`, `plainTextForCleanup`, `tidiedPlainText`): markers, web addresses and Social Security-shaped numbers are sent only as tokens.
- Tests: `contacts.test.tsx` (the button's place, notes editable only for editors), `noteCleanupText.test.ts` (plain text tokens).
- `apps/web/AGENTS.md` 4.54.

## Not done

- See repository list 153.
- The Feedback tour's step on the text does not mention the microphone and the wand (its words are still true).
