# Outstanding Task List: Web Patch 617

<small>Version 1.0</small><br>
<small>Updated Dec 2, 2026 12:14pm</small>

**Track:** Web (`apps/web/package.json`)
**Version:** 1.1.5  **Patch:** 617  **Patch date:** 12-02
**Previous list:** `Outstanding Task List_Patch616_12_02.md`
**Same change set:** API patch 77. Branch `impeccable-11-09`. No migration.

## Completed by this patch

- **Workstream menu row:** filled with Signal Orange. While it is open it stays orange, with bolder text and a pale left bar.
- **Its color is a theme setting:** "Workstream menu row" under Core Colors, in My colors (User Settings → Preferences) and in the firm themes. Theme in action shows a sample.
- **Preferences:** a 3px left bar on each of the eight sections.
- `apps/web/AGENTS.md` 3.82, `apps/web/DESIGN.md` 1.24.

### Checks

- New tests: `ApplicationShell.test.tsx`, `theme.test.tsx`, `themes.test.ts` (contracts). `pnpm check`: see the final report.

## Immediate (the requester)

- Deploy the API and the web app together: an older API drops the new color when a theme is saved.
- Look at both on screen, light and dark, and try another color in My colors.
- Open a client, WorkStream tab, open an entry, press **Billing note**, then Suggest. Try it while adding and while editing too.
- Create Billing Entry saves to live billing; press Cancel unless the entry is real.
- The items in `Outstanding Task List_Patch613_12_02.md`, "Immediate", not yet done.

## Found, not changed

- **The open menu row has no blue fill,** here and on the live site: `bg-transparent` comes after the Active Blue class in the built styles, so it wins. The "Selected menu row" theme setting has no effect there. `DESIGN.md` says the row is Active Blue. The requester decides.

## Later

- **Tasks:** open on the tagged user's tasks.
- A Suggest button inside the billing area's time entry dialog.
