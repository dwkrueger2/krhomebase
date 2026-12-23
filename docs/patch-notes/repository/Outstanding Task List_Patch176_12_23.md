# Outstanding Task List: Repository Patch 176

<small>Version 1.0</small><br>
<small>Updated Dec 23, 2026 11:20am</small>

**Track:** Repository  **Version:** 1.2.0  **Patch:** 176  **Patch date:** 12-23
**Previous list:** `Outstanding Task List_Patch175_12_23.md`
**Same change set:** web 717, tool kit 1.4.2 patch 14. No migration, no API change.
**Asked for:** the requester, Dec 23, 2026, after uploading kit 1.4.1 to R2: "Write section 6.1 now and ship it as kit 1.4.2 and make sure the kit is updated instructions current to the current build."

## Completed by this patch

- Kit 1.4.1 is released (uploaded Dec 23, 2026). Kit 1.4.2 (its own list, patch 14): the developer guide's section 6.1 and section 8 match what the API and the sandbox accept for a tool's time entries (Flat Fee Work and covered costs with `includedInRef`, Expense Recovery, the billing record at call 2).
- The Feedback Viewer's `public/tool-calls.json` names kit 1.4.2 (its test compares it with the kit).

## Still open

- **Release kit 1.4.2:** `pnpm release:tool-sdk`, then the two R2 uploads it prints (the 1.4.2 zip and `tool-sdk/latest.json`). Then, if you choose, `pnpm release:tool-sdk -PublishTo D:\Repos\krhomebase-sdk` to fill the SDK clone (never done for 1.4.1 either), and commit and push the clone.
- Carried from patch 175: deploy in order (migration 174 if not applied; the bulk billing entry tool's `deploy:sandbox` and `deploy:live`; then `pnpm deploy:hotDelay3`), unless done. Optional: `pnpm deploy:feedback-viewer`.
- Record the narration again (`pnpm narrations:record`), carried.
