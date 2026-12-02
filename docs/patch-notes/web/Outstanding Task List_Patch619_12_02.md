# Outstanding Task List: Web Patch 619

<small>Version 1.0</small><br>
<small>Updated Dec 2, 2026 12:29pm</small>

**Track:** Web (`apps/web/package.json`)
**Version:** 1.1.5  **Patch:** 619  **Patch date:** 12-02
**Previous list:** `Outstanding Task List_Patch618_12_02.md`
**Same change set:** API patch 78. Branch `impeccable-11-09`. No migration.

## Completed by this patch

- **Workstream and Tasks:** orange icon and text on the blue menu (the orange fill of patch 617 is gone).
- **The open row:** Active Blue, bold white text and a white left bar, for every row. It was never blue before, because a clear background beat the blue one.
- **A parent of an open row** (Settings, Clients & Contacts, Billing) is only bold while that row is listed under it.
- **Theme setting:** "Workstream and Tasks menu text" replaces "Workstream menu row" (live since Dec 2, 2026 12:32pm; a color saved there is dropped). "Selected menu row" now works.
- `apps/web/AGENTS.md` 3.84, `apps/web/DESIGN.md` 1.25.

### Checks

- `ApplicationShell.test.tsx`, `theme.test.tsx`, `themes.test.ts` (contracts). `pnpm check`: see the final report.
- Seen in test pictures (made-up data), not in the signed-in app.

## Immediate (the requester)

- Deploy the API and the web app together: an older API drops the new color when a theme is saved.
- Look at the menu and Preferences on screen, light and dark, and try another color in My colors.
- Print a real time card, then close FB-0029.
- Open a client, WorkStream tab, open an entry, press **Billing note**, then Suggest. Try it while adding and while editing too.
- Create Billing Entry saves to live billing; press Cancel unless the entry is real.
- The items in `Outstanding Task List_Patch613_12_02.md`, "Immediate", not yet done.

## Later

- **Tasks:** open on the tagged user's tasks.
- A Suggest button inside the billing area's time entry dialog.
