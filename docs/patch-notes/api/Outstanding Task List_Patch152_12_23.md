# Outstanding Task List: API Patch 152

<small>Version 1.0</small><br>
<small>Updated Dec 23, 2026 10:04pm</small>

**Track:** API  **Version:** 1.2.0  **Patch:** 152  **Patch date:** 12-23
**Previous list:** `Outstanding Task List_Patch151_12_23.md`
**Same change set:** repository patch 180 and web patch 720. No migration.
**Asked for:** the requester, Dec 23, 2026: the Time & Fees plan (row selection, colors, "Reclassify Selected"), "Approved, build both stages as written. But add a review and update of the Help Tab. We need to describe the different billing entry types and preferably show the cards different colors and how they are used."

## Completed by this patch

- `POST /v1/billing/clients/{clientId}/time-entries/remove-from-fee`: Flat Fee Work becomes Time, No Charge or Pro Bono, all or none, with an audit row each. Contracts `RemoveFromFeeBody`, `RemoveFromFeeData`. Closed to outside tools.
- `openapi.json` rewritten; the calls open to tools are unchanged.
- Tests: `flatFeeWork.test.ts` (amounts, status, both reasons, every refusal, another client's entry). API AGENTS 2.45.

## Still open

- Not deployed. The API goes live before the web app.
- Run against the test database only, never against live data.
