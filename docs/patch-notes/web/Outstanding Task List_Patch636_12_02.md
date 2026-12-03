# Outstanding Task List: Web Patch 636

<small>Version 1.1</small><br>
<small>Updated Dec 2, 2026 10:56pm</small>

**Track:** Web (`apps/web/package.json`)
**Version:** 1.1.5  **Patch:** 636  **Patch date:** 12-02
**Previous list:** `Outstanding Task List_Patch635_12_02.md`
**Same change set:** Repository patch 99 and API patch 87 (deploy both first). Branch `impeccable-11-09`. No migration.

## Completed by this patch

- **Read with AI** in the New contact box (stage 2 of `++`). It sends the pasted text only when pressed.
- Every field it changes, and the notes, show Check. What the person typed stays.
- **Stop** ends the wait.
- **The Read button is gone** (the requester). Pasted text is read at once, typed text when the person leaves the box. After the AI has read, only a new paste is read again.
- **`+++`** opens New contact at once (the requester), and so does a `+` after a name (`++Ann Example+`). Closing the box takes a bare `++` out of the note and puts the cursor back.
- **Preferences → WorkStream tags** shows `++` and `+++` (the requester). They are the same for everyone, so they cannot be changed there.
- Firm Settings → Billing Rates → Read with AI: on or off, limit an hour, Test.

### Checks

- `pnpm check` passed: contracts 76, tool kit 32, documents 39, API 1423, external API 5, sandbox 151, Feedback Viewer 54, web 895 tests. `pnpm build:web` passed.
- Looked at on a local page with made-up answers (no real AI call, not signed in): the button, the wait, Stop, a refusal, the Check marks, the settings card and its save, the Test dialog. Two faults found there were fixed: the fields moved down while the AI read, and the Test dialog squeezed its text box. Not looked at on a phone-sized screen.
- Also tried there: `+++`, a `+` after a name, Escape, typed text read when the box is left, and the tags in Preferences.
- Not tried signed in, or with a real AI model.

## Known limits

- Add contact and Create Lead have no paste box, so no Read with AI.
- From patch 635: an unfinished new contact is not kept after leaving; a website is not part of the duplicate check or the search; a contact's notes show only in Edit contact; a second phone shows as the Cell phone there; staff users are not listed under `++`; only the composer uses Entry Context.

## Later

- Help tour: not asked yet (help tours are on hold).
- From patch 634: the chosen Tasks filter is not remembered after a reload; leads have no Tasks tab of their own; the client's Tasks tab was not tried signed in with real records; stage 3 step 4 (one conversation), stage 4 (review) and stage 5 (FB-0021).
