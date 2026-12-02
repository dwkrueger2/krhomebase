# Help Tours: how to write one

<small>Version 1.1</small><br>
<small>Updated Dec 2, 2026 1:51pm</small>

A help tour greys a window, lights up one part at a time and explains it. The plan is `docs/15_Trainer_Help_Tours_Plan.md`; the design is `DESIGN.md` in this folder.

## Add a tour to a screen

1. Give each part you will teach a `data-kr-element` marker, if it has none.
2. Write `apps/web/features/<area>/trainer/<area>Tour.tsx`: one `TrainerTour` (`trainerTypes.ts`).
3. Add it to the list in `apps/web/app/trainerTours.ts`. The Feedback tour (`features/homebase-feedback/trainer/`) is the model.
4. In the screen, call `useTrainerTour` with the element that holds the screen, and draw its `overlay`. Draw `TrainerHelpButton` for the **?**.
5. Run `pnpm check`.

## Rules

- **Words:** plain, short, about 35 in a step. `**bold**` is allowed; nothing else.
- **Steps:** 3 to 7, in the order a person works.
- **Audience:** `developer` or `staff` on a step or a picture; left out means everyone. Do not teach a person something they cannot use.
- **Summary note:** one short line and a place: `above`, `below`, or `{ inside: 'step-id' }` for the empty right side of a large part. Plan them together.
- **Pictures:** drawn, 150 by 92, with made-up content. Never a screenshot.
- **Version:** raise it only when people who have seen the tour should see it again.
- **Loaded and ready:** pass `loaded: false` until the screen's data is read and the right page shows; `ready: false` while it holds unsaved work.
- **Opening from Preferences:** a screen that is not in the menu calls `useTrainer().registerOpener`, as `HomebaseFeedbackButton` does.

## A prompt to give an AI

```text
Read apps/web/components/trainer/Readme-trainer.md and trainerTypes.ts. Write a help tour for <screen> in
apps/web/features/<area>/trainer/. Teach, in this order: <list>. Say why each part matters and how to use it.
Use only markers that exist in the code, or add the missing ones and list them. Show me the steps and the
summary notes in a table before you change any file.
```

## The files

| File | Job |
|---|---|
| `useTrainerTour.client.tsx` | A screen's tour: opens it and draws it |
| `TrainerOverlay.client.tsx` | One open tour: measures, places, moves |
| `TrainerCard`, `TrainerCascade`, `TrainerSummary`, `TrainerSkipNotice`, `TrainerBackdrop`, `TrainerParts`, `TrainerHelpButton` | What is drawn |
| `trainerSteps.ts`, `trainerPlacement.ts`, `trainerSummaryLayout.ts`, `trainerTargets.ts` | The rules |
| `useTrainerFrame.client.ts`, `useTrainerFocus.client.ts` | Watching the window; the keyboard |
| `trainerContext.ts` | What Preferences and the screens read; filled by `features/trainer/TrainerProvider` |
| `trainer.css` | The `--kr-trainer-*` settings and motion |
