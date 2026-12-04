# Outstanding Task List: API Patch 100

<small>Version 1.0</small><br>
<small>Updated Dec 4, 2026 9:39am</small>

**Track:** API  **Version:** 1.2.0  **Patch:** 100  **Patch date:** 12-04
**Previous list:** `Outstanding Task List_Patch099_12_03.md`
**Same change set:** repository 115, API 100, web 647. Migration 115.

## Completed by this patch

- Stage 6 of `docs/05_Outside_Tools.md`, section 4a (the requester, Dec 4, 2026): `platform/toolCallCheck.ts` decides each call (`decideToolCall`) and each opening (`decideToolOpening`) and acts on it (`actOnDecision`); `authGuard.ts` asks it before a call when the switch is on Stop plugins, and after the reply on Watch only.
- The list is read fresh in the menu health route and the token route, and kept per opener (`workspace_tool_open_list`). Lists are no longer read after every call.
- Stopping a tool: status disabled, `stopped_at`, `stopped_because`, its tokens deleted, a `workspace_tool_audit` row (`STOPPED_BY_KR_HOMEBASE`). Turning it back on clears the reason.
- Refused calls answer 403 `TOOL_FORBIDDEN` with reason `tool_stopped` or `tool_calls_not_read`; the health route returns `calls` with the state for the frame.
- `PUT /v1/tools/call-check` (super admin; 409 `TOOL_CALL_CHECK_NOT_READY` for Stop before migration 115); `GET /v1/tools/call-watch` also returns `mode` and `checkReady`.
- `features/tools/toolCallCheck.test.ts` (14 tests); `toolCallWatch.test.ts` updated (22 tests). `openapi.json` and `tool-calls.json` rewritten (no call number changed).

## Open

- A plugin opened before this deploy is judged by its last good list until it is opened again.
- Rows in `workspace_tool_open_list` are kept until the tool's registration is removed (one per person who opened it).
