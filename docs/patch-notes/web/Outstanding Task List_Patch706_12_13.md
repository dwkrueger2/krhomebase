# Outstanding Task List: Web Patch 706

<small>Version 1.0</small><br>
<small>Updated Dec 13, 2026 9:14pm</small>

**Track:** Web  **Version:** 1.1.5  **Patch:** 706  **Patch date:** 12-13
**Previous list:** `Outstanding Task List_Patch705_12_12.md`
**Same change set:** repository patch 164. No API change and no migration.
**Asked for:** the requester, Dec 13, 2026: "We should have the client's workstream tab follow the WorkStream tab where the right column is the Entry Context and the feed is below the composer", "have the default to 'show practice entries' as active on the filter", "Logging as Lead, Internal should not be allowed (keep the buttons but grey them with informative message)", and "Modify clicking on data-kr-element=\"left-nav-open-item\" will bring us to the client's WorkStream tab."

## Completed by this patch

- **One layout for both screens:** `useWorkstreamColumns` and `WorkstreamColumns`, the shared filter row, entry tools and tours. The client tab has the composer and its list on the left, the selected entry's card and Entry Context on the right.
- **The same behavior:** a name chip opens its line in Entry Context; a writer's name opens the person card; Reply, Open, Edit, + Task and Reassign on the selected entry; the AI link count and list on a row; the three help tours.
- **The composer fixed to a client:** Lead and Internal greyed, with why in the tip and in a line when pressed.
- **Practice accounts:** on at first on a practice client's own tab; the Workstream section still hides them. The More filters menu keeps inside the window, so its Practice accounts line can be reached.
- **The left menu:** an open client opens its WorkStream tab; a contact with no client account stays on Detail.
- A followed contact's details come into view with its line; a row's date and person give way in a narrow column; the filter row's Email keeps clear of the pop-out icon.
- Removed from the client tab: the card's Hide / Details tab, and the Billing note button on the card (Entry Context's Create Billing Entry is beside it; the full view keeps the button).
- The Workstream tours' words were read again and are true on both screens; their versions are not raised.
- Seen signed in on the development server with live data, nothing saved: clients 090, 304 and 901, a contact with no client account, the Workstream section; 1280, 1024, 768 and 390 pixels wide.

## Not done

- Not tried: saving, replying, reassigning or sending from the new layout (it would write live data); the saves themselves are the same code as before.
- Open question for the requester: should the Workstream tours be shown again to people who saw them, now that a client's tab has them?
- **To check** (from patch 705): no download was recorded for "Dan API Key_3", made after patch 704 went live.
- Drive and Docs have no icon of their own (`note` stands in); plan docs/25 stage 6.
- Remove `apps/test/ai-entry-links` and its door once the requester has checked the real screen.
- The other `U6ConfirmationDialog` uses keep the shared marker until their screens are next worked on.
- Open question from Dec 11, 2026: should a recorded spoken guide always start in its recorded voice, even when the browser has a saved browser voice (`useNarration.client.ts`)?
