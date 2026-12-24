# Trainer (Help Tours) Plan

<small>Version 1.7</small><br>
<small>Updated Dec 24, 2026 12:24am</small>

**Status:** stages 1 to 4 are built (Dec 2, 2026): look B, the shared tool, the saved setting, the Feedback tour, the ? button, Help tours in Preferences, no markers for staff, and Pick and Report for tours. Stage 5 (fix what the requester finds, then deploy) is next. The deploy waits until the requester is happy with the tool.

**Stage 6 (web patch 650, Dec 4, 2026):** the tour flag replaced the ? button; one screen may hold several tours, each with its own flag, and a summary offers **Next tour**. New tours: the Workstream editor, the Workstream feed, Entry Context, the New contact box (+++), and the main overview of the frame (section 10).

**Billing Plans (web patch 652, Dec 4, 2026):** three more tours, asked for by the requester: the Billing Plans tab, the plan form and the Bill from plan window (section 10, rows 5 to 5b).

**Stage 7, built (web patch 707, Dec 13, 2026):** versions with a line saying what changed, and a red dot on the flag in place of opening again (decision T6, changed). **Stage 8, built for the first tour (web patch 721, Dec 24, 2026):** the time and fee entry tour is read aloud when the person presses **Listen** (section 11).

**Headline:** a reusable help tour. It greys a window, lights up one part at a time, and explains it on a small card. The Feedback window is the test. Later screens add only a tour file. **No database change is needed.**

## 1. What a person sees

1. They open a screen for the first time. The window turns grey and one part stays bright.
2. A card points at the bright part. It has **Back**, **Next**, a step count ("2 of 5") and **Skip**.
3. After the last step comes the **summary**: every part bright and numbered, with all the notes at once (section 4a).
4. After the summary, or Skip, the tour does not open by itself again. Skip shows one short message that says where to turn tours back on.
5. A **?** button on the screen starts the tour again at any time.
6. User Settings → Preferences has a **Help tours** section to turn tours off and on.

**Who starts with tours on:** everyone except Super Admins, who start with tours off and can turn them on. Internal Developers start on. An account that is both is a Super Admin here.

## 2. How it behaves

| Subject | Rule |
|---|---|
| What is grey | Only the window being taught. The Feedback tour greys the Feedback window; the main window stays usable. If pop-ups are blocked and Feedback opens inside the page, only its panel is greyed. |
| Clicks | The grey layer stops clicks, the bright part included. Only the card works. |
| Keyboard | Tab stays inside the card. Right arrow and Left arrow move. Escape skips. Afterwards the cursor goes back to where it was. |
| Scrolling | The tour scrolls the bright part into view. |
| Missing part | A step whose part is not on the screen is left out, and the count follows. |
| Card place | Beside, above or below the part, wherever there is room; on a small window it sits at the top or bottom. |
| Other dialogs | If any other dialog opens (idle warning, maintenance, a confirmation), the tour closes. It opens again next time. It never blocks a forced sign-out. |
| Forms | A tour never types in, changes or sends anything. |
| Motion | Short, and none for people whose computer asks for less motion. |

## 3. The Feedback tool can still see everything

Today, Pick from page ignores only Dev View's own pieces. The plan:

