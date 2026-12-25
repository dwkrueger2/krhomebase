# Outstanding Task List: Repository Patch 184

<small>Version 1.0</small><br>
<small>Updated Dec 24, 2026 8:41pm</small>

**Track:** Repository  **Version:** 2.0.0  **Patch:** 184  **Patch date:** 12-24
**Previous list:** `Outstanding Task List_Patch183_12_24.md`
**Same change set:** API patch 155, web patch 724. No migration.
**Asked for:** the requester, Dec 24, 2026: "The Leads Screen and the Clients & Contacts screens are not that useful to a user. Lets improve these interfaces", then "go ahead and approve this plan and implement it" (`docs/30_LeadStream_Contacts_Screens_Plan.md`).

## Completed by this patch

- `docs/30_LeadStream_Contacts_Screens_Plan.md`: the plan, the requester's answers and what was built. `docs/28` 1.2 says the plum is now teal. Root `AGENTS.md` 2.94.
- Contracts: the feed's new choices, and the theme setting for the LeadStream menu row.
- The tool sandbox takes the feed's new choices.
- Training 1.3: WKS-1 and WKS-2 read against this change and still true; the glossary and the LeadStream page follow it.

## Still open

- After the API: deploy the sandbox, then the AI connector (`pnpm deploy:check-dependents`).
- LeadStream has no training module yet (`docs/Training/20_LeadStream`).
- `entity_relationship` has no Schema 9.0 page yet. The rebuild stops because `ai_connector_entry`, `ai_connector_key` and `user_timer` (earlier migrations) have no place or description in `_source/notes_9_0.json`; describe them, then rebuild (carried from patch 183).
- Making an ordinary client inactive does not check for an open balance, and the account then leaves the billing list (carried from patch 182).
- 169 older accounts still carry `prospect_status` "proposed"; harmless, because the stage also needs `proposal_sent_at`.
- Carried from patch 181: every help tour except time and fee entry has no spoken words yet.
- Carried from patch 180: "Less amount received $-0.00" on an invoice with no payment; Hello KRH and the Google Chat scraper on kit 1.5.0; the external API reports no version.
