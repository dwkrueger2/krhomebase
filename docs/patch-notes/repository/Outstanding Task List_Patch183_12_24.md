# Outstanding Task List: Repository Patch 183

<small>Version 1.0</small><br>
<small>Updated Dec 24, 2026 2:29pm</small>

**Track:** Repository  **Version:** 2.0.0  **Patch:** 183  **Patch date:** 12-24
**Previous list:** `Outstanding Task List_Patch182_12_24.md`
**Same change set:** API patch 154, web patch 723, tool kit patch 16. Migration 183.
**Asked for:** the requester, Dec 24, 2026: "Go ahead an implement the plan in document 28_Relationships_Proposal_LeadStream", then "These are major changes. Lets increment the Krhomebase to version 2.0.0."

## Completed by this patch

- Repository, API and web are version 2.0.0; the help documents 00, 02 and 04 follow the web version.
- `docs/28` 1.1: built, with the requester's answers (section 8) and what was built (section 9). Root `AGENTS.md` 2.93.
- Migration 183 (Proposal Sent columns, relationship types, occupations, `entity_relationship`), with its Schema 9.0 notes; applied by the requester on Dec 24, 2026 and checked. One migration instead of the three planned.
- Contracts: `relationships.ts` (the one list of types) and `proposals.ts` (the stage of a client account).
- The tool sandbox follows the lead and contact changes.

## Still open

- `entity_relationship` has no Schema 9.0 page yet. The rebuild stops because `ai_connector_entry`, `ai_connector_key` and `user_timer` (earlier migrations) have no place or description in `_source/notes_9_0.json`; describe them, then rebuild.
- After the API: deploy the sandbox.
- Training modules WKS-1, WKS-2 and WKS-3 teach screens this change set touched; to be checked (docs/Training/AGENTS.md, section 4).
- Making an ordinary client inactive does not check for an open balance, and the account then leaves the billing list (carried from patch 182).
- 169 older accounts still carry `prospect_status` "proposed"; harmless, because the stage also needs `proposal_sent_at`.
- Carried from patch 181: every help tour except time and fee entry has no spoken words yet.
- Carried from patch 180: "Less amount received $-0.00" on an invoice with no payment; Hello KRH and the Google Chat scraper on kit 1.5.0; the external API reports no version.
