# Outstanding Task List: API Patch 99

<small>Version 1.0</small><br>
<small>Updated Dec 3, 2026 9:20pm</small>

**Track:** API  **Version:** 1.2.0  **Patch:** 99  **Patch date:** 12-03
**Previous list:** `Outstanding Task List_Patch098_12_03.md`
**Same change set:** repository 114, API 99, web 646. Migration 114.

## Completed by this patch

- Watching, stage 5 of `docs/05_Outside_Tools.md`, section 4a (the requester, Dec 3, 2026): `platform/toolCallList.ts` reads a tool's list, `platform/toolCallWatch.ts` judges and records it, and `authGuard.ts` calls it after each tool call. Nothing is refused.
- The last good list of each tool is kept in `workspace_tool_call_list`, and judged while the list cannot be read (the requester, Dec 3, 2026).
- `GET /v1/tools/call-watch` (super admin; closed to tools).
- The check before a deploy reads a tool's list with the same code.
- `features/tools/toolCallWatch.test.ts` (22 tests).

## Open

- Stage 6: refuse, with the same rule. Still to decide: a tool whose list was never read, and whether a kept list gets too old.
- Rows in `workspace_tool_watch` are kept until the tool's registration is removed.
