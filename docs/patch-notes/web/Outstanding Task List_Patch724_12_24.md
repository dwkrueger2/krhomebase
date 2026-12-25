# Outstanding Task List: Web Patch 724

<small>Version 1.0</small><br>
<small>Updated Dec 24, 2026 8:41pm</small>

**Track:** Web  **Version:** 2.0.0  **Patch:** 724  **Patch date:** 12-24
**Previous list:** `Outstanding Task List_Patch723_12_24.md`
**Same change set:** repository patch 184, API patch 155. No migration.
**Asked for:** the requester, Dec 24, 2026: "The Leads Screen and the Clients & Contacts screens are not that useful to a user. Lets improve these interfaces", then "go ahead and approve this plan and implement it" (`docs/30_LeadStream_Contacts_Screens_Plan.md`).

## Completed by this patch

- LeadStream: the menu name and its teal (a personal setting); the LeadStream background is teal instead of plum.
- LeadStream, Recent activity (the landing): the Workstream's panel in its LeadStream mode, with new leads as lines.
- LeadStream, Show all: Leads and Proposals Sent; every lead is loaded; Lost, Won and Archived leads wait for "Show converted and closed".
- Clients & Contacts: Recent activity (the landing) and Show all, with the Proposal Sent box; Clients leaves out open proposals.
- Workstream, More filters: Proposal notices only, and Without open proposals.
- Help tours: LeadStream and Clients & Contacts (new); "Finding your way around" is version 2 and "Reading the Workstream" version 3, for the new name and the new filters.
- `useScreenTour` (`components/trainer/`), used by both new tours and by the billing tours. `MenuStyleOne`: a tab may fill the height, and the strip may hold something at its right end.
- Corrected: the question before adding a client to the Lead List said a won lead's entries move to a matter; since patch 723 they stay on the lead.
- Web AGENTS 4.83, `DESIGN.md`.

## Still open

- Not deployed. Needs API patch 155, deployed first or together.
- No proposal is out on the live data yet, so Proposals Sent, the notices and the two filters were checked with tests, not on screen.
- `LeadsPanel` is over the 400 line guide (it was before this patch); the conversion and saving functions could move to a hook.
- `.impeccable/design.json` does not list the LeadStream colors yet (carried from patch 723).
- Carried from patch 722: no billing tour is read aloud; their first opening by itself was not watched signed in. The two new tours are not read aloud either.
- Carried from patch 720: in dark mode the Time & Fees rows (and the Help tab's step headers) keep their pale color, because the theme does not define `--kr-theme-table-row-background`.
- Carried: the Details dialog of a tool on kit 1.5.0 (web patch 718).
