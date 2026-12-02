# Outstanding Task List: Web Patch 621

<small>Version 1.0</small><br>
<small>Updated Dec 2, 2026 1:39pm</small>

**Track:** Web (`apps/web/package.json`)
**Version:** 1.1.5  **Patch:** 621  **Patch date:** 12-02
**Previous list:** `Outstanding Task List_Patch620_12_02.md`
**Same change set:** API patch 79 and repository patch 93. Branch `impeccable-11-09`. No migration.

## Completed by this patch

- **Help tours, stages 1 and 2:** the shared tour tool in look B (`components/trainer/`), its own design, who has seen what (`features/trainer/`), and the new preference. **Nothing shows in the app yet.**
- `apps/web/AGENTS.md` 3.86, `apps/web/DESIGN.md` 1.26.

### Checks

- 24 new tests; `pnpm check`: see the final report.
- The real tool on the real Feedback form in headless Chrome, outside the app: 17 checks as a developer and 17 as staff (steps, keys, clicks, summary, Skip, other dialogs, the cursor, the text), five window sizes, light and dark.
- Not tried in the signed-in app or in the real pop-out window (stage 3).

## Found, not changed

- The Feedback form is 428 pixels wide in a 390-pixel window, with or without a tour.

## Immediate (the requester)

- Say when to start stage 3. Do not deploy before it is tried, as agreed.
- Deploy the API and the web app together when the time comes: an older API refuses the new preference.
- The items in `Outstanding Task List_Patch620_12_02.md` and `Outstanding Task List_Patch613_12_02.md`, "Immediate", not yet done.

## Later

- **Tasks:** open on the tagged user's tasks.
- A Suggest button inside the billing area's time entry dialog.
