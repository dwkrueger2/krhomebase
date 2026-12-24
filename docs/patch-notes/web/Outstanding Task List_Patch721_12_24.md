# Outstanding Task List: Web Patch 721

<small>Version 1.0</small><br>
<small>Updated Dec 24, 2026 12:24am</small>

**Track:** Web  **Version:** 1.1.5  **Patch:** 721  **Patch date:** 12-24
**Previous list:** `Outstanding Task List_Patch720_12_23.md`
**Same change set:** repository patch 181 and API patch 153 (needs API 153). No migration.
**Asked for:** the requester, Dec 24, 2026: "Yes, build the narration. And implement them. Make a third section on the billing help to describe the billing categories. Users need that explained."

## Completed by this patch

- The help tour "Entering time and fees" is read aloud: **Listen** on its card, which reads from the step on screen and moves the tour on. Nothing plays until it is pressed.
- Billing Help: **Billing Entry Types and Categories** is a spoken section with its own player, and a Categories card explains the seven activity categories and the four expense categories.
- Recorded and uploaded: `billing-entry-types` (6cb49945, 2:27) and `billing-time-entry` (fdcef3eb, 2:30).
- `useNarration` can leave steps out; the tour uses it for steps not on screen.
- Tests: `tours.test.ts`, `trainer.test.tsx`, `billingPlans.test.tsx`. Web AGENTS 4.80, `Readme-trainer.md` 1.7, trainer `DESIGN.md` 1.8.

## Still open

- Checked in a browser on a temporary page with made-up entries and the real recordings, light and dark; not deployed, and not checked signed in to KR Homebase.
- The requester to decide: which help tour gets a voice next, and a help tour for Time & Fees and Reclassify Selected (carried from web patch 714).
- Carried from patch 720: in dark mode the Time & Fees rows (and the Help tab's step headers) keep their pale light-theme color; the rows read `--kr-theme-table-row-background`, which the theme does not define.
- Carried: the Details dialog of a tool on kit 1.5.0 (web patch 718).
