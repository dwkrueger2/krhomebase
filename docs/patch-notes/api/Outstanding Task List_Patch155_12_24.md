# Outstanding Task List: API Patch 155

<small>Version 1.0</small><br>
<small>Updated Dec 24, 2026 8:41pm</small>

**Track:** API  **Version:** 2.0.0  **Patch:** 155  **Patch date:** 12-24
**Previous list:** `Outstanding Task List_Patch154_12_24.md`
**Same change set:** repository patch 184, web patch 724. No migration.
**Asked for:** the requester, Dec 24, 2026: "The Leads Screen and the Clients & Contacts screens are not that useful to a user. Lets improve these interfaces", then "go ahead and approve this plan and implement it" (`docs/30_LeadStream_Contacts_Screens_Plan.md`).

## Completed by this patch

- `GET /v1/workstream/feed`: `owner=leadstream` (every lead's entries, those of accounts whose proposal is open, and the proposal notices), `proposalNotices`, `hideOpenProposals` and `latest`. All optional; the call number is unchanged.
- A proposal accepted or declined writes its notice where the LeadStream shows it.
- API AGENTS 2.47; `openapi.json` and `tool-calls.json` rewritten.

## Still open

- Not deployed. The web app needs it: deploy both together, or the API first.
- After the API: deploy the sandbox, which answers the new feed choices.
- Declining a proposal does not touch open trust requests (carried from patch 154).
- Carried from patch 152: run its remove-from-fee route against the test database only, never against live data.
