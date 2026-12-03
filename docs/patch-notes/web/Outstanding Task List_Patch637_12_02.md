# Outstanding Task List: Web Patch 637

<small>Version 1.0</small><br>
<small>Updated Dec 2, 2026 11:28pm</small>

**Track:** Web (`apps/web/package.json`)
**Version:** 1.1.5  **Patch:** 637  **Patch date:** 12-02
**Previous list:** `Outstanding Task List_Patch636_12_02.md`
**Same change set:** API patch 88 (deploy it first). Branch `impeccable-11-09`. No migration.

## Completed by this patch

- **Six tags of the person's own** (the requester): `++` and `+++` can be changed in Preferences → WorkStream tags. All six boxes are in one row with one Save Changes; the read-only row is gone.
- The editor, its prompt, the HELP dialog and Entry Context follow the person's own six tags.
- The four tags people saved earlier stay. If one of them starts with `+`, the new tag it is in the way of is off until it is changed, and the card says so.

### Checks

- `pnpm check` passed: contracts 78, tool kit 32, documents 39, API 1424, external API 5, sandbox 151, Feedback Viewer 54, web 896 tests. `pnpm build:web` passed.
- Looked at on a local page (not signed in): the six boxes, a clash (message and red boxes), a good change, and the editor with the defaults and with `~` and `&&` (list, New contact after a name, Escape). A fault found there was fixed: a box in a clash never turned red. Nothing was saved there.
- Not tried signed in.

## Known limits

- The limit of one to three symbols for each tag is unchanged.
- From patch 636: Add contact and Create Lead have no paste box, so no Read with AI.
- From patch 635: an unfinished new contact is not kept after leaving; a website is not part of the duplicate check or the search; a contact's notes show only in Edit contact; a second phone shows as the Cell phone there; staff users are not listed under `++`; only the composer uses Entry Context.

## Later

- Help tour: not asked yet (help tours are on hold).
- From patch 634: the chosen Tasks filter is not remembered after a reload; leads have no Tasks tab of their own; the client's Tasks tab was not tried signed in with real records; stage 3 step 4 (one conversation), stage 4 (review) and stage 5 (FB-0021).
