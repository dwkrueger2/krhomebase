---
version: 1
slug: "components-trainer-traineroverlay-client-tsx"
primary_target: "components/trainer/TrainerOverlay.client.tsx"
related_targets: ["features/homebase-feedback/trainer/FeedbackTourPictures.tsx","features/homebase-feedback/trainer/feedbackTour.tsx","components/trainer/TrainerPictureParts.tsx","components/trainer/TrainerBackdrop.client.tsx","components/trainer/TrainerCard.client.tsx","components/trainer/TrainerCascade.client.tsx","components/trainer/TrainerHelpButton.client.tsx","components/trainer/TrainerParts.client.tsx","components/trainer/TrainerSkipNotice.client.tsx","components/trainer/TrainerSummary.client.tsx","components/trainer/trainer.css","components/trainer/trainerContext.ts","components/trainer/trainerPlacement.ts","components/trainer/trainerSteps.ts","components/trainer/trainerSummaryLayout.ts","components/trainer/trainerTargets.ts","components/trainer/trainerTypes.ts","components/trainer/useTrainerFocus.client.ts","components/trainer/useTrainerFrame.client.ts","components/trainer/useTrainerTour.client.tsx"]
---

# Help tour overlay surface brief

Version 1.0, Dec 2, 2026. Plan: `docs/15_Trainer_Help_Tours_Plan.md`. Design: `components/trainer/DESIGN.md`.

## Read this first

**Before any design work on these files, read `apps/web/components/trainer/DESIGN.md` in full.** It is the design for this folder, and here it comes before `apps/web/DESIGN.md`. Change it, not the main file, when the trainer's look changes. The AGENTS files still come first.

## Scope and mode

- Mode: **Read**, over an Operate screen. A person sees it once for each screen, and again only when they ask.
- The overlay, card, pictures, summary, message after Skip and ? button, and every tour's own words and pictures (`features/<area>/trainer/`). The screen under it is out of scope.

## Direction contract

- THESIS: a note clipped to one part of a greyed screen; not a product tour carousel.
- OWN-WORLD: folder tab, cream sheet, camel line with a dot, dark grey screen. Colors from the person's theme.
- STORY: see one part, read one note, go on; at the end see everything at once.
- FIRST VIEWPORT: the bright part, the line, the card under it, Next at the card's lower right.
- FORM: look B, chosen by the requester from three drawn looks. Seed: none (pinned).
- CONSTRAINTS: never changes the screen; never hides a warning; Pick can look through the grey.

## States

Step, step with pictures, summary as notes, summary as a list, message after Skip, light, dark, reduced motion.
