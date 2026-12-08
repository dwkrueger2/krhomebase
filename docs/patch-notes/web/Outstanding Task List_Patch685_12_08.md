# Outstanding Task List: Web Patch 685

<small>Version 1.0</small><br>
<small>Updated Dec 8, 2026 10:52am</small>

**Track:** Web  **Version:** 1.1.5  **Patch:** 685  **Patch date:** 12-08
**Previous list:** `Outstanding Task List_Patch684_12_07.md`
**Same change set:** API patch 122 and repository patch 144 (voice notes stage V3, Tidy with AI). No migration.
**Asked for:** the requester, Dec 8, 2026: "The microphone behavior works well. Work on the AI tidy design. Keep the toggle but add a tidy button."

## Completed by this patch

- **The wand.** Every note editor (`RichNoteEditor`, so every composer, Edit note and the task description) has a wand after the microphone (`NoteTidyButton`, `rich-note-tidy`).
  - Pressed, it stops dictation first (and waits 0.7 seconds for its last words when it was on), then reads the note.
  - Chips, links, pictures and Social Security-shaped numbers become tokens (`⟦1⟧`) in the browser; their HTML never leaves it (`features/note-cleanup/noteCleanupText.ts`).
  - Only the tokened text is sent (`tidyNote`, `POST /api/v1/workstream/note-cleanup`). The same text again on the page is answered from memory (20 answers).
- **The preview** under the note (`rich-note-tidy-preview`): the tidied note with the chips and links put back and cleaned by `cleanNoteHtml`, **Accept** (Signal Orange; one undoable edit) and **Keep mine**, "Not tagged yet: ..." for names the model noticed, "Bold, italic and underline are not kept." when the note had them, and the model with its tokens.
- Typing, Clear and the parent's clear close the preview. The wand is grey while the note is empty or Tidy is switched off (`useNoteCleanupOn`, asked once a minute).
- **Settings.** Firm Settings → Billing Rates → **Tidy with AI** (`NoteCleanupCard`): On and the hourly limit (super admin saves; Unsaved Changes Standard).
- The `wand` icon in `KRHomebaseIcon`.
- The greyed **Auto AI** switch is unchanged (stage V4).
- `apps/web/AGENTS.md` 4.44: a "Tidy with AI" bullet.

## Checks

- `noteCleanupText.test.ts` (8 tests): tokens for chips, links, pictures and SSN-shaped numbers, lines, formatting, and putting the pieces back.
- `pnpm check` passed: the type check and every package's tests (web 1102, API 1751).
- **Not tried live.** The Tidy call needs the GPT Worker of repository patch 144, and `pnpm dev` writes the live database. The wand was not opened in the browser.

## Immediate (the requester)

1. Commit, together with API patch 122 and repository patch 144 (and web patches 683 and 684 and repository patch 143 if those are not committed yet).
2. Deploy the GPT Worker first, then API and web (the repository list 144 has the commands). No migration.
3. Write a note with a chip and a few sloppy words, press the wand: the preview should keep the chip, and Accept then Ctrl+Z should put the note back.

## Open

- **V3b:** offer the "Not tagged yet" names as chips (now only listed).
- **V3c:** a super admin's Test dialog on the settings card, as Read with AI has.
- **Help tour:** the editor tour does not name the wand yet; raising its version is the requester's choice.
- **Voice notes V2, V4 and V5.** See `docs/20_Voice_Notes_Plan.md`; V4 (Auto AI) needs its question 8.2.
- Carried from list 684: the editor tour's version; Entry Context layout polish on the client tab; the feed tour's version; Leads has no tour; the contact editor's tour does not name the Lead search.
