# Outstanding Task List: Web Patch 635

<small>Version 1.0</small><br>
<small>Updated Dec 2, 2026 10:04pm</small>

**Track:** Web (`apps/web/package.json`)
**Version:** 1.1.5  **Patch:** 635  **Patch date:** 12-02
**Previous list:** `Outstanding Task List_Patch634_12_02.md`
**Same change set:** API patch 86 (deploy it first). Branch `impeccable-11-09`. No migration.

## Completed by this patch

- `++` in a WorkStream note lists every client, lead, person and business.
- **New contact**, its last line, opens a box in Entry Context, or a pop-out where there is none.
- Pasted text fills the box by patterns (no AI), with a second phone and the website. Guesses are marked Check. A trade name ("Sample's Electric") reads as a business.
- The box has Phone 2, Website and **Notes**. Notes are saved with the contact (a lead: in its inquiry words, as Create Lead does).
- The website shows on the contact's page, the record panel and Entry Context, and can be changed in Edit contact.
- Add contact and Create Lead use the same duplicate check: every contact, checked again by the API. Create Lead offers **Use this person**. Both ask "Leave without saving?", and their create button is orange while changed.
- One duplicate check over the whole contact list: Use, or Create anyway.
- The new contact's chip replaces the typed `++name`.
- `++` is in the composer's hint, the HELP dialog and Entry Context's empty words.

### Checks

- `pnpm check` passed: contracts 76, tool kit 32, documents 39, API 1394, external API 5, sandbox 151, Feedback Viewer 54, web 882 tests.
- `pnpm build:web` passed.
- Looked at in a local test page with made-up contacts: the list, paste, Check marks, the duplicate warning, Use, Create anyway, the API's refusal, a new client becoming a client chip, Send waiting, "Leave without saving?" with Stay, and the box moving between Entry Context and the pop-out as the width changes; the second phone, website and notes; Add contact and Create Lead with matches, the API's refusal, leaving, and Use this person.
- Not tried signed in with real records. The editor of a saved entry was not opened in the test page.

## Known limits

- An unfinished new contact is not kept after leaving (it asks first). Discarding the entry's draft closes it too.
- Pasted text is read by patterns: an unusual name or address may stay blank or need fixing.
- A website is not part of the duplicate check, and contacts cannot be searched by it.
- A contact's notes show only in Edit contact, as before.
- A second phone shows as the Cell phone in Edit contact (the screen's name for that place).
- Staff users are not listed under `++` (they are under the client tag).
- Only the composer uses Entry Context; editing a saved entry uses the pop-out.

## Later

- Stage 2 of `++`: an AI model reads the pasted text. Not started.
- Help tour: not asked yet (help tours are on hold).
- From patch 634: the chosen Tasks filter is not remembered after a reload; leads have no Tasks tab of their own; the client's Tasks tab was not tried signed in with real records; stage 3 step 4 (one conversation), stage 4 (review) and stage 5 (FB-0021).
