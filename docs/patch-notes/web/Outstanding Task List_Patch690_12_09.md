# Outstanding Task List: Web Patch 690

<small>Version 1.0</small><br>
<small>Updated Dec 9, 2026 9:23am</small>

**Track:** Web  **Version:** 1.1.5  **Patch:** 690  **Patch date:** 12-09
**Previous list:** `Outstanding Task List_Patch689_12_08.md`
**Same change set:** none (web only). No API change, no migration.
**Asked for:** the requester, Dec 9, 2026: "Let's add a very small splash of color to the microphone and the tidy up. Let's add just a rainbow border around the tidy up icon, and I don't know what would work well. Let's do yellow because that's the color of the unprocessed chips."

## Completed by this patch

- **The wand** (`NoteTidyButton`, `rich-note-tidy`): a 1px rainbow ring drawn over the button's own border (`rich-note-tidy-rainbow`), in the `RainbowBusySpinner`'s colors so AI work reads as one family. A mask leaves only the ring, so the icon, the hover color and the greyed state are unchanged (greyed, the ring dims with the button).
- **The microphone** (`DictationButton`, `rich-note-dictate`): while not listening, the icon is the probable chip's yellow (`--kr-theme-workstream-tag-probable-line`) mixed 70/30 with the button's own text color, so it is a clear yellow on the dark Communication Colors and a readable olive yellow on a page. While listening it stays red, as before.
- Both are in every note editor, since `RichNoteEditor` draws them (the composers, Edit note, a task's description).
- `apps/web/AGENTS.md` 4.48 (the Tidy with AI bullet).

## Checks

- Seen in the in-app browser on `/test/note-chips` (no sign-in needed, nothing saved): the classes compiled and the buttons drawn with the editor's own dark and page classes, side by side with B, enabled and greyed. Not seen inside a signed-in note editor (the browser's sign-in had ended).
- Web type check and tests passed (123 files, 1190 tests). Only `apps/web` changed, so the other packages were not run again.

## Immediate (the requester)

1. Commit (with API patch 125, repository patch 148 and web patch 689 if those are still uncommitted).
2. Deploy the web (`pnpm deploy:hotDelay3`), after the API of patch 125 if that is not live yet. No migration.
