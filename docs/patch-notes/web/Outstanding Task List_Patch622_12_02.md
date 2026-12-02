# Outstanding Task List: Web Patch 622

<small>Version 1.0</small><br>
<small>Updated Dec 2, 2026 1:51pm</small>

**Track:** Web (`apps/web/package.json`)
**Version:** 1.1.5  **Patch:** 622  **Patch date:** 12-02
**Previous list:** `Outstanding Task List_Patch621_12_02.md`
**Same change set:** repository patch 94. Branch `impeccable-11-09`. No API change, no migration.

## Completed by this patch

- **The Feedback help tour** (stage 3): opens the first time, three steps for staff and five for Internal Developers, then the summary. Drawn pictures with made-up content.
- **? button** in the Feedback window's header.
- **Help tours** in User Settings, Preferences: all on or off, a list that folds, each tour on or off, click to play, Show all again.
- **Staff see no markers:** the Markers row, the marker hint and a request's marker chips show only to Internal Developers.
- `apps/web/AGENTS.md` 3.87.

### Checks

- 8 new tests; `pnpm check` and `pnpm build:web`: see the final report.
- The real Feedback button, pop-out window and Preferences section in headless Chrome, outside the app, with made-up replies: 94 checks (staff, developer, Super Admin, pop-ups blocked, a failed save). Seen at 640 by 900, light and dark.
- Not tried in the signed-in app.

## Found, not changed

- The Feedback form is 428 pixels wide in a 390-pixel window, with or without a tour.
- Pick from page cannot see the Feedback window itself (stage 4).

## Immediate (the requester)

- Restart `pnpm dev`. Sign in as staff: press Feedback. Then as an Internal Developer, then as a Super Admin (no tour; press ?).
- Try User Settings, Preferences, Help tours. These save your own settings on the live database.
- Do not deploy before that, as agreed. Then deploy the API and the web app together.
- The items in `Outstanding Task List_Patch620_12_02.md` and `Outstanding Task List_Patch613_12_02.md`, "Immediate", not yet done.

## Later

- Trainer stages 4 and 5.
- **Tasks:** open on the tagged user's tasks.
- A Suggest button inside the billing area's time entry dialog.
