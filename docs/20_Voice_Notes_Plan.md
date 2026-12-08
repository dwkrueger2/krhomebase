# Voice Notes (Dictation in the Note Editor): Plan

<small>Version 1.2</small><br>
<small>Updated Dec 8, 2026 10:40am</small>

**Status:** stage V1 built (web patch 683) and tried by the requester ("The microphone behavior works well", Dec 8, 2026; the voice bar in web patch 684). Stage V3, Tidy with AI, built as designed in section 5 (API patch 122, web patch 685, repository patch 144). Stages V2, V4 and V5 not started. Decisions 1 to 3 are made (section 2); the questions in section 8 are open.

## 1. What the requester asked (Dec 7, 2026)

> "In the workstream composer ... I want to add voice to text where someone could chat in there and then send it to AI for cleanup on the note from all the ums and ahs. ... Is it already built into the browser ...? How do we integrate some of the shortcuts that we have with this? As people type in notes, they might have a client that they're talking about or a matter number, and it'd be nice if we could automatically add those chips in there. ... Remember to always think performance and to minimize GPT calls."

A text-message composer will come later. This plan starts with the WorkStream composer.

## 2. The requester's decisions (Dec 7, 2026)

1. **Audio never goes to the browser maker's servers.** "I don't want to send things to the Browser servers. That needs to be avoided for privacy reasons and our commitment to privacy." Dictation runs only where the browser turns speech into text on the computer itself. There is no fallback to a server, ever, without a new decision.
2. **Try the browser's on-device recognition first; a Whisper server comes later, if at all.** "Lets try the experimental implementation before implementing the Whisper server. I worry about context with our jargon with whisper." Stage V5 (section 5) is held until stages V1 and V2 have been used.
3. **A Tidy button; the Auto AI switch stays** (Dec 8, 2026): "Work on the AI tidy design. Keep the toggle but add a tidy button." Tidy is pressed by the person, once per note; the greyed Auto AI switch keeps its place for stage V4. Earlier (Dec 7, 2026) the requester asked for "some format that JSON that it should actually come and send back for the available chips" without "too heavy context", and accepted that the cost per note is small.

## 3. What exists today

