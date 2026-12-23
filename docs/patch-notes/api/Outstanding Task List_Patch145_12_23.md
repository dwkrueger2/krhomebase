# Outstanding Task List: API Patch 145

<small>Version 1.0</small><br>
<small>Updated Dec 23, 2026 12:13am</small>

**Track:** API  **Version:** 1.2.0  **Patch:** 145  **Patch date:** 12-23
**Previous list:** `Outstanding Task List_Patch144_12_22.md`
**Same change set:** repository patch 172 and web patch 714. No migration.
**Asked for:** the requester, Dec 22, 2026: "see the side chat for work completed and the current implementation plan and continue on with A3-A6. Try and get as much done without approval as possible but do ask questions if something is unclear."

## Completed by this patch

- **Move under a fee (docs/26 A3):** `POST /v1/billing/clients/{clientId}/time-entries/move-under-fee` (billing write roles; closed to tools), in `flatFeeWork.ts`. Up to 100 entries; each must be Time with hours on the fee's matter, not already under that fee, not invoiced or billed, on no plan. A rate of 0 takes the person's standard rate; `[Flat fee: X]` is taken off. One batch, one `MOVE_UNDER_FEE` audit row each. Answers `moved` and `rateFilled`.
- **Tool Flat Fee Work (docs/26 A4):** `includedInRef` on the time entry POST: the fee by BCID (`timeEntryByBcid`) or by the entry key of a fee the same tool saved in the same batch (`toolEntryFee` in `rules.ts`); a flat fee of the entry's matter, else 422 `VALIDATION_INCLUDED_FEE_NOT_FOUND` (field `includedInRef`). A rate of 0 takes the standard rate (`standardRateOf`, shared with A3). A person's save may not send it (`VALIDATION_TRACKING_TOOLS_ONLY`). A retry answers the entry already saved.
- Sandbox: the same refusal for a BCID that is not a sample flat fee of the matter.
- openapi and tool-calls rewritten; no call number changed.
- Tests: three A3 cases in `flatFeeWork.test.ts`; five A4 cases in `toolEntries.test.ts`.

## Still open

- Stage A5 waits for decision D7 (docs/26 section 7); A6 after it.
- Carried: migration 171 before API 144; not deployed.
