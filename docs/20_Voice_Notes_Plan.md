# Voice Notes (Dictation in the Note Editor): Plan

<small>Version 1.6</small><br>
<small>Updated Dec 8, 2026 7:12pm</small>

**Status:** stage V1 built (web patch 683) and tried by the requester ("The microphone behavior works well", Dec 8, 2026; the voice bar in web patch 684). Stage V3, Tidy with AI, built as designed in section 5 (API patch 122, web patch 685, repository patch 144). Stage V3b (probable chips, the tag rematch and the firm's instructions) is built (API patch 123, web patch 687, repository patch 146; "As built" below). Stage V3d (suggested tasks) is planned with the requester's answers (decision 4, Dec 8, 2026; repository patch 145; questions 5 and 6 answered the same day); its Task defaults setting is built (API patch 124, web patch 688), the suggestions themselves are not. Stages V2, V4 and V5 not started. The questions in section 8 are open.

## 1. What the requester asked (Dec 7, 2026)

> "In the workstream composer ... I want to add voice to text where someone could chat in there and then send it to AI for cleanup on the note from all the ums and ahs. ... Is it already built into the browser ...? How do we integrate some of the shortcuts that we have with this? As people type in notes, they might have a client that they're talking about or a matter number, and it'd be nice if we could automatically add those chips in there. ... Remember to always think performance and to minimize GPT calls."

A text-message composer will come later. This plan starts with the WorkStream composer.

## 2. The requester's decisions (Dec 7, 2026)

1. **Audio never goes to the browser maker's servers.** "I don't want to send things to the Browser servers. That needs to be avoided for privacy reasons and our commitment to privacy." Dictation runs only where the browser turns speech into text on the computer itself. There is no fallback to a server, ever, without a new decision.
2. **Try the browser's on-device recognition first; a Whisper server comes later, if at all.** "Lets try the experimental implementation before implementing the Whisper server. I worry about context with our jargon with whisper." Stage V5 (section 5) is held until stages V1 and V2 have been used.
3. **A Tidy button; the Auto AI switch stays** (Dec 8, 2026): "Work on the AI tidy design. Keep the toggle but add a tidy button." Tidy is pressed by the person, once per note; the greyed Auto AI switch keeps its place for stage V4. Earlier (Dec 7, 2026) the requester asked for "some format that JSON that it should actually come and send back for the available chips" without "too heavy context", and accepted that the cost per note is small.
4. **Probable chips, matched in the browser** (Dec 8, 2026; stages V3b and V3d). The AI names what looks like a record; the browser matches it against the lists it already holds, so the contact list never goes to the AI. The requester's answers:
   - **A.** "Yes save as plain words. You can make this a yellow note in the Entry Context window."
   - **B.** "have the > 85% confidence prompt the user to auto match the following in a note. Give enough contect to make a decision. Approve Auto Chips pop up and [Text] --> [KRH Context] example something like Bob Smith ---> Bob Smith, Email, Phone etc"
   - **C.** Resolving "is best in the entry context".
   - **D.** "Typing inside a yellow name turn into plain words. But we want to make sure the parser is still working. Sometimes when a user types they may add a marker (@@) before a word and that should attempt a rematch with the next two words. Make sure you edge case test this because this could be buggy real fast."
   - **E.** "Tasks need context to add and AI will be good about grabbing these up."
   - **Two parts to the instructions:** "I don't want the Super Admin level workstream context to be the sole entry for the request because otherwise we could screw up the expected JSON match. So it will be 2 parts." Part 1 is built in and fixes the JSON; part 2 is the firm's own words, added when, for example, tasks are being missed: "if Note says Bob called about the funding and that it, then I would expect a task suggestion by ai and assignment and due date to be suggested by our program."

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
- **Mentions** are listed in the preview ("Not tagged yet: Sarah Harris (person)") so the person can tag them with their own prefix. Stage V3b (below) replaces this list with probable chips.
- **API:** contracts `noteCleanup.ts`; purpose `workstream-note-cleanup` (in `GPT_GENERATE_PURPOSES` and the GPT Worker, deployed first); `POST /v1/workstream/note-cleanup` (staff roles, `WORKSTREAM_ROLES`; closed to outside tools); `GET` (staff) and `PUT` (super admin) `/v1/firm/note-cleanup`, the `lookup` settings row `lk_kr_note_cleanup` (on, hourly limit; defaults on and 60); an audit row (resource `workstream`, action `NOTE_CLEANUP`) with the model, characters and tokens only, never the text; 2,048 output tokens, 45 seconds; the person's model, else the firm default (`chooseGptModel`).
- **Settings card:** Firm Settings → Billing Rates → **Tidy with AI** (On, Limit an hour), under Read with AI.
- **Later (V3c):** a Test for a super admin (as Read with AI has); the firm's own style words for tidying; one call that answers both the tidied note and the billing note.
- **Cost (estimate, Dec 7, 2026):** about 450 tokens of instructions, the note (about 200 tokens a dictated minute) and about 250 tokens back: 800 to 1,000 tokens a press. The GPT Model Gateway's usage report shows the real numbers (`request_kind` `workstream-note-cleanup`).

### V3b: probable chips, the tag rematch and the firm's instructions (built; decision 4)

**What the AI sends back (part 1, built in).** The same one call and the same JSON, with more in each mention:

```json
{
  "note": "Bob Smith called about the funding for ⟦1⟧.",
  "mentions": [
    { "text": "Bob Smith", "kind": "person", "hint": "caller about the funding", "variants": ["Robert Smith"] }
  ],
  "tasks": [
    { "what": "Call Bob Smith back about the funding", "who": "", "when": "", "why": "Bob Smith called about the funding" }
  ]
}
```

- `text` is the exact words in the tidied note (the API already refuses a mention that is not there). `kind` (client, matter, person, lead, business) is a hint for ordering only. `hint` (at most 60 characters) and `variants` (at most three other spellings, at most 40 characters each) are optional. `tasks` is stage V3d.
- The built-in instructions fix this shape. Every check of section V3 stays, and anything outside the shape is dropped by the API.

**The firm's own instructions (part 2).** A super admin may upload a Markdown file of the firm's words for tidying, for what counts as a name, and for when a note means a task (for example "a call about funding means a follow-up"). It is added after the built-in instructions, under a heading saying it cannot change the reply's shape. It is kept as the AI billing note keeps its file: R2 `DOCUMENTS`, `firm-settings/ai-instructions/workstream-note.md`, through `aiInstructions.ts` (a second name beside `billing-note`), with the earlier file kept under `history/` and an audit row. The Tidy with AI card gets Show, Download .md and, for a super admin, Upload .md. Without a file, part 1 alone is sent.

**Probable chips (after Accept).**
1. Each mention's words in the accepted note are wrapped as a **probable chip**: `<span data-ws-probable="person" data-ws-probable-id="p1">Bob Smith</span>`. It looks like a chip in yellow, with a jagged left edge beside its color, which tells the person it is not tagged yet. The jag is a Tailwind `clip-path`, no CSS file; the colors are three new theme settings (fill, line, text; light and dark) under WorkStream Colors.
2. **Never saved** (answer A). A probable chip is saved, and kept in the browser draft, as its plain words. The composer's `html()` takes them out before Send and the draft, and contracts `cleanNoteHtml` drops a span without `data-ws-tag` to its text in any case (checked by a test).
3. **Typing inside one** turns it into plain words (answer D). Backspace and Delete beside it work on its letters, not the whole chip.

**Matching, in the browser only** (`probableMatches.ts`, pure, tested):
- Every list is searched, whatever the kind says: contacts and businesses through `lib/fuzzy-match` (`contactSearchIndex.ts`, its index built once per contact-list version), leads (`useTagLeads`), staff users (as `@@` lists them) and matter numbers (the contact list's `relatedMatters`). The name, then each variant, is tried.
- Each candidate gets a score from 0 to 100. The entry's own client, that client's people and related contacts come first; an exact name scores above a close one.

**Approve auto chips (answer B).** When a probable chip's best match scores **85 or more** and no second match is within 10 points, it is offered in a box under the note, in the Tidy line's place, right after Accept:
- One row per name, ticked: **[Bob Smith] → Bob Smith · Client 307 · bob@example.com · (555) 010-0123 · Dallas**, with what makes it that record: type, client or lead code, email, phone, city, and "Related to Client 307" when it is the entry's client's person.
- **Approve selected** turns the ticked ones into chips with `replaceWithChips`, as one undoable edit (a client chip then sets the entry's client, as `@@` does). **Not now** leaves them yellow. Nothing becomes a chip without this press.

**Resolving in Entry Context (answers A and C).**
- A yellow section at the top of Entry Context, **Probable names (n)**, lists each probable chip still in the note, with a yellow notice: "Names left yellow are saved as plain words."
- Each name opens to its best one to three matches, each with the same context line and **Use**. **New contact** opens the `++` box with the name filled in. **Not a name** makes it plain words. Each is one undoable edit.
- A click on a yellow chip in the note opens its row there. Where Entry Context is not drawn (Edit note in a dialog, a task description, screens under 1024px), the same row opens in a small pop-up under the chip.

**The tag rematch (answer D).** Typing a tag prefix straight before words already written (`@@` before "Bob Smith called") makes the tag list search the next one or two words after the caret: "Bob Smith", and "Bob" when the two words find nothing. A pick replaces the prefix and those words with the chip, as one undoable edit. Today the list reads only what is typed after the prefix (`findWorkstreamTagTrigger` reads the text before the caret), so this is new.
- **Rules:** only when the caret sits right after the prefix and the next character is a letter or digit. The words stop at a space after the second word, punctuation, the end of the line, a chip or a link. The matter prefix takes the next number only (`077.1`). Typing a letter after the prefix uses what is typed, as today.
- **Edge cases, each a test:**
  - the prefix at the start of the note, in the middle of a line, and at the end (no words after it: as today);
  - one word after it; three words (two are taken);
  - punctuation straight after a word ("Bob," and "Bob Smith.");
  - a line break after the first word;
  - a chip or a link after the prefix (no rematch);
  - the prefix typed inside a yellow name (it turns into plain words first, then matches);
  - two prefixes in a row (`@@@@`);
  - each of the six tags, `++` and `+++` (New contact's shortcuts unchanged);
  - Escape (the words stay as they were);
  - Undo after a pick (the prefix and the words come back);
  - the caret moved away (the list closes);
  - Backspace over the prefix.

**Stages.**
1. **API and contracts** (API patch, no migration): the mention fields, `tasks` (shape only), part 2 (the file, its routes and the card's needs), tests.
2. **Web, the tag rematch** with every edge case above. It needs no AI, so it can go first.
3. **Web, probable chips:** the marker, its look and color settings, wrapping on Accept, plain words on save and in the draft, typing inside.
4. **Web, matching** and **Approve auto chips**.
5. **Web, Entry Context's Probable names** and the pop-up where Entry Context is not drawn.
6. **Docs:** this plan, the guides, the editor tour's note step.

**Cost:** the extra instructions and fields add about 150 tokens to a press, and the firm's file its own length.

**As built (API patch 123, web patch 687, repository patch 146; Dec 8, 2026).** Built as above, with these differences:
- **Approve auto chips** uses the matcher New contact already uses (question 6, the requester: "What ever we have been using works well"): `lib/fuzzy-match` with `autoThreshold` 0.9 and `reviewThreshold` 0.55, and a name is offered only when exactly one record is a sure (AUTO) match. Leads and staff match on the plain name (exact, or every word starting one of theirs); matters by exact number. A client chip approved this way sets the entry's client, as `@@` does.
- Approve selected makes each ticked name a chip as **one undo step each** (Ctrl+Z takes them back one at a time), not one step for all.
- Where Entry Context is not in view, a yellow name's row opens **under the note** (the Tidy line's place), not in a pop-up under the chip.
- The jagged edge has 7px of space on its left (question 6: "there will need to be a bit of space on the left for the jagged edge").
- **The rematch** also finds "Yates, Goldie" from "Goldie Yates": a search of several words matches a name whose words start with them, in any order, below a match of the whole text (`scoreTagMatch`); without it the two-word reading found too little and one word was left behind.
- **Not a name** replaces the yellow name and one plain character beside it, because Chrome keeps the look (color, background, bold) of a styled element it replaces.
- Checked in Chrome under `pnpm dev`, typing only: the rematch with Undo and Redo, the yellow look, Use, Not a name and typing inside, both places of the row, and Approve auto chips with a made-up reply in place of the AI call (nothing saved). Not yet tried with a real model.

### V3d: suggested tasks (planned; decision 4, answer E)

- **The AI finds the task** (`tasks`, at most three): `what` (a short task title), `who` (a name as said, or empty), `when` (a phrase as said, such as "by Friday", or empty) and `why` (the words of the note it came from). Part 1 asks for tasks the note implies; part 2 may say more, for the firm's habits.
- **KR Homebase chooses the person and the date:** `who` is matched in the browser against the staff list; with no match, the person writing the entry when their setting says so. `when` is read in the browser (today, tomorrow, a weekday, next week, "in 3 days", a date) with the work-date rules; with none, the person's own number of business days. Both defaults are the person's **Task defaults** under User Settings → Preferences (question 5, answered Dec 8, 2026; mockup `/test/user-settings`).
- **Shown, never added by itself:** each suggestion is a row in the entry's task strip (`WorkstreamTaskStrip`) marked Suggested, with its person and date, and **Add** and **Dismiss**. Adding one gives the entry the Task type.
- **Example:** "Bob called about the funding." gives "Call Bob Smith back about the funding", the writer, due in the default business days.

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
5. **Suggested tasks' defaults (V3d): answered Dec 8, 2026.** The requester: "Make this a user setting." Each person sets them (who gets the task when the note names no staff member: me, one or more people they choose, or their Task Settings default; due in N business days; the people added the same day: "let the user set the task to another user or task default", "Allow user to select default multiple user assignment"; API patch 125, web patch 689). User Settings → Preferences has grown too long, so it gets a left section nav, and Time Card moves onto the Employee File contact card. The design was mocked up at `/test/user-settings` (`apps/test/user-settings/`); the requester approved it ("Mockup looks good. Lets implement this in user settings") and it is built: User Settings → Preferences → Tasks → Task defaults (`TaskDefaultsCard`, preference `suggestedTaskDefaults`, key `task-defaults`; API patch 124, web patch 688).
6. **Auto chips (V3b): answered Dec 8, 2026.** The requester: "What ever we have been using works well but there will need to be a bit of space on the left for the 'jagged edge'." Built so ("As built" under V3b). The requester then asked (Dec 8, 2026) for the chip to look like the tour flag's pennant with its tails on the left and a yellow outline all round; drawn for review at `/test/note-chips` beside today's chip (web patch 688), not yet in the editor.

## 9. Sources

- [MDN: SpeechRecognition.processLocally](https://developer.mozilla.org/docs/Web/API/SpeechRecognition/processLocally)
- [MDN: SpeechRecognition.phrases](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition/phrases)
- [MDN: Using the Web Speech API](https://developer.mozilla.org/docs/Web/API/Web_Speech_API/Using_the_Web_Speech_API)
- [Chromium: Intent to Ship, Web Speech API contextual biasing](https://groups.google.com/a/chromium.org/g/blink-dev/c/FAoeEf5hcTg)
- [Microsoft Edge: Speech recognition API](https://learn.microsoft.com/en-us/microsoft-edge/web-platform/speech-recognition-api)
