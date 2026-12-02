# Trainer (Help Tours) Plan

<small>Version 1.0</small><br>
<small>Updated Dec 2, 2026 1:00pm</small>

**Status:** waiting for the requester's approval and the answers in section 9. Nothing is built.

**Headline:** a reusable help tour. It greys a window, lights up one part at a time, and explains it on a small card. The Feedback window is the test. Later screens add only a tour file. **No database change is needed.**

## 1. What a person sees

1. They open a screen for the first time. The window turns grey and one part stays bright.
2. A card points at the bright part. It has **Back**, **Next**, a step count ("2 of 5") and **Skip**.
3. After the last step, or Skip, the tour does not open by itself again.
4. A **?** button on the screen starts the tour again at any time.
5. User Settings → Preferences has a **Help tours** section to turn tours off and on.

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
5. **Limit found:** Pick works only on the main window today, so it cannot pick parts of the Feedback window. Stage 4 lets Pick work there too. Until then, Report this step covers the trainer itself.

## 4. The Feedback tour

Five steps. "Part" is the marker it lights up.

| # | Part | Title | Words |
|---|---|---|---|
| 1 | Kind (new marker `feedback-kind-field`) | What kind of request is it? | **Bug:** something is broken or gives a wrong result. **Usability:** it works, but it is hard to find or confusing. **Feature request:** something new. **Question:** you need an answer. |
| 2 | Title (new marker `feedback-title-field`) | Give it a title | A title is required. It tells us what we are looking at. We fill in the area you are in, such as "Clients-Contacts>WorkStream:". You can send that as it is, or add a few words. |
| 3 | `feedback-marker-chips` | Point to the exact spot | Each part of a screen has a name, called a marker. Markers in your text show up here. They tell the AI exactly where the problem or idea is. |
| 4 | `feedback-pick-row` (Internal Developers) | Let us find the marker for you | Press Pick from page, then click a part of the main window. Its marker is added to your text at the cursor. *Picture: a click on the title bar adds* `data-kr-id="TopTitleBar"`. |
| 5 | `feedback-request-text` and `feedback-screenshot-row` together | Tell us, and show us | Three overlapping pictures that fan out, one in front at a time (below). |

**The three pictures in step 5:**

1. **Write the details.** Say what happened and what you expected. Detailed notes help us fix it sooner.
2. **Add markers here.** They can sit anywhere in your text.
3. **Mark up a screenshot.** Draw a rectangle around the problem. Cover client details with Redact. *The picture shows a rectangle around a button.*

The pictures are drawn in code with made-up content. They are never real screenshots, so no client data can appear.

**Two facts to settle (section 9):** people who are not Internal Developers have no Pick button, so step 4 is left out for them and step 3 needs other words. And details do not move a request up the list today.

## 5. Files and folders

**The engine: shared, knows nothing about any one screen** (`apps/web/components/trainer/`)

