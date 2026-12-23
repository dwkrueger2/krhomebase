# Outstanding Task List: API Patch 148

<small>Version 1.0</small><br>
<small>Updated Dec 23, 2026 9:53am</small>

**Track:** API  **Version:** 1.2.0  **Patch:** 148  **Patch date:** 12-23
**Previous list:** `Outstanding Task List_Patch147_12_23.md`
**Same change set:** repository patch 175, tool kit 1.4.1 patch 13, bulk billing entry tool patch 12. No migration.
**Asked for:** the requester, Dec 23, 2026: "Raise it now" (the billing record's call number, once the bulk billing entry tool's patch 11 was live), then "Release kit 1.4.1" (the tool can list call 2 only on a kit that knows it).

## Completed by this patch

- `billingRecordRoute` (`GET /v1/billing/clients/{clientId}`): `callNumber` 2, and the `stops-tools` entry (`toolCallChanges.ts`, API patch 148): a tool that totals hours or values, or treats every Time entry as billable, must leave the entries with `includedIn` out. Nothing else in the call changed.
- `openapi.json` and `tool-calls.json` rewritten. API AGENTS 2.42.

## Still open

- Deploy the bulk billing entry tool's patch 12 before this API, so the tool check is safe (repository patch 175).
