# Outstanding Task List: Web Patch 683

<small>Version 1.0</small><br>
<small>Updated Dec 7, 2026 10:14pm</small>

**Track:** Web  **Version:** 1.1.5  **Patch:** 683  **Patch date:** 12-07
**Previous list:** `Outstanding Task List_Patch682_12_07.md`
**Same change set:** repository patch 143 (the voice notes plan, `docs/20_Voice_Notes_Plan.md`). No API change, no migration.
**Asked for:** the requester, Dec 7, 2026: "Start stage V1", after deciding "I don't want to send things to the Browser servers ... Lets try the experimental implementation before implementing the Whisper server."

## Completed by this patch

- **The microphone in every note editor.** `DictationButton` comes after Clear in `RichNoteEditor`, so it is in the Workstream composer, a client's composer, Edit note and task descriptions. It turns red while listening, and the line under the note shows the words not yet final (`rich-note-dictation-line`).
- **On this computer only.**
  - `dictationSupport.ts` (`canDictateOnDevice`) greys the microphone unless the browser's recognizer has `processLocally` and `SpeechRecognition.available`.
  - `dictationSession.client.ts` is loaded on the first press. It asks `available({ langs: ['en-US'], processLocally: true })`. "Downloadable" downloads the language once (`install`). "Downloading" or "unavailable" gives the reason under the note.
  - It sets `processLocally = true` and reads it back before `start()`.
  - `service-not-allowed` or `language-not-supported` stops dictation for good. There is never a fallback to a server.
  - The words are never logged.
- **Restarts and stops.**
  - The recognizer is started again after a pause. Three quick ends in a row stop it.
  - The microphone stops on: a second press, Escape (handled, so a dialog around the note stays open), Clear, the parent's `clear` (after a send), leaving the note, or leaving the page.
- **Free cleanup.** `dictationText.ts`, with tests:
  - removes um, uh, ah, er and hmm, and "you know" at either end of a phrase;
  - keeps a doubled word once, except "had had", "that that" and numbers;
  - turns spoken "comma", "question mark", "exclamation point", "new line" and "new paragraph" into marks;
  - turns "period", "full stop", "colon" and "semicolon" into marks only as a phrase's last word, or before a new line;
  - writes "I" for "i", adds capitals, and adds a space in front when needed.
- **Typed in like typing.** `dictationInsert.client.ts` puts each phrase in at the caret (the end when the caret is elsewhere) with `insertText` and `insertLineBreak`, so each phrase is one Ctrl+Z. The editor reads the note again afterwards, so drafts, "Leave without saving?" and Send see the words.
- **Icon.** `microphone` in `KRHomebaseIcon`.
- **Help tour.** The Workstream editor tour's note step has an "Or say it" picture (`DictatePicture`). It is a picture rather than a step because a tour allows seven steps at most. The tour's version was not raised.
- `apps/web/AGENTS.md` 4.42: a "Dictation, on this computer only" bullet.

## Checks

- Tests: `dictationText.test.ts` (6) and `dictationSession.test.ts` (7). A stand-in recognizer shows that a session never starts without `processLocally`, refuses an unavailable or still-downloading language, downloads a downloadable one first, hands over phrases, listens on after silence, and stops on `service-not-allowed`.
- `pnpm check` passed. That covers the type check and every package's tests: web 1094, API 1730.
- The app's own browser pane (Chromium 156) was checked on the login page:
  - It has `SpeechRecognition` with `processLocally` and `available`.
  - It answers "unavailable" for English on the computer, so the microphone there would show the reason and send nothing.
- The composer itself was not opened: the pane was not signed in.
- Not tried with a real microphone (see Immediate 3).

## Immediate (the requester)

1. Commit, with repository patch 143.
2. Deploy: `pnpm deploy:hotDelay3`. No migration.
3. Try it in desktop Chrome or Edge. Press the microphone in the Workstream composer, allow the microphone, and speak a sentence with "um", "comma" and "period".
   - The first press may download English speech, once.
   - A grey microphone means this browser cannot keep speech on the computer. Its tip says so.
4. Answer the voice notes plan's section 8. V2 (spoken chips) needs question 3; V3 (Tidy with AI) needs question 2.

## Open

- **Voice notes V2 to V5.** See `docs/20_Voice_Notes_Plan.md`.
- **Decision (help tour):** raise the editor tour's version (so people see it again, now with the microphone) or not. This is the requester's choice. Carried from lists 681 and 682.
- Entry Context layout polish on the client tab. Carried.
- From list 680:
  - The feed tour's version.
  - Leads has no tour.
  - The contact editor's tour does not name the Lead search.
