# Outstanding Task List: Repository Patch 112

<small>Version 1.0</small><br>
<small>Updated Dec 3, 2026 3:17pm</small>

**Track:** Repository  **Version:** 1.2.0  **Patch:** 112  **Patch date:** 12-03
**Previous list:** `Outstanding Task List_Patch111_12_03.md`
**Same change set:** repository 112, Bulk Billing Entry tool 7. No API, web or kit change. No migration.

## Completed by this patch

- Stage 3 of `docs/05_Outside_Tools.md`, section 4a: the Feedback Viewer (1.8.1) lists its 5 calls and serves them at `/tool-calls.json`. Its tests compare the list with the code. Bulk Billing Entry's list: its own task list, patch 7.
- Every call the two tools really made on live data (read from `workspace_tool_audit`) is on their lists.
- Kit 1.4.0 needed no change to be used in them.

## Immediate (the requester)

1. Commit and push this checkout.
2. Release kit 1.4.0 (the SDK clone and the R2 upload). Never rebuild it after that.
3. Deploy Bulk Billing Entry (sandbox, then live) and the Feedback Viewer.

## Open

- **Hello KRH's list**, in a session in the SDK clone. Its code calls: GET /v1/tools/context, GET /v1/contacts, GET /v1/clients, GET /v1/clients/{clientId}/matters, GET /v1/tasks, POST /v1/tasks, POST /v1/tasks/{taskId}/notes, and on its server GET /v1/tools/permitted-users. Its session checks this against the code.
- **Chat Scraper Tool:** a newer kit and a list before it is turned on.
- Stages 4 to 6.
- The IT Overview: adding the two Bulk Billing Workers (an app change with a deploy).
- `docs/patch-notes/README.md`, "Current lists", still names the lists of Nov 21, 2026.
