# Outstanding Task List: Web Patch 650

<small>Version 1.1</small><br>
<small>Updated Dec 4, 2026 11:59am</small>

**Track:** Web  **Version:** 1.1.5  **Patch:** 650  **Patch date:** 12-04
**Previous list:** `Outstanding Task List_Patch649_12_04.md`
**Same change set:** web only. Repository and API unchanged. No database change.

## Completed by this patch

- **The tour flag** (the requester, Dec 4, 2026; open item of patch 648): `TrainerHelpButton` draws `tour-flag-teal` instead of the **?** circle. The words that named the **?** now name the tour flag:
  - the summary's last line;
  - the message after Skip;
  - Preferences, Help tours.
- **Several tours on one screen** (the requester: "When finishing 1 trainer offer to go to the next trainer tool on the screen"):
  - **Next tour.** A tour names the one after it (`TrainerTour.next`). The summary then offers **Next tour:** with its name as the main button, and Done becomes the second. A tour that names none offers a tour showing now that the person has not seen.
  - **One at a time.** Each screen's tour registers while it can start (`registerPresent`). Only one tour opens by itself at a time.
    - The first in `app/trainerTours.ts` goes first.
    - A window or box the person opened (`opensFirst`: Feedback, New contact) goes before the screen behind it.
    - After one tour, the others on that screen wait for the next visit, or for Next tour.
  - **Opening a tour's screen.** A tour names its menu `section`. `features/trainer/TrainerSectionOpeners` (in `app/page.tsx`'s `overlays`) opens that screen when the tour is played from Preferences or offered as Next tour.
  - **One row of a list.** A target written `marker:first` lights only the first element with that marker (`trainerTargets.ts`).
- **New picture pieces** in `TrainerPictureParts.tsx`: `PictureText`, `PictureChip`, `PictureToggle`, `PictureRow`, `PicturePointer`, `PictureAvatar`.
- **The tours, in the requester's order:**
  1. **Writing a Workstream entry** (`workstream-editor`; flag at the composer's top right). Its 7 steps:
     - the types; Task makes a task;
     - the same buttons above filter the list;
     - Internal, client and matter: every client has a matter 0, and an entry with no matter goes there;
     - the note and its tags, with pictures; +++ points to its own tour;
     - When;
     - the task rows;
     - Send and drafts.
  2. **Reading the Workstream** (`workstream-feed`; flag in the list's header):
     - type filters and More filters;
     - Collapsed view;
     - one entry;
     - comments and tasks;
     - the writer's card;
     - older entries.
  3. **Entry Context** (`workstream-entry-context`; flag in the panel's header), rewritten from the requester's review (Dec 4, 2026):
     - Entry Context Overview;
     - Quick links and contact details (client and matter links open a new tab; a contact opens on hover);
     - Copy and Insert, a step of its own;
     - the billing note (shown only while a client is chosen);
     - Someone new: +++, with a fuller drawing of the New contact box (the four kinds, the paste box, name, email, Create). The sentence sending people to the box's tour flag is gone.
  3a. **New contact from a note** (`workstream-new-contact`; flag beside the box's title; opens the first time the box shows):
     - the type;
     - paste fills the fields;
     - Read with AI;
     - Check marks;
     - Create.
  4. **Finding your way around** (`main-overview`; flag beside "KR Homebase" in the top bar; greys the whole window):
     - the menu;
     - open records;
     - search;
     - timers and Create new;
     - Feedback;
     - the sync light and recently opened;
     - your name, Log out and Preferences.
- **Where the code is:**
  - The Workstream tours: `features/communications/trainer/` (words and pictures), run by `features/communications/useWorkstreamTours.client.tsx`, only in the Workstream section itself (never a client's or a lead's).
  - The overview: `features/overview/`.
  - Flag slots: `tourButton` on the composer, the thread, Entry Context and `NewContactBox`; `topBarTour` on the shell.
- **New markers:**
  - `entry-context-header`;
  - `workstream-more-filters` (the More filters button).
- The tours test reads markers handed to shared parts (`markerElement="..."`) and the words inside `data-kr-element={...}`.
- Documents:
  - `components/trainer/Readme-trainer.md` 1.5 ("Several tours on one screen");
  - `components/trainer/DESIGN.md` 1.4;
  - the Impeccable brief 1.2 (the new tour files named);
  - `docs/15_Trainer_Help_Tours_Plan.md` 1.4 (stage 6, decisions T9 and T10, section 10);
  - `apps/web/AGENTS.md` 4.11.

- **Headings without "What ..."** (the requester's review): "Entry types" (editor), "Contact type" (New contact), "Open records" (overview). The Feedback tour's "What kind of request is it?" is deployed and was left as it is.

### Checks

- `pnpm check`: passed (type check, and 935 web tests in 100 files).
- After the review: the tours test (26 tests) and the web type check passed.
- **Browser (dark theme, 1400 by 860):** the Entry Context tour was run from its flag: the four steps (billing skipped, no client chosen), both pictures of each cascade, and the summary with **Next tour: Finding your way around**. Light theme and the other tours not yet looked at.
- The Dev View button sits over the right end of the summary's Next tour button (developers only).

## Immediate (the requester)

1. **Look at every tour in the browser.** Entry Context is done in dark (above). For each other tour, check its steps, its summary and Next tour, in light and dark.
   - **Workstream:**
     - press the flag on the composer, the list and Entry Context;
     - type `+++` in a note for the New contact tour.
   - **Main overview:** press the flag beside "KR Homebase".
2. Commit, then deploy (web only).

## Open

- **Report on the cards for Internal Developers** follows Dev View's grant (`useDevViewAccess`):
  - under `pnpm dev`, always;
  - in the deployed app, only after the Feedback window has said the person is an Internal Developer.

  The tours have no developer-only steps, so only Report and Pick depend on it.
- The root `AGENTS.md` still says help tours have "stages 1 to 4" built. That is true, but stage 6 is not named there. Changing it moves the repository track.
- Carried from patch 648: the Plugins screen's "Plugin calls" switch and its notices were not looked at in a browser.
