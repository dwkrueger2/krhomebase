# Outstanding Task List: Web Patch 638

<small>Version 1.0</small><br>
<small>Updated Dec 3, 2026 12:07am</small>

**Track:** Web (`apps/web/package.json`)
**Version:** 1.1.5  **Patch:** 638  **Patch date:** 12-03
**Previous list:** `Outstanding Task List_Patch637_12_02.md`
**Same change set:** repository patch 100 (migration 100, apply it first) and API patch 89. Branch `impeccable-11-09`.

## Completed by this patch

- **Entry Context in single lines** (the requester): each contact is one line. Resting the pointer on it opens its phones, email, website and address, each with Copy and Insert. Pressing the name keeps it open.
- **A contact or client pressed in an entry** opens its line in Entry Context. The contact card no longer covers the screen. The whole record is one press away (the small arrow on the open line).
- **Links:** with words selected and a web address copied, Ctrl+K or a paste links the words. A click follows a link; a right-click changes it. A pasted address with nothing selected goes in as a link. Addresses written as plain words can be clicked.
- **One note editor** (`RichNoteEditor`) for the composer, the entry editor, the task's description and New task. A task's description takes bold words, links and tags.
- **Notes are drawn through one stronger cleaner** (contracts `cleanNoteHtml`, the same one the API uses). A tag in a task description that is edited again is still removed whole.

### Checks

- `pnpm check` passed: contracts 82, tool kit 32, documents 39, API 1425, external API 5, sandbox 151, Feedback Viewer 54, web 904 tests. `pnpm build:web` passed.
- Tried in headless Chrome with made-up data (nothing saved to the database): Entry Context (lines, resting, Copy, leaving, a pressed tag); Ctrl+K, paste over words, paste with nothing selected, undo, right-click, click, Ctrl+K with no address copied; the task's description (edit, link, Escape, save) and New task.
- Not tried signed in, and not in a pop-out window.

## Known limits

- A picture pasted into a note is not kept.
- Chrome asks once whether KR Homebase may read the clipboard, for Ctrl+K. Plain paste never asks.
- Chrome does not open a folder or file link (`file:///`) from a web page. The link box has Copy for those.
- A description already opened for editing does not change while someone else saves the task.

## Later

- Help tour: not asked yet (help tours are on hold).
- Stage 3 step 4 (one conversation), stage 4 (review) and stage 5 (FB-0021).
