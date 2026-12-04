# Outstanding Task List: Web Patch 648

<small>Version 1.0</small><br>
<small>Updated Dec 4, 2026 10:02am</small>

**Track:** Web  **Version:** 1.1.5  **Patch:** 648  **Patch date:** 12-04
**Previous list:** `Outstanding Task List_Patch647_12_04.md`
**Same change set:** web only. Repository and API unchanged.

## Completed by this patch

- The help tour flag (the requester, Dec 4, 2026): seven new icons in `components/ui/KRHomebaseIcon.client.tsx`, a pennant on a pole drawn once by `tourFlagBody`. `tour-flag` (the caller's color), `tour-flag-teal` (the usual tour button), `tour-flag-purple` and `tour-flag-green`, and each color `-shaded` (pennant filled at one third strength). Colors in `TOUR_FLAG_COLORS`: teal `#23949e`, purple `#9b5de5`, green `#3f9a5c`.
- Test: `KRHomebaseIcon.test.tsx` checks the colors and the shading.
- Recorded as the trainer's tour button: `components/trainer/DESIGN.md` (Components, "Tour button"), `components/trainer/Readme-trainer.md` (decisions table and step 5) and the Impeccable brief `.impeccable/surfaces/components-trainer-traineroverlay-client-tsx.md` ("The tour button").

## Open

- `TrainerHelpButton` still draws the older **?** circle. Move it to `tour-flag-teal` (and drop the "still draws the ?" notes in `DESIGN.md` and `Readme-trainer.md`) when the requester says so.
- Not looked at in a browser: the icons were drawn and approved as pictures in chat, and checked by test only.
- Carried from patch 647: the Plugins screen's "Plugin calls" switch and the stopped or paused notices were not looked at in a browser (they need a super admin's sign-in and a stopped plugin on the deployed app).
