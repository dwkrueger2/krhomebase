# Outstanding Task List: Web Patch 624

<small>Version 1.0</small><br>
<small>Updated Dec 2, 2026 2:19pm</small>

**Track:** Web (`apps/web/package.json`)
**Version:** 1.1.5  **Patch:** 624  **Patch date:** 12-02
**Previous list:** `Outstanding Task List_Patch623_12_02.md`
**Same change set:** API patch 80 and repository patch 95. Branch `impeccable-11-09`. No migration.

## Completed by this patch

- **Help tours, stage 4 (Internal Developers):**
  - Pick sees through a tour's grey layer.
  - **Report** on the card and the summary: closes the tour and puts its marker into a Feedback request, under Problem Statement. Ctrl+Z takes it back. A reported tour is not counted as seen.
  - **Pick** on the card in the Feedback window: the tour stays open.
  - **Pick here** on the form: names a part of the Feedback window itself.
  - Markers of the Feedback window have live chips and outlines there, and are recorded as found.
- **Pick from page and Pick here** keep their full width; the words beside them wrap (the requester, corrected before the commit). Measured with the real Raleway font at 640, 560, 480 and 390 pixels.
- An Escape used by Pick or a tour no longer closes an in-page pop-out.
- `apps/web/AGENTS.md`, `components/trainer/Readme-trainer.md`, `components/trainer/DESIGN.md`.
- The Feedback tour was read again (the rule): its words are still true.

### Checks

- Two new tests; `pnpm check` and `pnpm build:web`: see the final report.
- The real Feedback window in headless Chrome, outside the app, with made-up replies: 36 stage 4 checks, 11 more on Report in a fresh window, and the 90 stage 3 checks again. (The stage 3 list first said 94; it was 90.)
- Not tried in the signed-in app. Pick through a tour on the main window is not tried: no main-window tour exists yet.

## Found, not changed

- The Feedback form is 428 pixels wide in a 390-pixel window, with or without a tour.

## Immediate (the requester)

- Restart `pnpm dev`. As an Internal Developer: open Feedback, try Report, Pick and Pick here. Press Clear after; Send saves a real request.
- The items in `Outstanding Task List_Patch622_12_02.md`, "Immediate", not yet done.

## Later

- Trainer stage 5: fix what the requester finds, then deploy.
- **Tasks:** open on the tagged user's tasks.
- A Suggest button inside the billing area's time entry dialog.
