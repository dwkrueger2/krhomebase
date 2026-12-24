# Outstanding Task List: API Patch 149

<small>Version 1.0</small><br>
<small>Updated Dec 23, 2026 6:01pm</small>

**Track:** API  **Version:** 1.2.0  **Patch:** 149  **Patch date:** 12-23
**Previous list:** `Outstanding Task List_Patch148_12_23.md`
**Same change set:** repository patch 178, web patch 718, tool kit 1.5.0 patch 15. No migration.
**Asked for:** the requester, Dec 23, 2026: "let's put toolkit version in that compatibility. Let's make that a requirement".

## Completed by this patch

- `src/platform/toolHealth.ts`: `checkToolHealth` requires `meta.compatibility.toolKit` (a version, `toolKitOf`); without it the answer fails with `TOOL_KIT_MISSING`. The result carries `toolKit` (contracts `ToolHealthData.toolKit`, optional), remembered with the version for 60 seconds. `openapi.json` rewritten; call numbers unchanged (the health routes are not open to tools).
- `scripts/deployToolCheck.ts` and `check-tools-before-deploy.ts`: each active tool's health route is read too. No kit version: the tool would stop. An older kit than this folder's: a note. Not read: not sure.
- `scripts/dependents.ts` and `check-dependents.ts` (root `pnpm deploy:check-dependents`): the dependency tree check (repository patch 178).
- Tests: `toolHealthAndIcons.test.ts`, `toolCallCheck.test.ts`, `test/deployToolCheck.test.ts`, `test/dependents.test.ts`, `it.test.ts` (the tree against the catalog).

## Not done

- Deploy only after the bulk billing entry tool (patch 13) and the Feedback Viewer are live on kit 1.5.0 (repository patch 178, "Deploy order"). `pnpm deploy:check-tools` says so if not.
