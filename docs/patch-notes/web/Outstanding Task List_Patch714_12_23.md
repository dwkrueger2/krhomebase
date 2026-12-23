# Outstanding Task List: Web Patch 714

<small>Version 1.0</small><br>
<small>Updated Dec 23, 2026 12:13am</small>

**Track:** Web  **Version:** 1.1.5  **Patch:** 714  **Patch date:** 12-23
**Previous list:** `Outstanding Task List_Patch713_12_22.md`
**Same change set:** repository patch 172 and API patch 145 (needs API 145).
**Asked for:** the requester, Dec 22, 2026: "see the side chat for work completed and the current implementation plan and continue on with A3-A6. Try and get as much done without approval as possible but do ask questions if something is unclear."

## Completed by this patch

- Time & Fees toolbar: **Move under a fee** (`time-fee-move-under-fee`; writers only, off while the client has no flat fee) opens `MoveUnderFeeDialog`: the fee (suggested from the `[Flat fee: X]` tags, else the newest), the fee matter's open Time entries with hours, those naming the fee ticked first ("Named" chip), Select all, Clear, the hours ticked, and **Move N under the fee** in Signal Orange (unsaved changes: "Leave without saving?", `krId="MoveUnderFeeLeave"`).
- Each flat fee's row ends with **+ Work** (`time-fee-add-work`; writers only), opening the entry dialog as Flat Fee Work under that fee.
- Rules in `features/billing/flatFeeWork.ts` (`entryNamesFee`, `moveCandidates`, `suggestedFee`); the call `moveUnderFee` in `api.client.ts`.
- Tests: seven cases in `flatFeeWork.test.tsx`.

## Still open

- **Help tour (web AGENTS, Help tours rule 1):** does Move under a fee get a tour? No tour covers Time & Fees today; the entry dialog's `billing-time-entry` tour does not teach + Work.
- Not checked in the browser. Not deployed.
