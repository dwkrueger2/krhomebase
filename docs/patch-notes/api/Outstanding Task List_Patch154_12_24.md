# Outstanding Task List: API Patch 154

<small>Version 1.0</small><br>
<small>Updated Dec 24, 2026 2:29pm</small>

**Track:** API  **Version:** 2.0.0  **Patch:** 154  **Patch date:** 12-24
**Previous list:** `Outstanding Task List_Patch153_12_24.md`
**Same change set:** repository patch 183, web patch 723, tool kit patch 16. Migration 183.
**Asked for:** the requester, Dec 24, 2026: "Go ahead an implement the plan in document 28_Relationships_Proposal_LeadStream", then "These are major changes. Lets increment the Krhomebase to version 2.0.0."

## Completed by this patch

- LeadStream: a lead's entries stay on the lead at conversion. The client gets the entry "Lead L114 converted to a client", and the lead's open tasks. A client's list can include its leads' entries.
- Proposal Sent: `POST /v1/proposals`, `GET /v1/proposals/{clientId}`, and its acceptance and decline. Closed to tools. A decline voids only the proposal's own invoices.
- Relationship types: `relatedLinks` on contact saves, business to business links, `GET /v1/contact-links/untyped` and `PATCH /v1/contact-links/{table}/{linkId}`.
- Fixed: grandparent, grandchild, executor, administrator and trustee links showed as "Related contact"; adding a link back reset its type.
- Five calls open to tools are number 2: `POST /v1/leads`, `PATCH /v1/leads/{leadId}`, `POST /v1/leads/{leadId}/conversion`, `POST /v1/contacts`, `PATCH /v1/clients/status`. `pnpm deploy:check-tools`: safe.
- API AGENTS 2.46; `openapi.json` and `tool-calls.json` rewritten.

## Still open

- Not deployed. Migration 183, which it needs, is applied; the web app goes after it.
- Declining a proposal does not touch open trust requests.
- Carried from patch 153: the API goes live before the web app, or the guide `billing-entry-types` answers 404. Not deployed.
- Carried from patch 152: run its remove-from-fee route against the test database only, never against live data.
