# Outstanding Task List: Web Patch 723

<small>Version 1.0</small><br>
<small>Updated Dec 24, 2026 2:29pm</small>

**Track:** Web  **Version:** 2.0.0  **Patch:** 723  **Patch date:** 12-24
**Previous list:** `Outstanding Task List_Patch722_12_24.md`
**Same change set:** repository patch 183, API patch 154, tool kit patch 16. Migration 183.
**Asked for:** the requester, Dec 24, 2026: "Go ahead an implement the plan in document 28_Relationships_Proposal_LeadStream", then "These are major changes. Lets increment the Krhomebase to version 2.0.0."

## Completed by this patch

- LeadStream: the name and the plum colors on a lead's entries; three color settings under WorkStream Colors; the LeadStream button on a client's WorkStream (off for a client, on during Proposal Sent).
- Proposal Sent: Send, Accept and Decline on a lead's page and on a contact's card; the state on the card, the lists and search.
- Relationships: one box in the contact editor for people and businesses, each with a type; the card groups them; Sort relationships in Clients & Contacts. `ContactEditRelatedEntities` is removed.
- `/test/leadstream` (development only) draws the parts with sample people.
- Web AGENTS 4.82, `DESIGN.md` (Plum), test README 2.2.

## Still open

- Not deployed. Needs API patch 154 first.
- Looked at with sample people only; the signed-in screens with real records are still to be checked.
- `.impeccable/design.json` does not list the three plum colors yet.
- Carried from patch 722: neither billing tour is read aloud; their first opening by itself was not watched signed in.
- Carried from patch 720: in dark mode the Time & Fees rows (and the Help tab's step headers) keep their pale color, because the theme does not define `--kr-theme-table-row-background`.
- Carried: the Details dialog of a tool on kit 1.5.0 (web patch 718).