- **One note editor.** `RichNoteEditor` (`apps/web/features/communications/components/RichNoteEditor.client.tsx`) is every note editor: the composer, Edit note and task descriptions (web patch 638). A fix there reaches every composer (web patch 681).
- **Chips.** The tag prefixes (`@@` client, `##` matter, `!!` person or lead, `$$` business, `++` any contact, `+++` new contact; each person's own, read with contracts `workstreamTagsOf`) find records in the browser's contact list, leads and staff (`workstreamTags.ts`, `rankTagLeads`, `useTagLeads`). `replaceWithChips` (`workstreamChipInsert.client.ts`) puts chips into the note. The first client chip sets the entry's client (`useWorkstreamComposer`).
- **Typed types.** Slash commands and type cues are read by `parseWorkstreamSlashCommands` (`communicationTypes.ts`).
- **A place for AI.** The greyed, disabled **Auto AI** switch above Send (`workstream-auto-ai-toggle`, `WorkStreamRTE`, web patch 591).
- **How a feature asks a model.** `generateGptText` (`apps/api/src/platform/gptGenerate.ts`) with a purpose from contracts `GPT_GENERATE_PURPOSES` (today `billing-note-suggestion` and `contact-text-reading`), the person's or the firm's model (`chooseGptModel`), an hourly limit counted from audit rows, and an audit row that never holds the text. The AI billing note (`features/billing-note/`) and Read with AI (`features/contact-reading/`, with its check that the answer holds nothing the text did not) are the patterns.
- **The microphone is not blocked.** The web app sends no `Permissions-Policy` header. Outside tools' frames keep `allow=""` (no microphone), which stays.

## 4. The browser's speech recognition

- **The Web Speech API** (`SpeechRecognition`; `webkitSpeechRecognition` in Chrome) is built into Chrome, Edge and Safari. Firefox does not offer it. No package is installed. The browser asks for the microphone once per site (https or localhost).
- **By default it is not private.** Chrome and Edge normally send the audio to Google's or Microsoft's servers. That default is refused (decision 1).
- **On the computer only.** The page sets `processLocally = true` before starting (marked experimental). Before the button is offered, the page asks whether English recognition is available on this computer, and may ask the browser to download it the first time. The method names are the specification's (`SpeechRecognition.available`, `SpeechRecognition.install`) and are checked again against the browsers when V1 is built.
- **When it is not available,** the microphone button is greyed with the reason ("Dictation needs speech recognition on this computer, which this browser does not offer"). It never starts without `processLocally`.
- **Our jargon.** `phrases` (contextual biasing, also experimental) gives the recognizer a list of words to favor: the chosen client's people, matter numbers, staff names and the firm's terms. It costs nothing and is the answer to the jargon concern before any server is considered.
- **Which computers.** Desktop Chrome and Edge are expected to work; Safari and Firefox probably will not. Section 8 asks which browsers staff use.

## 5. Stages

### V1: the microphone and free cleanup (web only; no AI, no API)

**Built in web patch 683** (`DictationButton`, `dictationSession.client.ts`, `dictationSupport.ts`, `dictationText.ts`, `dictationInsert.client.ts`). Two changes from the outline below: the words not yet final show in a line under the note rather than at the caret (simpler, and the note is still never redrawn), and the tour has an "Or say it" picture in its note step (a tour has seven steps at most). "Period", "full stop", "colon" and "semicolon" become marks only as a phrase's last word, so "the trial period ended" keeps the word; a phrase that ends on the word ("the trial period") still gets a full stop.

- **Button.** A microphone button in `RichNoteEditor`'s formatting row, beside Clear, so every note editor has it. Pressed: listening (a red dot and "Listening"); pressed again, Escape, Send, Clear, leaving the editor or leaving the page: stopped.
- **`useDictation`** (`features/communications/useDictation.client.ts`), loaded only on the first press (`lazy` import), so nobody downloads it until they use it. Continuous listening with interim results; it starts again by itself after the browser's pause limit, while the button is on.
- **Words while speaking** show as grey text at the caret, drawn in a layer outside the note, so the note and the composer do not redraw for each word.
- **Finished phrases** go into the note at the caret with `insertText`, one undoable edit each (Ctrl+Z takes back one phrase), as Pick from page does (`markerInsert.ts`).
- **Free cleanup,** a pure function `cleanDictation.ts` with tests: um, uh, ah, er, "you know" removed; doubled words ("the the") removed; sentences capitalized; spoken "comma", "period", "question mark", "new line" turned into punctuation.
- **Unsaved work and drafts** behave as typing does: the browser draft keeps the dictated words; Leave without saving asks as before.
- **Help tour.** The Workstream editor tour gets a step for the microphone (web AGENTS, Help tours, rule 2).

### V2: chips from speech, and suggested chips while typing (web only; no AI)

- **The matcher** (`spokenTags.ts`, pure, tested) reads each finished phrase. Its lookup tables (client numbers, matter numbers, LCIDs, normalized names) are built once per contact-list version from what the composer already holds, so each phrase is a lookup, not a search.
- **Codes become chips at once.** "Client three oh seven" is the 307 chip; "matter three oh seven point one" the 307.1 chip; "lead L twelve" the L012 chip. Spoken numbers are normalized first ("three oh seven", "three hundred seven", "307"). An exact code is one record, so it is safe; it goes in with `replaceWithChips` and sets the entry's client as `@@` does.
- **Names are offered, not chipped.** A name ("John Harris") is shown in the existing tag list under the editor, Tab to take it, because a name can be several people. The chosen client's own people come first; the match uses `lib/fuzzy-match` with a high threshold.
- **Spoken types.** "Log as phone call", "log as note" choose the types through `parseWorkstreamSlashCommands`'s table.
- **Biasing.** While listening, `phrases` carries the chosen client's names and matter numbers, the staff list and the spoken command words (section 4).
- **Typing.** The same matcher may offer a chip when "307.1" is typed without `##`: offered in the tag list only, never changed by itself.

### V3: Tidy with AI (API, contracts, GPT Worker, web)

**Built in API patch 122, web patch 685 and repository patch 144** (decision 3), with the parts marked "later" still to come.

- **The button.** A wand (**Tidy**, `rich-note-tidy`) after the microphone in `RichNoteEditor`'s formatting row, so every note editor has it (web patch 681's rule). It is offered for any note, typed or dictated, greyed while the note has fewer than four words or while Tidy is switched off. Pressing it stops dictation first. One call per press; the same text pressed again on the same page reuses the answer kept in memory.
- **What is sent** (`noteCleanupText.ts`, web): the note as plain text, one line per line. Each chip and each link becomes a numbered token (`⟦1⟧`, `⟦2⟧`), so the model never sees client names or addresses and cannot change or drop a chip or a link. Bold, italic and underline are not sent and are not kept; the preview says so when the note had any. No list of possible chips, no client record, no earlier entries: only the note (at most 5,000 characters) and the built-in instructions.
- **What comes back:** one JSON object, `{"note": "...", "mentions": [{"text": "...", "kind": "client|matter|person|lead|business"}]}`. `note` is the tidied note with every token in place. `mentions` are names or numbers in the note that are not chips yet (at most eight).
- **Checked before it is shown** (`apps/api/src/features/note-cleanup/rules.ts`): every token exactly once and no other; no digits, email or web address that the note did not have; between 40% and 130% of the note's words (plus five). A reply that fails is refused (502 `NOTE_CLEANUP_REPLY_REFUSED`, with the reason), and the note is not changed.
- **Seen before it is taken.** The tidied note shows under the editor, chips and links drawn back in, with **Accept** (one undoable edit; Ctrl+Z puts the note back) and **Keep mine**. Typing in the note while the preview shows closes it, since it no longer matches.
- **Mentions** are listed in the preview ("Not tagged yet: Sarah Harris (person)") so the person can tag them with their own prefix. **Later (V3b):** match them in the browser against the contact list, leads and staff (`workstreamTags.ts`) and offer a chip for each; never add one by itself.
- **API:** contracts `noteCleanup.ts`; purpose `workstream-note-cleanup` (in `GPT_GENERATE_PURPOSES` and the GPT Worker, deployed first); `POST /v1/workstream/note-cleanup` (staff roles, `WORKSTREAM_ROLES`; closed to outside tools); `GET` (staff) and `PUT` (super admin) `/v1/firm/note-cleanup`, the `lookup` settings row `lk_kr_note_cleanup` (on, hourly limit; defaults on and 60); an audit row (resource `workstream`, action `NOTE_CLEANUP`) with the model, characters and tokens only, never the text; 2,048 output tokens, 45 seconds; the person's model, else the firm default (`chooseGptModel`).
- **Settings card:** Firm Settings → Billing Rates → **Tidy with AI** (On, Limit an hour), under Read with AI.
- **Later (V3c):** a Test for a super admin (as Read with AI has); the firm's own style words for tidying; one call that answers both the tidied note and the billing note.
- **Cost (estimate, Dec 7, 2026):** about 450 tokens of instructions, the note (about 200 tokens a dictated minute) and about 250 tokens back: 800 to 1,000 tokens a press. The GPT Model Gateway's usage report shows the real numbers (`request_kind` `workstream-note-cleanup`).

