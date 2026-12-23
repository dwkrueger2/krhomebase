# Outstanding Task List: Tool Kit Patch 13

<small>Version 1.0</small><br>
<small>Updated Dec 23, 2026 9:53am</small>

**Track:** Tool kit  **Version:** 1.4.1  **Patch:** 13  **Patch date:** 12-23
**Previous list:** `Outstanding Task List_Patch012_12_03.md`
**Same change set:** repository 175, API 148, bulk billing entry tool 12. No migration.
**Asked for:** the requester, Dec 23, 2026: "Raise it now" (the billing record's call number, once the bulk billing entry tool's patch 11 was live), then "Release kit 1.4.1" (the tool can list call 2 only on a kit that knows it).

## Completed by this patch

- Kit 1.4.1: `GET /v1/billing/clients/{clientId}` is call 2 in `TOOL_CALLS` and `tool-calls.json` (written by `pnpm tool-calls`), with its change note. The code is the same as in 1.4.0. `TOOL_SDK_VERSION`, the guide's file names (README 2.9), the example's kit file and list, and CHANGELOG 2.0.
- The calls file also carries the two `keeps-tools` notes of API patches 144 and 146, written into the kit folder then without a kit patch.
- Built: `dist/tool-sdk/krhomebase-tool-sdk-1.4.1.tgz`, put in the bulk billing entry tool's `vendor/`.

## Not released

- Not in R2 and not in the SDK clone. Until it is uploaded it may be built again; after that, never. `pnpm release:tool-sdk` when the requester chooses.

## Open

- README section 6.1 (a tool's time entries) does not describe Flat Fee Work, `includedInRef` or Expense Recovery yet.
