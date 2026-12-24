# apps/test: screens being designed (development only)

<small>Version 2.2</small><br>
<small>Updated Dec 24, 2026 2:29pm</small>

The requester's rule (Dec 5, 2026, web patch 659): a screen that still needs many changes is built here, beside the working screen it will replace. The person working on it switches between the two under `pnpm dev`. Nothing here is ever built or deployed.

## How it works

1. **One folder per screen being designed**, such as `client-editor-dialog/` was (moved into `apps/web` in web patch 665). It holds the new screen, its pure rules and their tests.
2. **The door is in `apps/web`, development only.** The working screen draws a switch (for example **Test design** beside Close in the contact editor) and imports the new screen with `lazy(() => import('@test/...'))` behind `process.env.NODE_ENV === 'development'`. A production build (`pnpm build:web`, every `pnpm deploy:*`) reads `false` there and leaves out the import and this folder.
3. **It uses `apps/web`'s parts.** Files here import from `apps/web` with `@/...`, as `apps/web` does, and reach this folder with `@test/...`. The working screen passes its own state (the draft, the save, the office), so the new screen saves exactly as the old one does. No API changes.
4. **Checked with `apps/web`.** `apps/web`'s `tsconfig.json` includes this folder, and its tests run in `apps/web`'s `pnpm test` (`vitest.config.ts`), so `pnpm check` covers it. `apps/web/app/globals.css` names this folder for Tailwind (`@source`), so its classes exist under `pnpm dev`. Production CSS then also carries those class names, but none of the code here.
5. **The package file** (`package.json`, private, never published) gives this folder the same `react`, `react-dom`, `vitest` and `@krhomebase/contracts` that `apps/web` uses, so imports here resolve to the same copies. `apps/web`'s `vite.config.ts` and `vitest.config.ts` also name `react` and `react-dom` (and `vitest` for tests) in `resolve.dedupe`, so there is never a second copy. `tsconfig.json` here only tells Vite and editors where `@/` and `@test/` point.
6. **Moving a screen into `apps/web`.** When the requester approves it, its files move to their feature folder (`apps/web/features/<area>/...`), the door and switch are removed, the working screen is replaced or kept as the requester says, the help tour is listed again, and the folder here is deleted. When the last folder goes, `apps/test` and its lines in `apps/web` (`tsconfig.json`, `vite.config.ts`, `vitest.config.ts`, `globals.css`) go too.

## The `/test` page (web patch 660)

Under `pnpm dev`, `http://localhost:3011/test` draws `route/TestIndex.client.tsx`. It shows what this folder holds and links to the pages drawn on their own. The route in `apps/web` (`app/test/page.tsx`) is the same kind of door as step 2: a lazy import behind `process.env.NODE_ENV === 'development'`. A production build answers `/test` with the 404 page.

