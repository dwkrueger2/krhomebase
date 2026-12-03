# Outstanding Task List: Tool Kit Patch 12

<small>Version 1.0</small><br>
<small>Updated Dec 3, 2026 2:21pm</small>

**Track:** Tool kit  **Version:** 1.4.0  **Patch:** 12  **Patch date:** 12-03
**Previous list:** `Outstanding Task List_Patch011_12_03.md`
**Same change set:** repository 111, API 97, web 645, tool kit 12. No migration.

## Completed by this patch

- Kit 1.4.0, stage 2 of `docs/05_Outside_Tools.md`, section 4a (the requester, Dec 3, 2026): `calls` in `defineTool`, `callsDocument`, `TOOL_CALLS_PATH` (`/tool-calls.json`), `calls` in `connectToHost` and `createServerClient` (`CALL_NOT_LISTED`), the `krh-tool-calls` command, the `./calls` entry point, guide section 5.4, and the example tool's list.
- Tried as an outside developer would: the kit file installed in an empty project, the example built, and the command run on a good list, a raised number, wrong names, a missing file and no file. TypeScript and `defineTool` refused a wrong number.

## Not released

- The zip is built in the dist folder to check it. It is not in R2 and not in the SDK clone. Until it is uploaded it may be built again; after that, never.

## Open

- Stage 3 tries the kit in real tools before the release.
- An automatic test that runs each released kit against the current KR Homebase page.
