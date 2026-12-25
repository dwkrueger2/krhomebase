---
version: 1
slug: "components-trainer-traineroverlay-client-tsx"
primary_target: "components/trainer/TrainerOverlay.client.tsx"
related_targets: ["features/homebase-feedback/trainer/FeedbackTourPictures.tsx","features/homebase-feedback/trainer/feedbackTour.tsx","features/communications/trainer/WorkstreamTourPictures.tsx","features/communications/trainer/workstreamEditorTour.tsx","features/communications/trainer/workstreamFeedTour.tsx","features/communications/trainer/workstreamEntryContextTour.tsx","features/communications/trainer/workstreamNewContactTour.tsx","features/overview/trainer/overviewTour.tsx","features/billing/trainer/billingPlansTour.tsx","features/billing/trainer/billingPlanFormTour.tsx","features/billing/trainer/billFromPlanTour.tsx","features/billing/trainer/timeEntryTour.tsx","features/billing/trainer/timeFeesTour.tsx","features/billing/trainer/reclassifyTour.tsx","features/contacts/trainer/contactEditorTour.tsx","features/contacts/trainer/contactsRecentTour.tsx","features/leads/trainer/leadStreamTour.tsx","components/trainer/TrainerPictureParts.tsx","components/trainer/TrainerBackdrop.client.tsx","components/trainer/TrainerCard.client.tsx","components/trainer/TrainerCascade.client.tsx","components/trainer/TrainerHelpButton.client.tsx","components/trainer/TrainerParts.client.tsx","components/trainer/TrainerSkipNotice.client.tsx","components/trainer/TrainerSummary.client.tsx","components/trainer/trainer.css","components/trainer/trainerContext.ts","components/trainer/trainerPlacement.ts","components/trainer/trainerSteps.ts","components/trainer/trainerSummaryLayout.ts","components/trainer/trainerTargets.ts","components/trainer/trainerTypes.ts","components/trainer/useTrainerFocus.client.ts","components/trainer/useTrainerFrame.client.ts","components/trainer/useTrainerTour.client.tsx","components/trainer/useScreenTour.client.tsx"]
---

# Help tour overlay surface brief

Version 1.7, Dec 24, 2026 (1.7: the LeadStream and Clients & Contacts tours, web patch 724; 1.6: the Time & Fees and Reclassify Selected tours, web patch 722; 1.5: Listen, web patch 721; the tour flag added; 1.2: the Workstream and main overview tours, and Next tour; 1.3: the three Billing Plans tours; 1.4: the contact editor tour, web patch 665). Plan: `docs/15_Trainer_Help_Tours_Plan.md`. Design: `components/trainer/DESIGN.md`.

## Read this first

**Before any design work on these files, read `apps/web/components/trainer/DESIGN.md` in full.** It is the design for this folder, and here it comes before `apps/web/DESIGN.md`. Change it, not the main file, when the trainer's look changes. The AGENTS files still come first.

## Scope and mode

- Mode: **Read**, over an Operate screen. A person sees it once for each screen, and again only when they ask.
- The overlay, card, pictures, summary (with **Next tour**), message after Skip and the tour flag button, and every tour's own words and pictures (`features/<area>/trainer/`). The screen under it is out of scope.

## Direction contract

- THESIS: a note clipped to one part of a greyed screen; not a product tour carousel.
- OWN-WORLD: folder tab, cream sheet, camel line with a dot, dark grey screen. Colors from the person's theme.
- STORY: see one part, read one note, go on; at the end see everything at once.
- FIRST VIEWPORT: the bright part, the line, the card under it, Next at the card's lower right.
- FORM: look B, chosen by the requester from three drawn looks. Seed: none (pinned).
- CONSTRAINTS: never changes the screen; never hides a warning; Pick can look through the grey.

## The tour button (the requester, Dec 4, 2026)

- The sign that a card or window has a tour is the **tour flag**, a pennant on a pole: `<KRHomebaseIcon name="tour-flag-teal" className="size-[20px]" />`, teal outline, beside the title.
- Other names: `tour-flag-purple`, `tour-flag-green`, `tour-flag-<color>-shaded`, and `tour-flag` in the words' color. Colors: `TOUR_FLAG_COLORS` in `components/ui/KRHomebaseIcon.client.tsx`.
- `TrainerHelpButton` draws the teal flag (web patch 650); a screen places it beside the title of the part its tour teaches, at the top right.
- Never draw a flag, a **?** or another sign of a tour in a screen or a tour file; use these names. The full rule is `components/trainer/DESIGN.md`, Components, "Tour button".
- `components/ui/KRHomebaseIcon.client.tsx` is shared by every screen, so it is a reference here, not a target: change the flag's entry only for the tour flag.

## States

Step, step with **Listen** (stopped, loading, playing, paused), step with pictures, summary as notes, summary as a list, message after Skip, light, dark, reduced motion.
