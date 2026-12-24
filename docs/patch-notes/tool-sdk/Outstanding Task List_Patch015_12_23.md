# Outstanding Task List: Tool Kit Patch 15

<small>Version 1.0</small><br>
<small>Updated Dec 23, 2026 6:01pm</small>

**Track:** Tool kit  **Version:** 1.5.0  **Patch:** 15  **Patch date:** 12-23
**Previous list:** `Outstanding Task List_Patch014_12_23.md`
**Same change set:** repository patch 178, API patch 149, web patch 718. No migration.
**Asked for:** the requester, Dec 23, 2026: "let's put toolkit version in that compatibility. Let's make that a requirement, which means now the SDK needs another deployment".

## Completed by this patch

- `healthDocument(tool, meta?)` writes `meta.compatibility.toolKit` (`TOOL_SDK_VERSION`), with the tool's own facts beside it; a tool's own `compatibility` never replaces the kit's. `ToolHealthDocument.meta` (`ToolHealthMeta`) is required.
- Version 1.5.0 (`package.json`, `src/version.ts`), `tool-calls.json` rewritten (`pnpm tool-calls`; numbers unchanged), the example's health file, kit file name and `tool-calls.json`.
- README 3.1 (section 5.3 and the routes table), CHANGELOG 2.2 (1.5.0, action needed).
- Tests: `defineTool.test.ts`, `example.test.ts`. `pnpm pack:tool-sdk` built `dist/tool-sdk/krhomebase-tool-sdk-1.5.0.tgz` (the bulk billing tool's vendor copy).

## Still open

- **Release kit 1.5.0:** `pnpm release:tool-sdk` and the two R2 uploads it prints, before API patch 149 goes live. Then, if you choose, `-PublishTo D:\Repos\krhomebase-sdk`, and commit and push the clone.
