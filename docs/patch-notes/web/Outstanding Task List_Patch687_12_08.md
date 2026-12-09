# Outstanding Task List: Web Patch 687

<small>Version 1.0</small><br>
<small>Updated Dec 8, 2026 1:53pm</small>

**Track:** Web  **Version:** 1.1.5  **Patch:** 687  **Patch date:** 12-08
**Previous list:** `Outstanding Task List_Patch686_12_08.md`
**Same change set:** API patch 123 and repository patch 146 (voice notes stage V3b). No migration.
**Asked for:** the requester, Dec 8, 2026: "Build the API Stage for V3b then continue with the rest of V3b"; question 6: "What ever we have been using works well but there will need to be a bit of space on the left for the 'jagged edge'"; question 5: task defaults become a user setting, with a mockup of a User Settings section nav on the test route.

## Completed by this patch

- **The tag rematch** (`workstreamTags.ts` `workstreamTagAhead`, `useWorkstreamTagging.client.ts`):
  - a prefix typed straight before words searches the next two words, then one;
  - a pick replaces the prefix and those words;
  - the list closes when the caret leaves.
  - A search of several words also matches a name whose words start with them, in any order (`scoreTagMatch`).
- **Undoable chips:** `workstreamChipInsert.client.ts` `insertChipUndoably` puts a chip in through the browser's own editing while the note has focus, so Ctrl+Z and Ctrl+Y work. It falls back to the DOM path otherwise. The space check reads past an element boundary.
- **Probable chips** (`probableChips.ts`):
  - the yellow span, with a jagged left edge (Tailwind `clip-path`, 7px left padding);
  - three theme settings `--kr-theme-workstream-tag-probable-line|fill|text` (`theme.css`, contracts `themes.ts`, `themeTokenPurposes.ts`);
  - never saved (`withoutProbableChips` in `report()` and `html()`);
  - typing inside one makes it plain words;
  - Not a name is one undoable edit (`plainWordsEdit`).
- **Matching in the browser** (`probableMatches.ts`): New contact's fuzzy thresholds (0.9 / 0.55), leads, staff and matters, with "Related to Client N".
- **Approve auto chips** (`ProbableChipApproval`): after Accept, each name with exactly one sure match; Approve selected and Not now.
- **Entry Context: Probable names** (`ProbableNamesSection`, `probableNames.client.ts`, `CommunicationAttributionPanel`):
  - Use, New contact, Not a name;
  - a click on a yellow name opens its row there, or under the note where Entry Context is not in view;
  - the editor forgets its names when it goes.
- **Tidy with AI:**
  - the preview wraps the names (`NoteTidyButton`);
  - Firm Settings → Billing Rates → Tidy with AI shows, downloads and (super admin) uploads the firm's instructions (`NoteCleanupCard`, `saveNoteCleanupSettings`).
  - `BillingNoteAiCard` exports `InstructionsDocument` and `instructionsStatus` for it.
- **Mockup** `/test/user-settings` (`apps/test/user-settings/`, door `app/test/user-settings/page.tsx`, test index, `apps/test/README.md` 1.6):
  - User Settings → Preferences with a left section nav;
  - the new Tasks → Task defaults section;
  - Time Card moved onto the Employee File contact card.
  - Nothing there saves; no working screen imports it.
- `apps/web/AGENTS.md` 4.45.

## Checks

- Tests: `workstreamTagAhead.test.ts` (the rematch's edge cases and the several-word match), `probableChips.test.ts`, `probableMatches.test.ts`, `userSettingsMockup.test.ts`.
- `pnpm check` passed (contracts 110, tool kit 48, documents 51, API 1760, external API 5, sandbox 163, Feedback Viewer 56, web 1173).
- Seen in Chrome under `pnpm dev`, typing only, nothing saved:
  - the rematch with Undo and Redo;
  - the yellow look;
  - Use, Not a name and typing inside;
  - the row in Entry Context (1300px) and under the note (900px);
  - Approve auto chips and its undo steps, with a made-up reply in place of the AI call;
  - the mockup's Task defaults and Employee File tabs.
- Three faults found and fixed that way:
  - "Yates" left behind by the rematch;
  - the row opening under the note beside a visible Entry Context;
  - Chrome's carried-over styling on Not a name.

## Immediate (the requester)

1. Commit with API patch 123 and repository patch 146.
2. Deploy after API 123 (`pnpm deploy:hotDelay3`). No migration.
3. Try Tidy with AI with a real model on a note naming a client, and look at the yellow names, Approve auto chips and Entry Context.
4. Decide the mockup's eight questions (listed on `/test/user-settings`); then the section nav and Task defaults are built in `apps/web` as their own components.

## Open

- V3d: show the suggested tasks in the task strip (person and date chosen by KR Homebase from the Task defaults).
- The editor tour's note step does not mention yellow names or the rematch (raise its version only when the requester says so).
- Carried from list 686: V3c Test; the editor tour does not name the wand; V2, V4 and V5; the editor tour's version; Entry Context layout polish on the client tab; the feed tour's version; Leads has no tour; the contact editor's tour does not name the Lead search.
