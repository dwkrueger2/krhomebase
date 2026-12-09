# Outstanding Task List: Web Patch 688

<small>Version 1.0</small><br>
<small>Updated Dec 8, 2026 6:09pm</small>

**Track:** Web  **Version:** 1.1.5  **Patch:** 688  **Patch date:** 12-08
**Previous list:** `Outstanding Task List_Patch687_12_08.md`
**Same change set:** API patch 124 and repository patch 147. No migration.
**Asked for:** the requester, Dec 8, 2026: "Mockup looks good. Lets implement this in user settings. Make sure you capture the settings views that represent the actual settings in place"; the probable chip "like the flag part of our tour flag but put the flag tails on the left", as a test mockup; "Add a hover over the Tidy up wand to include the model currently in use and indicate if it is the firm default"; "anything that is sent to AI that has a button to send make sure the hover on that button tells us the model that is used"; why a note on a matter says Internal; a plan for Work in Progress.

## Completed by this patch

- **Preferences with a section nav** (`features/preferences`):
  - `PreferencesPage` is now the nav layout: `PreferencesSectionNav` (ported from the mockup), the trail, and the chosen item's real cards, one item at a time;
  - `preferencesNav.ts` lists every real card once: Appearance (Theme and text size; My colors), Starting page and logout, WorkStream (view and tags), Tasks (Task Settings and Task defaults), AI model, Help tours;
  - its own unsaved-changes reporter passes each report on to the User Settings frame, and asks "Leave without saving?" before switching items;
  - the old Preferences card is `PreferenceFieldsCard` in two parts (Light or Dark; Starting page and logout); both now report their drafts;
  - `ThemePreferencesCard` takes `view` (`theme`: the selector; `colors`: Theme in action and the ledger, with Undo changes and Save Theme in its banner) and reports its draft.
- **Task defaults** (`TaskDefaultsCard`, rules in `taskDefaults.ts`): assign to me when the note names no staff member, due in 1 to 30 business days, a sample line, Undo and Save Changes in Signal Orange; saves `suggestedTaskDefaults`.
- **Time Card on Employee File:** the Time Card tab and `TimeCardPage` are removed; `PersonSummaryCard` takes a `footer`; `TimeCardStrip` (`features/timekeeping`, words in `timeCardStrip.ts`) shows the pay period, hours so far, clocked in or out, and Open my time card; `?userSettingsSection=time-card` opens Employee File (`USER_SETTINGS_ALIASES`).
- **The model on AI buttons** (`features/gpt/modelInUse.ts`, `useModelInUse.client.ts`): the wand, Suggest billing note, Read with AI (its words now say "your AI model"), the billing note and Read with AI Test dialogs' Send, and Check GPT Readiness.
- **"Internal" only on client 050:** `communicationEntryFromActivity` sets `direction` to internal only for the firm's own account; the feed draws the badge only then.
- **Mockup** `/test/note-chips` (`apps/test/note-chips/`, door `app/test/note-chips/page.tsx`, test index card, `apps/test/README.md` 1.8): today's probable chip beside the flag chip (`flagChipStyles.ts`), on dark and light, and the wand with its tip.
- `apps/web/AGENTS.md` 4.46.

## Checks

- Tests: `preferences.test.tsx` (the nav, the two parts, Task defaults rules), `theme.test.tsx` (the two views), `settings.test.tsx` (three tabs, the time-card alias), `modelInUse.test.ts`, `communications.test.tsx` (Internal), `contactReading.test.tsx` (the new words).
- `pnpm check` passed (contracts 110, tool kit 48, documents 51, API 1761, external API 5, sandbox 163, Feedback Viewer 56, web 1187).
- Seen in the in-app browser under `pnpm dev` (the local API started only to view; nothing saved):
  - `/test/note-chips`: both chips, and the wand's tip naming the firm's default model;
  - User Settings: three tabs; the old Time Card address opening Employee File with the strip inside the contact card; the nav; Tasks with both cards; typing in Task defaults asked "Leave without saving?" on switching items; Stay, then Undo; My colors.
- Found and fixed that way: Save Changes wrapped onto two lines in a narrow window.

## Immediate (the requester)

1. Commit with API patch 124 and repository patch 147 (and web 687, API 123 and repository 146 if not yet committed).
2. Deploy the API first: the web reads `suggestedTaskDefaults` from the preferences reply (`pnpm deploy:hotDelay3` deploys the API before the web). No migration.
3. Look at `/test/note-chips` and choose the chip; then it replaces `PROBABLE_CHIP_STYLES` and `PROBABLE_CHIP_PAGE_STYLES`.
4. Answer the questions in `docs/21_WorkStream_WIP_Plan.md` section 4.
5. Say whether to remove the `/test/user-settings` mockup now that it is built.

## Open

- V3d: show the suggested tasks in the task strip, using the Task defaults.
- The editor tour's note step does not mention yellow names or the rematch.
- Carried from list 687: V3c Test; the editor tour does not name the wand; V2, V4 and V5; the editor tour's version; Entry Context layout polish on the client tab; the feed tour's version; Leads has no tour; the contact editor's tour does not name the Lead search.
- No help tour for User Settings yet (ask the requester whether the Preferences nav gets one).
