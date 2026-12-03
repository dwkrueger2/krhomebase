# Outstanding Task List: API Patch 91

<small>Version 1.0</small><br>
<small>Updated Dec 3, 2026 1:26am</small>

**Track:** API (the sandbox reports it too)  **Version:** 1.2.0  **Patch:** 91  **Patch date:** 12-03
**Previous list:** `Outstanding Task List_Patch090_12_03.md`
**Same change set:** repository patch 103.

## Completed by this patch

- `toolTimeEntryProblem` takes a tool's Time entry with 0 hours and 0 amount when it is Not Billable. Tests in `toolEntries.test.ts` and the sandbox.

## Immediate (the requester)

- `pnpm.cmd deploy:hot`, then `pnpm.cmd deploy:sandbox`.
