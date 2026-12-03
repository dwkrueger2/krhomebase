# Outstanding Task List: Repository Patch 105

<small>Version 1.0</small><br>
<small>Updated Dec 3, 2026 1:45am</small>

**Track:** Repository  **Version:** 1.2.0  **Patch:** 105  **Patch date:** 12-03
**Previous list:** `Outstanding Task List_Patch104_12_03.md`
**Same change set:** repository 105, API 93, web 642. Migration 105. No kit change.

## Completed by this patch

- **Show Tool**, a checkbox when an outside tool is registered or changed (the requester, Dec 3, 2026). Unticked, the tool is in nobody's menu. It is not switched off; Status is the off switch.

## Immediate (the requester), in this order

1. Commit (with patches 103 and 104, if they are not committed yet).
2. Apply `Migration_Patch105_12_03_tool_show_in_menu.sql` and check it. It goes before the API.
3. `pnpm.cmd deploy:sandbox` (from patch 104; before the web app).
4. `pnpm.cmd deploy:hot`.
5. Outside Tools: untick Show Tool on each test tool.

## Carried from patch 104

- The SDK clone commit, the two R2 uploads for 1.3.1, the tool's deploys, the live registration, the IT Overview decision.