| File | Job |
|---|---|
| `DESIGN.md` | The trainer's own Impeccable design (section 7) |
| `Readme-trainer.md` | How to write a tour, with a prompt to give an AI |
| `trainer.css` | The trainer's own colors, sizes and motion; imported once by `app/globals.css` |
| `trainerTypes.ts` | The shape of a tour and a step |
| `trainerContext.ts` | How a screen offers its tour, and how Settings reads the list |
| `trainerSteps.ts`, `.test.ts` | Next, Back, Skip, missing steps (pure rules) |
| `trainerPlacement.ts`, `.test.ts` | Where the card and its pointer go (pure arithmetic) |
| `trainerTargets.ts`, `.test.ts` | Finds and measures the bright part; joins two parts into one |
| `TrainerOverlay.client.tsx` | Draws one open tour into the right window |
| `TrainerBackdrop.client.tsx` | The grey layer and the bright opening |
| `TrainerCard.client.tsx` | The card, pointer, buttons and step count |
| `TrainerCascade.client.tsx` | The overlapping pictures |
| `TrainerHelpButton.client.tsx` | The **?** button |
| `useTrainerTarget.client.ts` | Follows the part while the window scrolls or resizes |
| `useTrainerFocus.client.ts` | Keeps the keyboard in the card and gives the cursor back |
| `trainer.test.tsx` | Draws each kind of step |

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
    { id: 'kind', target: ['feedback-kind-field'], title: '...', body: '...' },
    { id: 'title', target: ['feedback-title-field'], title: '...', body: '...' },
    { id: 'details', target: ['feedback-request-text', 'feedback-screenshot-row'], title: '...', pictures: [/* three */] },
  ],
}
```

**Saved per person** in the existing `user_preference` table, under a new key `trainer`:

```json
{ "trainer": { "enabled": true, "tours": { "homebase-feedback": { "state": "done", "version": 1 } } } }
```

- `state` is `done`, `skipped` or `off`. A tour not listed has not been seen. Everyone starts with tours on and none seen.
- The table accepts any key, so **no migration is needed**. Each save writes one audit row, as other preferences do.
- **Deploy the API and the web app together.** An older API refuses a preference it does not know. If a save fails, the tour still closes and opens again next time.
- With two windows open, the last save wins. At worst a tour shows once more.

**Help tours in Preferences** (the ninth section, with the same left bar):

- **Show help tours the first time I open a screen:** on or off for all.
- A **list that folds**, grouped by area. Each tour shows its name and state (Not seen, Seen, Skipped, Off) and its own on/off box.
- **Clicking a tour** opens that screen and starts it. For Feedback, the window opens in that same click, so the browser does not block it.
- **Show all again** sets every tour back to not seen.

## 7. Its own Impeccable design

- **How:** `apps/web/components/trainer/DESIGN.md`. I tested this in a scratch folder: with a target inside that folder, Impeccable reads that file in place of the main `DESIGN.md`, and still reads `PRODUCT.md`.
- **To change only the trainer:** run `/impeccable polish apps/web/components/trainer` (or another command with that target).
- **Its own colors:** `--kr-trainer-*` settings in `trainer.css`. They start from the person's theme, so light, dark and personal colors keep working. Nothing outside the trainer reads them.
- **The main `DESIGN.md`** gets one line naming the trainer as a listed exception.
- **Spacing:** the card may be roomier than the Density Contract, because it is read once. The trainer's `DESIGN.md` sets its numbers.
- **The AGENTS files still come first** (root `AGENTS.md`, "Impeccable").

## 8. Stages

| Stage | Work | You check |
|---|---|---|
| 1 | Three pictures of the look; then the trainer's `DESIGN.md` and brief | Choose one look |
| 2 | The engine, the preference and its tests | Tests only; nothing shows yet |
| 3 | The Feedback tour, the ? button and Help tours in Preferences | Try it in the app |
| 4 | Pick through the grey layer, Pick in the Feedback window, Report this step | Report a trainer step |
| 5 | Deploy to the first group, fix what they report, then everyone | Approve the next screen |

**Versions:** stage 2 moves the API and web tracks; the others move the web track. Each stage ends with `pnpm check`, a look at 390, 640, 768 and 1280 pixels in light and dark, and a task list.

**Risks**

- **Two sessions in one folder:** another session is changing the Feedback form now (web patch 620). Its work is committed before stage 3 starts.
- **A renamed marker breaks a step:** `tours.test.ts` fails when a tour names a marker that is not in the code.
- **Tours become annoying:** 3 to 7 steps, Skip always shows, and no tour opens over unsaved typing.
- **Pop-out styles:** the window copies the page's styles when it opens, so `trainer.css` is loaded with the page and not later.

## 9. Decisions for the requester

| # | Question | My suggestion |
|---|---|---|
| T1 | Who sees the test first? | Internal Developers, then everyone |
| T2 | People who are not developers have no Pick button. What do they see? | Leave out step 4. Step 3 says: "You do not need to know these. Say where you were, and add a screenshot." |
| T3 | Your words say details move a request up the list. Today the list puts developers first, then the most urgent. | "Detailed notes help us fix it sooner." Or change how the list is ordered, as separate work |
| T4 | How different should it look? | KR Homebase colors, with its own card shape and spacing |
| T5 | What does Skip mean? | Do not open it again by itself; the ? button still works |
| T6 | When you improve a tour, does it open again? | Only when its `version` is raised on purpose |
| T7 | May the AI inside KR Homebase write tours on its own? | Not now. An AI writes the file, you read it, and it ships with a deploy |