1. **Pick looks through the grey layer.** It still finds `data-kr-*` elements underneath. The change is one check in `useMarkerPicker.client.ts`.
2. **The card has its own markers,** so it can be reported too: `data-kr-id="KRTrainer"`, and one for each step, such as `data-kr-element="trainer-step-feedback-title"`.
3. **The page is not switched off with `inert`.** That would hide it from Pick. Clicks are stopped by the grey layer instead.
4. **Report this step** (Internal Developers): a small button on the card. It closes the tour, opens Feedback, and puts the step's marker in the text.
5. **Limit found:** Pick works only on the main window today, so it cannot pick parts of the Feedback window. Since stage 4 **Pick here** (on the form) and **Pick** (on the tour's card) work there.

## 4. The Feedback tour

Five steps. "Part" is the marker it lights up.

| # | Part | Title | Words |
|---|---|---|---|
| 1 | Kind (new markers `feedback-kind-label`, `feedback-kind-field`) | What kind of request is it? | **Bug:** something is broken or gives a wrong result. **Usability:** it works, but it is hard to find or confusing. **Feature request:** something new. **Question:** you need an answer. |
| 2 | Title (new markers `feedback-title-label`, `feedback-title-field`) | Give it a title | A title is required. It tells us what we are looking at. We fill in the area you are in, such as "Clients-Contacts>WorkStream:". You can send that as it is, or add a few words. |
| 3 | `feedback-marker-chips` (Internal Developers) | Point to the exact spot | Each part of a screen has a name, called a marker. Markers in your text show up here. They tell the AI exactly where the problem or idea is. |
| 4 | `feedback-pick-row` (Internal Developers) | Let us find the marker for you | Press Pick from page, then click a part of the main window. Its marker is added to your text at the cursor. *Picture: a click on the title bar adds* `data-kr-id="TopTitleBar"`. |
| 5 | `feedback-request-text` and `feedback-screenshot-row` together | Tell us, and show us | Three overlapping pictures that fan out, one in front at a time (below). |

**The three pictures in step 5:**

1. **Write the details.** Say what happened and what you expected. Detailed notes help us fix it sooner.
2. **Add markers here.** They can sit anywhere in your text.
3. **Mark up a screenshot.** Draw a rectangle around the problem. Cover client details with Redact. *The picture shows a rectangle around a button.*

The pictures are drawn in code with made-up content. They are never real screenshots, so no client data can appear.

**Everyone else gets three steps:** Kind, Title, and Details with screenshots. Their step shows two pictures (no marker picture), and no words about markers.

**The form changes for them too (stage 3):** the Markers row, and the marker words in the text box's hint, show only for people with developer access. Staff rely on screenshots. An Internal Developer refines the problem afterwards.

## 4a. The summary

- **All parts are bright and numbered,** and every short note shows at once. The notes are shorter than the steps.
- **Each step says where its summary note goes** (`summary: { text, place }`), so the author plans them together. The tool then checks the room on the real window.
- **A note never covers another note, or the words of a bright part.** It may sit on an empty area of a large part, such as the blank right side of the text box.
- **No room:** the notes become one numbered list at the bottom. The numbers still match the parts.
- **Last line:** how to see the tour again (**?**) and where to turn tours off or on. Buttons: Back and Done.
- **Numbers sit on the corner of each part.** The pictures moved the form a little to make room for them; the real tool does not move a screen.

## 5. Files and folders

**The engine: shared, knows nothing about any one screen** (`apps/web/components/trainer/`)

| File | Job |
|---|---|
| `DESIGN.md` | The trainer's own Impeccable design (section 7) |
| `Readme-trainer.md` | How to write a tour, with a prompt to give an AI |
| `trainer.css` | The trainer's own colors, sizes and motion; imported once by `app/globals.css` |
| `trainerTypes.ts` | The shape of a tour and a step |
| `trainerContext.ts` | How a screen offers its tour, and how Settings reads the list |
| `TrainerParts.client.tsx`, `useTrainerTour.client.tsx` | Shared buttons, words and lines; a screen's own tour |
| `trainerSteps.ts`, `.test.ts` | Next, Back, Skip, missing steps (pure rules) |
| `trainerPlacement.ts`, `.test.ts` | Where the card and its pointer go (pure arithmetic) |
| `trainerTargets.ts` | Finds and measures the bright part; joins two parts into one |
| `TrainerOverlay.client.tsx` | Draws one open tour into the right window |
| `TrainerBackdrop.client.tsx` | The grey layer and the bright opening |
| `TrainerCard.client.tsx` | The card, pointer, buttons and step count |
| `TrainerCascade.client.tsx` | The overlapping pictures |
| `TrainerSummary.client.tsx`, `trainerSummaryLayout.ts`, `.test.ts` | The summary, and where its notes go (pure arithmetic) |
| `TrainerSkipNotice.client.tsx` | The one-time message after Skip |
| `TrainerHelpButton.client.tsx` | The **?** button |
| `useTrainerFrame.client.ts` | Follows the part while the window scrolls or resizes; notices other dialogs |
| `useTrainerFocus.client.ts` | Keeps the keyboard in the card and gives the cursor back |
| `trainer.test.tsx` | Draws each kind of step, the summary and the Skip message |

**Who has seen what** (`apps/web/features/trainer/`)

| File | Job |
|---|---|
| `TrainerProvider.client.tsx` | Placed in `app/page.tsx`; reads and saves what the person has seen |
| `trainerProgress.ts`, `.test.ts` | Should this tour open? (pure rules) |
| `tours.test.ts` | Checks every tour: unique ids, real markers, short words, 3 to 7 steps |

**The Feedback tour** (`apps/web/features/homebase-feedback/trainer/`)

| File | Job |
|---|---|
| `feedbackTour.tsx` | The five steps, in order |
| `FeedbackTourPictures.client.tsx` | The drawn pictures |

**Every later screen follows this pattern:** `features/<area>/trainer/<area>Tour.tsx`, plus one line in `app/trainerTours.ts`.

**Existing files that change**

| File | Change |
|---|---|
| `apps/web/app/trainerTours.ts` (new), `app/page.tsx`, `app/globals.css` | The list of tours, the provider, the style import |
| `features/preferences/components/TrainerPreferencesCard.client.tsx` (new), `PreferencesPage.client.tsx` | The Help tours section |
| `HomebaseFeedbackButton`, `HomebaseFeedbackPanel`, `FeedbackRequestForm` | Offer the tour, the ? button, two new markers |
| `components/dev-view/useMarkerPicker.client.ts` | Look through the grey layer |
| `packages/contracts/src/preferences.ts`, `apps/api/src/features/preferences/rules.ts` | The new preference, with tests |
| `openapi.json`, `apps/web/AGENTS.md`, `apps/api/AGENTS.md`, `apps/web/DESIGN.md` | Records |

## 6. A tour, and what is saved

A tour is plain data, so an AI can write one and a test can check it:

```ts
{
  id: 'homebase-feedback',
  version: 1,
  name: 'Sending feedback',
  area: 'Feedback',
  steps: [
    { id: 'kind', target: ['feedback-kind-field'], title: '...', body: '...', summary: { text: '...', place: 'above' } },
    { id: 'markers', audience: 'developer', target: ['feedback-marker-chips'], title: '...', body: '...', summary: { text: '...', place: 'inside-right' } },
    { id: 'details', target: ['feedback-request-text', 'feedback-screenshot-row'], title: '...', pictures: [/* three */] },
  ],
}
```

**Saved per person** in the existing `user_preference` table, under a new key `trainer`:

```json
{ "trainer": { "enabled": null, "skipHintSeen": false, "tours": { "homebase-feedback": { "state": "done", "version": 1 } } } }
```

- `state` is `done`, `skipped` or `off`. A tour not listed has not been seen. `enabled` is `null` until the person chooses; the web app then uses on, or off for a Super Admin (`trainerProgress.ts`). `skipHintSeen` keeps the Skip message to one time.
- The table accepts any key, so **no migration is needed**. Each save writes one audit row, as other preferences do.
- **Deploy the API and the web app together.** An older API refuses a preference it does not know. If a save fails, the tour still closes and opens again next time.
- With two windows open, the last save wins. At worst a tour shows once more.

**Help tours in Preferences** (the ninth section, with the same left bar):

- **Show help tours the first time I open a screen:** on or off for all.
- A **list that folds**, grouped by area. Each tour shows its name and state (Not seen, Seen, Skipped, Off) and its own on/off box.
- **Clicking a tour** opens that screen and starts it. For Feedback, the window opens in that same click, so the browser does not block it.
- **Show all again** sets every tour back to not seen.
- The **Open settings** button on the Skip message opens this section.

## 7. Its own Impeccable design

- **How:** `apps/web/components/trainer/DESIGN.md`. Impeccable does not pick it up by itself in this project (one design file for all of `apps/web`; the first scratch test had no such setup). It does load the trainer's brief by itself for every trainer file, and the brief says to read this file first.
- **To change only the trainer:** run `/impeccable polish apps/web/components/trainer/TrainerOverlay.client.tsx` (name a file, not the folder: a folder does not load the brief).
- **Its own colors:** `--kr-trainer-*` settings in `trainer.css`. They start from the person's theme, so light, dark and personal colors keep working. Nothing outside the trainer reads them.
- **The main `DESIGN.md`** gets one line naming the trainer as a listed exception.
- **Spacing:** the card may be roomier than the Density Contract, because it is read once. The trainer's `DESIGN.md` sets its numbers.
- **The AGENTS files still come first** (root `AGENTS.md`, "Impeccable").

## 8. Stages

| Stage | Work | You check |
|---|---|---|
| 1 | Three pictures of the look (drawn Dec 2, 2026); then the trainer's `DESIGN.md` and brief | Choose one look |
| 2 | The engine, the preference and its tests | Tests only; nothing shows yet |
| 3 | The Feedback tour with its summary, the ? button, Help tours in Preferences, and no Markers row for staff | Try it on a staff account and a developer account |
| 4 | Pick through the grey layer, Pick in the Feedback window, Report this step | Report a trainer step |
| 5 | Fix what the requester finds, then deploy to everyone at once | Approve the next screen |
| 6 | The tour flag; several tours on one screen and Next tour; the Workstream tours (editor, feed, Entry Context, New contact) and the main overview (section 10) | Each tour, its flag and Next tour, on the Workstream and any other screen |
| 7 | Versions with what changed, and the red dot on the flag (built, web patch 707) | The dot on a tour you have seen |
| 8 | Spoken guidance (built for the time and fee entry tour, web patch 721; section 11) | One tour, heard from start to end |

**Versions:** stage 2 moves the API and web tracks; the others move the web track. Each stage ends with `pnpm check`, a look at 390, 640, 768 and 1280 pixels in light and dark, and a task list.

**Risks**

- **Two sessions in one folder:** another session may change the Feedback form. Its work is committed before stage 3 starts.
- **A renamed marker breaks a step:** `tours.test.ts` fails when a tour names a marker that is not in the code.
- **Tours become annoying:** 3 to 7 steps, Skip always shows, and no tour opens over unsaved typing.
- **Pop-out styles:** the window copies the page's styles when it opens, so `trainer.css` is loaded with the page and not later.

## 9. The requester's decisions (Dec 2, 2026)

| # | Question | Decision |
|---|---|---|
| T1 | Who sees it first? | Everyone, after the requester tests it. The deploy waits for that. |
| T2 | What do people without Pick see? | No marker or Pick steps, other words, and no Markers row in the form. Staff use screenshots; an Internal Developer refines the problem. |
| T3 | The promise about details | "Detailed notes help us fix it sooner." |
| T4 | The look | KR Homebase colors, with its own card shape and spacing. **Look B, the folder tab.** |
| T5 | What Skip means | It does not open by itself again. A one-time message says where to turn tours back on. On at first for everyone, Internal Developers included; off at first for Super Admins (changed Dec 2, 2026). |
| T6 | An improved tour | **Changed Dec 13, 2026:** it does not open again. Its flag shows a red dot like the notification bell's, to say the screen changed and invite the person to watch again. (Before: it opened again when its `version` was raised.) |
| T7 | A button in the app that lets AI write tours | Explained again to the requester. Until decided: no such button; an AI writes the file outside the app, and a person reads it before a deploy. |
| T8 | Summary (new) | Every tour ends with one (section 4a). |
| T9 | The tour button (Dec 4, 2026) | The teal tour flag (`tour-flag-teal`), beside the title of the part it teaches, at the top right. |
| T10 | Several tours on one screen (Dec 4, 2026) | Each part gets its own tour and flag. A panel's tour shows how its items work (Entry Context: the client cards and the billing note); a box opened on purpose gets its own (New contact, +++). Finishing one offers the next. |
| T11 | Spoken guidance (Dec 24, 2026: "Yes, build the narration. And implement them.") | Built for the time and fee entry tour, with the starting choices of section 11. |

The three looks' pictures are in `apps/web/.impeccable/mocks/trainer/` (not kept in Git).

## 10. The tours of stage 6 (the requester, Dec 4, 2026; built in this order)

| # | Tour (`id`) | Where the flag is | Teaches |
|---|---|---|---|
| 1 | Writing a Workstream entry (`workstream-editor`) | The composer, top right | Types (Task makes a task); the same buttons above filter the list; Internal, client and matter, and that every client has a matter 0; the note and its tags, +++ pointing to its own tour; When; tasks; Send and drafts |
| 2 | Reading the Workstream (`workstream-feed`) | The list's header | Type filters and More filters; Collapsed view; an entry (select, double-click to edit); comments and tasks; the writer's card; older entries |
| 3 | Entry Context (`workstream-entry-context`) | The panel's header | What it shows; clients and matters with Copy and Insert; people's details; the billing note; +++ and New contact |
| 3a | New contact from a note (`workstream-new-contact`) | The box's title | The type; paste fills the fields; Read with AI; Check marks; Create puts it in the note |
| 4 | Finding your way around (`main-overview`) | Beside "KR Homebase" in the top bar | The menu; open records; search; timers and Create new; Feedback; the sync light and recently opened; your name, Log out and Preferences |
| 5 | Billing Plans (`billing-plans`; web patch 652) | "How a billing plan works" at the top of the tab | The four steps; New plan; the empty list; a plan's next step; its totals; its lines and invoices; Bill from plan, Edit, Remove |
| 5a | Making a billing plan (`billing-plan-form`) | Beside the plan form's title | Matter, title and notes; Add the flat-fee entries; labels and order; Save Changes |
| 5b | Bill from plan (`bill-from-plan`) | Beside the window's title | Percent, Amount or By line; the amount and date; the preview; Create draft invoice, then lock it and post the payment |

## 11. Spoken guidance (asked for Dec 13, 2026; built for the first tour Dec 24, 2026, web patch 721)

Asked for as a future step: "Add to the todo to build in audio guidance to the tour in the future." Then, Dec 24, 2026: "Yes, build the narration. And implement them." The time and fee entry tour is the first. How to give another tour a voice: `Readme-trainer.md`, "A tour that is read aloud".

**What it is built on:** the spoken guides (AI keys, the billing Help tab) have recorded AI voices, a player and one command that records them (`packages/contracts/src/narrations/README.md`, `apps/web/components/narration/`). A tour adds to them; it is not a second system.

**What it does:** the card has **Listen**; each step is read aloud and the tour moves on when the words end, then shows the summary; Back and Next take the reading with them, Skip stops it, and nothing plays until the person asks. A step the tour leaves out is not read.

**The starting choices** (made while building, from the requester's earlier rules; each can be changed):

| Question | Choice |
|---|---|
| Which tours first? | The time and fee entry tour, whose words were already written. Every other tour needs its own words and a recording (a few cents each). |
| Does a tour start speaking by itself? | No. Only when Listen is pressed, as the spoken guides do. |
| Are the spoken words the card's words, or words of their own? | Words of their own, written for the ear. A test keeps the steps and the card words of the two the same. |
| What happens when a tour's version is raised? | Nothing by itself. Changed spoken words need a new recording; until then the browser's own voice reads them, as in the spoken guides. |
