# Outstanding Task List: Web Patch 707

<small>Version 1.0</small><br>
<small>Updated Dec 13, 2026 9:28pm</small>

**Track:** Web  **Version:** 1.1.5  **Patch:** 707  **Patch date:** 12-13
**Previous list:** `Outstanding Task List_Patch706_12_13.md`
**Same change set:** repository patch 165. No API change and no migration.
**Asked for:** the requester, Dec 13, 2026: "Workstream tours should have a version system built into them. I would rather have a 'read dot' (like what we have for the notifications bell) on the tour to indicate that the UI has changed and invite the user to click and rewatch the tour." (plan `docs/15_Trainer_Help_Tours_Plan.md`, stage 7)

## Completed by this patch

- **Versions that say what changed:** every version of a tour after the first has a line (`changes`: the day and what changed). A test fails when one is missing.
- **The red dot:** a tour that changed since the person saw it no longer opens again. Its flag shows the notification bell's dot (one shared part, `UnreadDot`), the tip says what changed, and Preferences, Help tours shows the same. Playing or skipping the tour clears it. This holds for every tour, not only the Workstream's.
- **Version 2 for the four Workstream tours** (writing, reading, Entry Context, New contact). The contact editor's tour, already at version 2, got its line.
- **Words that were no longer true:** Entry Context taught "Suggest billing note", which left that panel in web patch 697; it now teaches Create Billing Entry. Writing an entry names Lead and has a Tidy with AI picture. New contact says Use this one.
- Seen signed in on the development server: the dots on the writing and Entry Context flags, none on a tour not seen or not changed; the writing tour's note step.

## Not done

- **To do, later (the requester): audio guidance in the tours.** `docs/15_Trainer_Help_Tours_Plan.md`, section 11, with the questions to settle first.
- Not seen on the screen: the dot going away after a tour is played (it saves to the person's account; tested in code), the dot in Preferences, and Entry Context's new billing step.
- Not tried from patch 706: saving, replying, reassigning or sending from a client's new WorkStream layout.
- **To check** (from patch 705): no download was recorded for "Dan API Key_3", made after patch 704 went live.
- Drive and Docs have no icon of their own (`note` stands in); plan docs/25 stage 6.
- Remove `apps/test/ai-entry-links` and its door once the requester has checked the real screen.
- The other `U6ConfirmationDialog` uses keep the shared marker until their screens are next worked on.
- Open question from Dec 11, 2026: should a recorded spoken guide always start in its recorded voice, even when the browser has a saved browser voice (`useNarration.client.ts`)?

## Removed from the previous list

- Showing the Workstream tours again: answered by the red dot.