- **Sub-pages (web patch 661, the requester, Dec 6, 2026).** A part tested on its own gets an address under `/test` that follows its folder here: `apps/web/app/test/components/date-time-pickers/page.tsx` draws `components/date-time-pickers/DateTimePickersPage.client.tsx` at `/test/components/date-time-pickers`. Each such `page.tsx` is a door like `app/test/page.tsx` (lazy import in development, `notFound()` otherwise).
- **The orange T in the tab (web patch 661).** Every `/test` page calls `route/useTestFavicon.client.ts`, which shows the orange diamond with a white T (the tool sandbox's tab icon) while the page is drawn, so the tab says it is a test.
- **Folders.** A screen being designed has its own folder at the top (as `client-editor-dialog/` had); a shared part being designed goes in `components/<part>/`, as it will in `apps/web/components/`.

## Tools here

- **Width check** (`checks/fieldWidthCheck.client.ts`, web patch 660). `useFieldWidthCheck` measures the boxes a screen names. It flags a box that is more than twice as wide as the text it is expected to hold and also more than 100px over. A flagged box gets a dashed red outline, a line the screen may show, and a `[FIELD_WIDTH_CHECK:n]` log line. The contact editor's test design used it; since that design moved into `apps/web` (web patch 665) no screen does, and production code never draws it. It stays here as a tool for the next screen.

## Rules

- The guides of `apps/web` apply here: styling preflight, `STYLES` and `LAYOUT_STYLES`, the Density Contract, `data-kr-*` markers, no native `alert`, `confirm` or `prompt`.
- Nothing here may be imported by `apps/web` except through a development-only door as in step 2.
- `pnpm dev` works on live data. A save from a test screen writes the live `krhomebase` database, exactly as the working screen does.
- Changes here advance the web version track (`apps/web/package.json`), because they change what `pnpm dev` of the web app shows.

## Screens here now

| Folder | Replaces | Door | Status |
|---|---|---|---|
| `components/date-time-pickers/` (was `date-time-pickers/` until web patch 661) | Every date and time entry (plan: `docs/16_Date_Time_Picker_Plan.md`) | `/test/components/date-time-pickers` | Web patch 661 built the family here. Since plan stages D4 to D6 (Dec 6, 2026) it lives in `apps/web/components/ui/date-time` (`KRDatePicker`, `KRDateTimePicker`, `KRTaskDuePicker`, with `dateTimeRules.ts`, `KRMonthGrid`, `KRTimeBox`, `KRDateTimePopup`, `KRPickerKeys`, `KRPickerLayer` and `pickerTones.ts`) and is used by the working screens; this folder keeps only the test page (`DateTimePickersPage`, `DateTimePickerGallery`), which imports the family from there and draws its key table (`KRPickerKeyTable`). The old pickers drawn beside it for comparison are gone. Central Time. The Attendance time card's picker is left alone. |
| `user-settings/` | User Settings (`apps/web/features/settings`, `features/preferences`): the Time Card tab and the long Preferences page | `/test/user-settings` | Built in `apps/web` (web patch 688; the requester, Dec 8, 2026: "Mockup looks good. Lets implement this in user settings"): the Preferences section nav with the real cards, Task defaults, and the Time Card strip on Employee File. The mockup stays for comparison until the requester says to remove it. |
| `note-chips/` | The probable chip's look (`PROBABLE_CHIP_STYLES` in `apps/web/features/communications/probableChips.ts`) | `/test/note-chips` | Mockup (the requester, Dec 8, 2026, web patch 688): the probable chip drawn as the tour flag's pennant with its tails on the left and a yellow outline all round (`flagChipStyles.ts`: two pseudo-element layers with one `clip-path`), beside the saw-tooth chip, on the dark Communication Colors and a light page; and the wand with its new hover (the model in use and whether it is the firm default; built in `apps/web` already). **The flag is built** (web patch 691, the requester, Dec 9, 2026): its classes are `PROBABLE_CHIP_STYLES` now, and `flagChipStyles.ts` keeps only the old saw-tooth chip for the comparison. The folder may be removed when the comparison is no longer wanted. |
| `ai-entry-links/` | Built: the WorkStream's links of an AI entry (plan `docs/25_AI_Entry_Chips_And_Links_Plan.md`, section 10) | `/test/ai-entry-links` | Built in web patch 703 as `AiEntryLinks.client.tsx` in `apps/web`; the page now draws those real components with made-up links (folded and open), runs sample addresses through the API's own check, and shows what the AI says in the chat. Nothing saves. Kept until the requester has checked the real screen, then removed. |
| `leadstream/` | Nothing: draws working parts of `apps/web` (plan `docs/28_Relationships_Proposal_LeadStream_Plan.md`) | `/test/leadstream` | Web patch 723: LeadStream, Proposal Sent and Relationships with sample people. Its proposal buttons are the real ones, but their contacts do not exist, so the API refuses them. May be removed once the requester has checked the real screens. |

## Moved out

- **`client-editor-dialog/` (web patch 665, Dec 6, 2026).** The requester: "I think this concludes the contact editor design. Remove Legacy editor." The Paste & fill design became the only contact editor: its files are in `apps/web/features/contacts` (`components/ContactEditPasteForm.client.tsx`, `components/ContactEditPasteCard.client.tsx`, `contactEditPaste.ts`, `personDuplicates.ts`, `trainer/contactEditorTour.tsx`), its tour is listed in `app/trainerTours.ts`, and the Legacy card (`ContactEditCard`), its `EntityEditSections` and the **Test design** door are gone. The width check is not drawn in production.
