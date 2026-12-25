# Help Tours: how to write one

<small>Version 1.8</small><br>
<small>Updated Dec 24, 2026 8:41pm</small>

A help tour greys a window, lights up one part at a time and explains it. The plan is `docs/15_Trainer_Help_Tours_Plan.md`; the design is `DESIGN.md` in this folder.

## The decisions (the requester, Dec 2, 2026)

Every tour follows these. Changing one is the requester's decision.

| Subject | Decision |
|---|---|
| Look | Look B, the folder tab, in the person's theme colors |
| First time | Opens once for each person; on for everyone but Super Admins, who start off |
| What is grey | Only the window being taught. Clicks do nothing; Pick can still see the page |
| End | Always a summary: every part numbered, every note at once |
| Skip | Does not open again by itself. One message, once, says where to turn tours back on |
| Again | The tour flag on the screen, or Preferences, Help tours |
| Several on a screen | Each part its own tour and flag; the summary offers **Next tour** (Dec 4, 2026) |
| Tour button | The teal tour flag, `<KRHomebaseIcon name="tour-flag-teal" className="size-[20px]" />` (Dec 4, 2026); purple and green, outlined or shaded, also exist. `DESIGN.md`, Components |
| Changed tour | Does not open again by itself. Its flag shows a red dot, as the notification bell does, and the tip says what changed; playing or skipping the tour clears the dot (Dec 13, 2026) |
| Markers and Pick | Taught to Internal Developers only. Staff rely on screenshots |
| Read aloud | Only when the person presses **Listen**; the tour then moves on by itself (Dec 24, 2026) |
| Promises | Say only what is true today. ("Detailed notes help us fix it sooner", not "moves you up the list") |
| Pictures | Drawn with the shared pieces and made-up content. Never a screenshot |
| Who writes it | An AI may write the file; a person reads it before a deploy |

## When a screen needs a tour

- **A new screen:** ask the requester. It gets a tour, or the requester says it does not need one; write which in the task list.
- **A changed screen:** read its tour again in the same change. Fix words that are no longer true. When what it teaches changed, raise `version` and add the line to `changes`.
- **A removed part:** take its step out. A renamed marker fails `pnpm check`.

## Add a tour to a screen

