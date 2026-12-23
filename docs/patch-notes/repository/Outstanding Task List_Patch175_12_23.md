# Outstanding Task List: Repository Patch 175

<small>Version 1.0</small><br>
<small>Updated Dec 23, 2026 9:53am</small>

**Track:** Repository  **Version:** 1.2.0  **Patch:** 175  **Patch date:** 12-23
**Previous list:** `Outstanding Task List_Patch174_12_23.md`
**Same change set:** API patch 148, tool kit 1.4.1 patch 13, bulk billing entry tool patch 12. No migration.
**Asked for:** the requester, Dec 23, 2026: "Raise it now" (the billing record's call number, once the bulk billing entry tool's patch 11 was live), then "Release kit 1.4.1" (the tool can list call 2 only on a kit that knows it).

## Completed by this patch

- `GET /v1/billing/clients/{clientId}` is call 2 (`billingRecordRoute`), with a `stops-tools` entry in `apps/api/src/platform/toolCallChanges.ts` (Flat Fee Work, covered costs, Expense Recovery and the invoice's work fields in the record). `pnpm openapi` and `pnpm tool-calls` rewrote `openapi.json`, `tool-calls.json` and the kit's copy.
- Tool kit 1.4.1 (its own list, patch 13): the numbers only; built with `pnpm pack:tool-sdk` (`dist/tool-sdk/krhomebase-tool-sdk-1.4.1.tgz`).
- The bulk billing entry tool (its own list, patch 12): on kit 1.4.1, listing call 2.
- The Feedback Viewer (`workers/feedback-viewer`, built on the workspace kit): its `public/tool-calls.json` names kit 1.4.1 (its test compares it with the kit). It uses no billing call; redeploying it (`pnpm deploy:feedback-viewer`) only updates that text.
- docs/26 2.1. API AGENTS 2.42.

## Still open

- **Deploy, in this order:**
1. Migration 174, if not applied yet (repository patch 174).
2. The tool first, on call 2: in `standalone-sdk-tools/bulk-billing-entry`, `pnpm.cmd run deploy:sandbox`, then `pnpm.cmd run deploy:live`. The API does not check call numbers yet, so the tool keeps working with the API live now.
3. Then the API and web: `pnpm deploy:hotDelay3` (API 148 holds 147). Its tool check then finds the live tool built for call 2: safe.
- **Release the kit** to outside developers when you choose: `pnpm release:tool-sdk` (prints the R2 upload commands; `-PublishTo D:\Repos\krhomebase-sdk` fills the SDK clone). Until uploaded, 1.4.1 may be built again.
- The kit guide's section on a tool's time entries does not yet describe Flat Fee Work, `includedInRef` or Expense Recovery.
- Record the narration again (`pnpm narrations:record`), carried.
