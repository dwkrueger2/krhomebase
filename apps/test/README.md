# apps/test: screens being designed (development only)

<small>Version 1.4</small><br>
<small>Updated Dec 6, 2026 1:51pm</small>

The requester's rule (Dec 5, 2026, web patch 659): a screen that still needs many changes is built here, beside the working screen it will replace. The person working on it switches between the two under `pnpm dev`. Nothing here is ever built or deployed.

## How it works

1. **One folder per screen being designed**, such as `client-editor-dialog/`. It holds the new screen, its pure rules and their tests.
2. **The door is in `apps/web`, development only.** The working screen draws a switch (for example **Test design** beside Close in the contact editor) and imports the new screen with `lazy(() => import('@test/...'))` behind `process.env.NODE_ENV === 'development'`. A production build (`pnpm build:web`, every `pnpm deploy:*`) reads `false` there and leaves out the import and this folder.
3. **It uses `apps/web`'s parts.** Files here import from `apps/web` with `@/...`, as `apps/web` does, and reach this folder with `@test/...`. The working screen passes its own state (the draft, the save, the office), so the new screen saves exactly as the old one does. No API changes.
4. **Checked with `apps/web`.** `apps/web`'s `tsconfig.json` includes this folder, and its tests run in `apps/web`'s `pnpm test` (`vitest.config.ts`), so `pnpm check` covers it. `apps/web/app/globals.css` names this folder for Tailwind (`@source`), so its classes exist under `pnpm dev`. Production CSS then also carries those class names, but none of the code here.
5. **The package file** (`package.json`, private, never published) gives this folder the same `react`, `react-dom`, `vitest` and `@krhomebase/contracts` that `apps/web` uses, so imports here resolve to the same copies. `apps/web`'s `vite.config.ts` and `vitest.config.ts` also name `react` and `react-dom` (and `vitest` for tests) in `resolve.dedupe`, so there is never a second copy. `tsconfig.json` here only tells Vite and editors where `@/` and `@test/` point.
6. **Moving a screen into `apps/web`.** When the requester approves it, its files move to their feature folder (`apps/web/features/<area>/...`), the door and switch are removed, the working screen is replaced or kept as the requester says, the help tour is listed again, and the folder here is deleted. When the last folder goes, `apps/test` and its lines in `apps/web` (`tsconfig.json`, `vite.config.ts`, `vitest.config.ts`, `globals.css`) go too.

## The `/test` page (web patch 660)

Under `pnpm dev`, `http://localhost:3011/test` draws `route/TestIndex.client.tsx`. It shows what this folder holds and links to the pages drawn on their own. The route in `apps/web` (`app/test/page.tsx`) is the same kind of door as step 2: a lazy import behind `process.env.NODE_ENV === 'development'`. A production build answers `/test` with the 404 page.

- **Sub-pages (web patch 661, the requester, Dec 6, 2026).** A part tested on its own gets an address under `/test` that follows its folder here: `apps/web/app/test/components/date-time-pickers/page.tsx` draws `components/date-time-pickers/DateTimePickersPage.client.tsx` at `/test/components/date-time-pickers`. Each such `page.tsx` is a door like `app/test/page.tsx` (lazy import in development, `notFound()` otherwise).
- **The orange T in the tab (web patch 661).** Every `/test` page calls `route/useTestFavicon.client.ts`, which shows the orange diamond with a white T (the tool sandbox's tab icon) while the page is drawn, so the tab says it is a test.
- **Folders.** A screen being designed has its own folder at the top (`client-editor-dialog/`); a shared part being designed goes in `components/<part>/`, as it will in `apps/web/components/`.

## Tools here

- **Width check** (`checks/fieldWidthCheck.client.ts`, web patch 660). `useFieldWidthCheck` measures the boxes a screen names. It flags a box that is more than twice as wide as the text it is expected to hold and also more than 100px over. A flagged box gets a dashed red outline, a line the screen may show, and a `[FIELD_WIDTH_CHECK:n]` log line. The contact editor's test design uses it. It stays here as a tool when a screen moves into `apps/web`.

## Rules

- The guides of `apps/web` apply here: styling preflight, `STYLES` and `LAYOUT_STYLES`, the Density Contract, `data-kr-*` markers, no native `alert`, `confirm` or `prompt`.
- Nothing here may be imported by `apps/web` except through a development-only door as in step 2.
- `pnpm dev` works on live data. A save from a test screen writes the live `krhomebase` database, exactly as the working screen does.
- Changes here advance the web version track (`apps/web/package.json`), because they change what `pnpm dev` of the web app shows.

## Screens here now

| Folder | Replaces | Door | Status |
|---|---|---|---|
| `client-editor-dialog/` | The contact editor (`ContactEditCard`, the Legacy design) | **Test design** beside Close in `ContactEditDialog` (kept per browser, `kr.contactEditor.preview`) | Paste & fill design. Step 1 of the critique plan (the height, Dec 5, 2026) done. Web patch 660: boxes sized to what they hold (with the width check), the client account first, Save Changes in Active Blue, darker text, Re-apply after Revert all, the address folded behind one line. Next: the people in the text in a side column, the paste box as one row, named changes, polish. Its help tour (`contactEditorTour.tsx`, web patch 663) runs in the design: added with the trainer's `registerTour` while the design shows, never listed in `app/trainerTours.ts`. Web patch 663 also reads phone labels ("c", "ofc", "fx") into phone rows and the fax. Pasted text alone does not yet count as unsaved work. |
| `components/date-time-pickers/` (was `date-time-pickers/` until web patch 661) | Every date and time entry (plan: `docs/16_Date_Time_Picker_Plan.md`) | `/test/components/date-time-pickers` | Web patch 661 built the family here. Since plan stages D4 to D6 (Dec 6, 2026) it lives in `apps/web/components/ui/date-time` (`KRDatePicker`, `KRDateTimePicker`, `KRTaskDuePicker`, with `dateTimeRules.ts`, `KRMonthGrid`, `KRTimeBox`, `KRDateTimePopup`, `KRPickerKeys`, `KRPickerLayer` and `pickerTones.ts`) and is used by the working screens; this folder keeps only the test page (`DateTimePickersPage`, `DateTimePickerGallery`), which imports the family from there and draws its key table (`KRPickerKeyTable`). The old pickers drawn beside it for comparison are gone. Central Time. The Attendance time card's picker is left alone. |
