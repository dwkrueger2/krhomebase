# Outstanding Task List: Repository Patch 114

<small>Version 1.0</small><br>
<small>Updated Dec 3, 2026 9:20pm</small>

**Track:** Repository  **Version:** 1.2.0  **Patch:** 114  **Patch date:** 12-03
**Previous list:** `Outstanding Task List_Patch113_12_03.md`
**Same change set:** repository 114, API 99, web 646. Migration 114.

## Completed by this patch

- Stage 5 of the plan that keeps outside tools safe: KR Homebase records which tools it would stop, and stops none (API 99, web 646).
- Migration 114 (`workspace_tool_watch`, `workspace_tool_call_list`), written and tested here, not applied. `pnpm deploy:check-tools` with it waiting: SAFE.
- Tried on the live Feedback Viewer's real list (read only): fine now; with one made-up changed call, that call was named.

## Immediate (the requester)

1. Commit and push this checkout.
2. Apply migration 114.
3. Deploy the API and web.

## Open

- A real deploy through the tool check (repository patch 113) has not been made yet; this one will be the first.
- Stage 6 of `docs/05_Outside_Tools.md`, section 4a.
- Kit 1.4.0: R2 still offered 1.3.2 when last read (Dec 3, 2026).
- The IT Overview: adding the two Bulk Billing Workers (an app change with a deploy).
- `docs/patch-notes/README.md`, "Current lists", still names the lists of Nov 21, 2026.
