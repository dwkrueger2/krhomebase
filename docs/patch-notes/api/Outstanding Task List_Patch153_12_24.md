# Outstanding Task List: API Patch 153

<small>Version 1.0</small><br>
<small>Updated Dec 24, 2026 12:24am</small>

**Track:** API  **Version:** 1.2.0  **Patch:** 153  **Patch date:** 12-24
**Previous list:** `Outstanding Task List_Patch152_12_23.md`
**Same change set:** repository patch 181 and web patch 721. No migration.
**Asked for:** the requester, Dec 24, 2026: "Yes, build the narration. And implement them. Make a third section on the billing help to describe the billing categories. Users need that explained."

## Completed by this patch

- A new spoken guide, `billing-entry-types` (Billing entry types and categories, 7 steps), in the contracts, so the narration routes serve it. `openapi.json` rewritten; the calls open to tools are unchanged.

## Still open

- Not deployed. The API goes live before the web app: until then the new guide answers 404 and the browser's own voice reads it.
- Carried from patch 152: not deployed; run its route against the test database only, never against live data.
