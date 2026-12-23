# Outstanding Task List: Tool Kit Patch 14

<small>Version 1.0</small><br>
<small>Updated Dec 23, 2026 11:20am</small>

**Track:** Tool kit  **Version:** 1.4.2  **Patch:** 14  **Patch date:** 12-23
**Previous list:** `Outstanding Task List_Patch013_12_23.md`
**Same change set:** repository 176, web 717. No migration, no API change.
**Asked for:** the requester, Dec 23, 2026, after uploading kit 1.4.1 to R2: "Write section 6.1 now and ship it as kit 1.4.2 and make sure the kit is updated instructions current to the current build."

## Completed by this patch

- Kit 1.4.1 was released on Dec 23, 2026: the requester ran `pnpm release:tool-sdk` (64 routes, no secrets found) and uploaded `tool-sdk/krhomebase-sdk-1.4.1.zip` and `tool-sdk/latest.json` to `krhomebase-media-dev`. It is never built again.
- Kit 1.4.2, guide only: README 3.0. Section 6.1 has a table of the rules by `kind` (Time, Flat Fee Service, Expense Recovery), the limits of hours, rate and amount, work and costs a flat fee includes (`includedInRef` with `bcid` or `entryKey`, amount 0.00 and Not Billable, the standard rate filled, the fee saved first, never `includedIn`) with an example, how to read covered entries in the billing record (call 2), and the sandbox's sample fee `BCSBX03`. Section 8 lists `VALIDATION_INCLUDED_FEE_NOT_FOUND` and `VALIDATION_BILLED_TIME_ENTRY_LOCKED`. CHANGELOG 2.1. `TOOL_SDK_VERSION`, the file names and the example name 1.4.2; `pnpm tool-calls` rewrote the kit's `tool-calls.json`. The code and the call numbers are the same as in 1.4.1.
- Checked against the build: every route section 6 names is in `tool-calls.json` (64 calls); section 7 still says the external API has no address (`docs/04_Deployed_Architecture.md`, section 7: no Custom Domain).

## Still open

- **Release kit 1.4.2:** `pnpm release:tool-sdk`, then the two R2 uploads it prints (the 1.4.2 zip and `tool-sdk/latest.json`). Then, if you choose, `pnpm release:tool-sdk -PublishTo D:\Repos\krhomebase-sdk` to fill the SDK clone (never done for 1.4.1 either), and commit and push the clone.
- The bulk billing entry tool stays on kit 1.4.1: the code is the same, so it need not move.
