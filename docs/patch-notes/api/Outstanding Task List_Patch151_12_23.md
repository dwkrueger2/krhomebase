# Outstanding Task List: API Patch 151

<small>Version 1.0</small><br>
<small>Updated Dec 23, 2026 7:13pm</small>

**Track:** API  **Version:** 1.2.0  **Patch:** 151  **Patch date:** 12-23
**Previous list:** `Outstanding Task List_Patch150_12_23.md`
**Same change set:** repository patch 179 and web patch 719. No migration.
**Asked for:** the requester, Dec 23, 2026: "Build "No Charge" and "Pro Bono" time entries", stage 2; then "don't deploy at each stage. Give me the deployments at stage 5. If you need a deployment first, such as an API give me that."

## Stages

1. API: contracts, rules, queries, tool sandbox, openapi. **Done (API patch 150).**
2. Billing screens and invoices. **Done (this change set).**
3. Bulk billing entry tool: the kinds "No Charge" and "Pro Bono" with real hours, the GPT rules, the JSON format, the checks and the examples.
4. Correcting entries saved the old way, with the requester's review. Needs the API and web live first.
5. Deployments, all together.

## Completed by this patch

- The invoice PDF and email the API builds show a No Charge or Pro Bono entry's hours and "No charge" or "Pro bono" in place of a rate, at $0.00 (`packages/documents`). No route, rule or call number changed.

## Still open

- **Do not use a reason before this API and web patch 719 are both live:** the screens live before them would send hours x rate, and the invoice would print the standard rate.
- Carried from patch 150: for the requester, whether `GET /v1/billing/clients/{clientId}` becomes call 3 (it stayed 2); the tool kit's guide (section 6.1) names the field with the next kit version (stage 3); `krhomebase-sandbox-api` and `krhomebase-ai-connector` are deployed again after the API.
- Not deployed (stage 5).
