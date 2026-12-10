# Outstanding Task List: Web Patch 695

<small>Version 1.0</small><br>
<small>Updated Dec 9, 2026 6:42pm</small>

**Track:** Web  **Version:** 1.1.5  **Patch:** 695  **Patch date:** 12-09
**Previous list:** `Outstanding Task List_Patch694_12_09.md`
**Same change set:** API patch 129 and repository patch 152. No migration.
**Asked for:** see repository list 152 (B001).

## Completed by this patch

- **Contact editor** (`ContactEditPasteCard`): an envelope button (`addEmail` in `KRHomebaseIcon`, `contact-edit-add-email`) at the end of the Website row opens an **Email 2** row (`contact-edit-paste-emailSecondary`), shown also whenever the contact holds a second email; its wastebasket (`contact-edit-remove-email-secondary`) empties and hides it.
- **Up to ten emails** (the requester, Dec 9, 2026: "we can add multiple emails"): with Email 2 shown, the envelope button adds Email 3 and on (the draft's `otherEmails`, `contact-edit-other-email-<n>`, wastebasket `contact-edit-remove-other-email`), until ten; removing Email 2 moves the next one up. `emailsProblem` (`newContactDraft.ts`) checks every email after the first and refuses a repeat ("Email 4: the same as an email above it."); `otherEmailsMatch` sends the list only when it changed; create mode sends `otherEmails`; the duplicate check compares every email on both sides. The card adds "+n more (open Edit to see every email)" under the two emails (`contact-more-emails`). The store and cache keep `otherEmails`.
- `ContactEditDialog`: the draft holds `emailSecondary`; it is checked as the first email is and may not repeat it ("Second email: ..."), and sent only when changed.
- Create mode (`newContactDraft.ts`): the same check, and `emailSecondary` in the create body. The duplicate check compares the first and second emails on both sides (`newContactForm.ts`).
- **Contact card** (`ContactIdentityDetails`): the Email row (`contact-email-row`), then the second email (`contact-email-secondary-row`) only when there is one; two at most.
- The contact list store and cache keep `emailSecondary`; a cache without it is reloaded in full once (`cacheLacksNewFields`).
- Tests (`newContactDraft.test.ts`): the check, the body, and the duplicate question on a second email and on Email 3 and on.
- `apps/web/AGENTS.md` 4.53.

## Not done

- See repository list 152.