### V4: Auto AI and the text-message composer

- The Auto AI switch's behavior (section 8, question 2).
- The text-message composer uses the same `RichNoteEditor`, so it has dictation and chips without new work.

### V5: a Whisper server (held; decision 2)

Only if the on-device recognizer is not good enough or not available on the firm's computers. Workers AI runs Whisper in our own Cloudflare account, so audio would go to our Worker rather than to Google or Microsoft; that is still a server, so it needs the requester's decision first. Whisper takes a short prompt of words to favor, which may help with jargon, but less than a list made from our own records. Costs one call per recording.

## 6. Performance and GPT calls

- Dictation and the matcher run in the browser: no API call per phrase, no GPT call per phrase.
- Interim words are drawn outside the note; the note changes only when a phrase is finished; Entry Context redraws only when the note's chips change (`workstreamNoteChipKey`, as today).
- The dictation code is downloaded only on the first press.
- GPT is called only by Tidy with AI (and later Auto AI), once per press, with the chips and links turned into tokens; the answer is kept for the page, so pressing again on the same text calls nothing.

## 7. Privacy rules

1. Never start recognition without `processLocally = true`; never fall back to a server.
2. No audio is recorded, stored or sent by KR Homebase.
3. The dictated text is a note like a typed one: never logged; the AI call (V3) sends it only on a press, without the chips' names or the links' addresses, and its audit row holds counts only.
4. A browser that cannot keep speech on the computer gets no dictation, with the reason.

## 8. Open questions for the requester

1. **Browsers:** which browsers and computers do staff use? On-device recognition is expected in desktop Chrome and Edge only.
2. **Auto AI (stage V4):** the Tidy button is the pressed form (decision 3). Should the switch, when on, tidy on Send when the note was dictated and is over a word count, still showing the preview first?
3. **Spoken words:** which words will people say for tags and types ("client", "matter", "lead", "log as ...")?
4. **Firm terms for biasing:** a short list of the firm's words (practice terms, product names) to add to `phrases`, kept where? (A `lookup` settings row is the obvious place.)

## 9. Sources

- [MDN: SpeechRecognition.processLocally](https://developer.mozilla.org/docs/Web/API/SpeechRecognition/processLocally)
- [MDN: SpeechRecognition.phrases](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition/phrases)
- [MDN: Using the Web Speech API](https://developer.mozilla.org/docs/Web/API/Web_Speech_API/Using_the_Web_Speech_API)
- [Chromium: Intent to Ship, Web Speech API contextual biasing](https://groups.google.com/a/chromium.org/g/blink-dev/c/FAoeEf5hcTg)
- [Microsoft Edge: Speech recognition API](https://learn.microsoft.com/en-us/microsoft-edge/web-platform/speech-recognition-api)
