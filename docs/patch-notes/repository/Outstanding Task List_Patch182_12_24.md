# Outstanding Task List: Repository Patch 182

<small>Version 1.0</small><br>
<small>Updated Dec 24, 2026 1:35am</small>

**Track:** Repository  **Version:** 1.2.0  **Patch:** 182  **Patch date:** 12-24
**Previous list:** `Outstanding Task List_Patch181_12_24.md`
**Same change set:** none. API patch 153 and web patch 721 are unchanged. No migration.
**Asked for:** the requester, Dec 24, 2026: a plan for categories of relationships, the Proposal Sent state, and LeadStream, stopping for their review.

## Completed by this patch

- `docs/28_Relationships_Proposal_LeadStream_Plan.md` 1.0: what exists today, the design for each topic, nine stages, three migrations for the requester to run, checks, and 12 decisions.
- Root `AGENTS.md` 2.91: the plan is listed under Important Documentation.

## Still open

- The requester's answers to docs/28, section 8. No stage starts before them.
- Found while planning, not fixed (docs/28, sections 3.1, 3.2 and 5.4):
  - Links saved as grandparent, grandchild, executor, administrator or trustee show as "Related contact".
  - Removing a related contact and adding it back resets its type.
  - 169 of 185 client accounts carry `prospect_status` "proposed" though they are clients; no screen reads it.
  - Making a client inactive does not check for an open balance, and the account then leaves the billing list.
- Carried from patch 181: every help tour except time and fee entry has no spoken words yet (web patch 721).
- Carried from patch 180: "Less amount received $-0.00" on an invoice with no payment; the deploy order for kit 1.5.0; Hello KRH and the Google Chat scraper on kit 1.5.0; the external API reports no version.
