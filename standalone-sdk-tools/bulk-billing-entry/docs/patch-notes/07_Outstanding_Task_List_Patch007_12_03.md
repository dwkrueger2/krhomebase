# Outstanding Task List: Bulk Billing Entry Patch 7

<small>Version 1.0</small><br>
<small>Updated Dec 3, 2026 3:17pm</small>

**Version:** 1.0.0  **Patch:** 7  **Patch date:** 12-03
**Previous list:** `06_Outstanding_Task_List_Patch006_12_03.md`
**Same change set:** repository 112, Bulk Billing Entry tool 7. No migration.

## Completed by this patch

- Tool kit 1.4.0 (was 1.3.0). The tool lists its 7 KR Homebase calls (`CALLS` in `src/tool.ts`), serves them at `/tool-calls.json`, and the kit refuses any other call before it is sent.
- Checked: the type check, the sandbox build, the calls the code makes, the served list, and `krh-tool-calls`. Not opened in KR Homebase yet.

## Next (the requester)

1. `pnpm.cmd run deploy:sandbox`. Open it in the sandbox and run one practice file.
2. `pnpm.cmd run deploy:live`. Open it in KR Homebase and look at the History tab.