1. Give each part you will teach a `data-kr-element` marker, if it has none.
2. Write `apps/web/features/<area>/trainer/<area>Tour.tsx`: one `TrainerTour` (`trainerTypes.ts`).
3. Add it to the list in `apps/web/app/trainerTours.ts`. The Feedback tour (`features/homebase-feedback/trainer/`) is the model.
4. Add each new tour file to `related_targets` in `apps/web/.impeccable/surfaces/components-trainer-traineroverlay-client-tsx.md`, so Impeccable uses this folder's design for it. `pnpm check` fails until you do.
5. A screen with one tour calls `useScreenTour(tourId, host, loaded, ready)`, which gives its flag and its overlay (web patch 724). Otherwise, in the screen, call `useTrainerTour` with the element that holds the screen, and draw its `overlay`. Draw `TrainerHelpButton` (the teal tour flag; give it the hook's `changes` for its dot) at the top right of the part the tour teaches.
6. Run `pnpm check`. Then look at every step and the summary, as staff and as a developer, in light and dark.

## Rules

- **Words:** plain, short, about 35 in a step. `**bold**` is allowed; nothing else.
- **Steps:** 3 to 7, in the order a person works.
- **Audience:** `developer` or `staff` on a step or a picture; left out means everyone. Do not teach a person something they cannot use.
- **Summary note:** one short line and a place: `above`, `below`, or `{ inside: 'step-id' }` for the empty right side of a large part. Plan them together.
- **Pictures:** put together from `TrainerPictureParts.tsx` (150 by 92, made-up content). A tour file draws nothing of its own; add a missing piece there.
- **Version:** starts at 1. Raise it when what the tour teaches changed on the screen, and add one line to `changes` for it: the version, the day, and what changed in one plain sentence of 20 words at most. People who saw an earlier version get the red dot. A correction of words alone raises nothing. `pnpm check` fails when a version has no line.

  ```ts
  version: 2,
  changes: [{ version: 2, date: 'Dec 13, 2026', what: 'Now on each client’s WorkStream tab too.' }],
  ```

- **Loaded and ready:** pass `loaded: false` until the screen's data is read and the right page shows; `ready: false` while it holds unsaved work.
- **Opening from Preferences:** a tour on a menu screen names its `section` (the menu id), and `features/trainer/TrainerSectionOpeners` opens that screen first. A screen that is not in the menu calls `useTrainer().registerOpener`, as `HomebaseFeedbackButton` does.

## Several tours on one screen (web patch 650, the requester, Dec 4, 2026)

- **One part, one tour.** A screen with several parts gives each its own tour and its own flag (the Workstream: the editor, the feed, Entry Context; the New contact box). A tour of a panel shows how the panel's own items work; a box the person opens on purpose gets its own tour.
- **Next tour.** A tour names the one after it (`next`). Its summary then offers **Next tour:** that tour, while it can start. A tour that names none offers a tour showing now that the person has not seen.
- **Who opens first.** Only one tour opens by itself at a time. Of the tours on screen and not yet seen, the one first in `app/trainerTours.ts` goes first; a window or box the person opened (`opensFirst`) goes before them. After one tour, the others on that screen do not open by themselves until the screen is opened again; Next tour leads on instead.
- **One row of a list.** A target written `marker:first` lights up only the first element with that marker (one entry of the feed).

## A tour that is read aloud (stage 8, web patch 721, the requester, Dec 24, 2026)

1. Write the script in `packages/contracts/src/narrations/` (its `README.md` says how). Its steps have the tour's step ids, in the same order; each `title` and `body` are the card's, without `**`. `pnpm check` compares them.
2. Name it in the tour: `narration: BILLING_TIME_ENTRY_NARRATION`. The card then has **Listen**; nothing else is needed.
3. Record it: `pnpm narrations:record`. Until then the browser's own voice reads it.

What it does: Listen reads from the step on screen, and the tour moves on as each step ends, then to the summary. Next and Back take the reading with them; Pause, Skip, the summary and closing stop it. A step whose part is not on the screen is not read. Changing a spoken word needs a new recording; raising the tour's `version` does not. The first is `billing-time-entry`.

## A prompt to give an AI

```text
Read apps/web/components/trainer/Readme-trainer.md, DESIGN.md and trainerTypes.ts. Write a help tour for <screen> in
apps/web/features/<area>/trainer/. Teach, in this order: <list>. Say why each part matters and how to use it.
Follow every decision in the Readme. Draw pictures only with TrainerPictureParts. Say only what is true today.
Use only markers that exist in the code, or add the missing ones and list them. Show me the steps and the
summary notes in a table before you change any file.
```

## Feedback about a tour

Internal Developers see **Report** on the card and the summary: it closes the tour and puts the step's marker (`trainer-step-<tour>-<step>`) into a Feedback request. Give `useTrainerTour` an `onPick` and `hold` only where the screen has a Pick of its own (the Feedback window). On the main window, open Feedback and use Pick from page: it looks through the grey layer.

## The files

| File | Job |
|---|---|
| `useTrainerTour.client.tsx` | A screen's tour: opens it and draws it |
| `TrainerOverlay.client.tsx` | One open tour: measures, places, moves |
| `TrainerCard`, `TrainerCascade`, `TrainerSummary`, `TrainerSkipNotice`, `TrainerBackdrop`, `TrainerParts`, `TrainerHelpButton` | What is drawn |
| `TrainerPictureParts.tsx` | The pieces all pictures are drawn with |
| `trainerSteps.ts`, `trainerPlacement.ts`, `trainerSummaryLayout.ts`, `trainerTargets.ts` | The rules |
| `useTrainerFrame.client.ts`, `useTrainerFocus.client.ts` | Watching the window; the keyboard |
| `trainerContext.ts` | What Preferences and the screens read; filled by `features/trainer/TrainerProvider` |
| `trainer.css` | The `--kr-trainer-*` settings and motion |
