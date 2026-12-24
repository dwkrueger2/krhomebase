# Outstanding Task List: Web Patch 718

<small>Version 1.0</small><br>
<small>Updated Dec 23, 2026 6:01pm</small>

**Track:** Web  **Version:** 1.1.5  **Patch:** 718  **Patch date:** 12-23
**Previous list:** `Outstanding Task List_Patch717_12_23.md`
**Same change set:** repository patch 178, API patch 149, tool kit 1.5.0 patch 15. No migration.
**Asked for:** the requester, Dec 23, 2026: "let's put toolkit version in that compatibility. Let's make that a requirement".

## Completed by this patch

- Plugins shows the tool kit a plugin was built with: **Check health** reads "Answers, version 1.0.0, tool kit 1.5.0" (`ToolRegistrationForm.client.tsx`), and **Details** has a Tool kit row (`ToolHealthDetailDialog.client.tsx`). Styling: existing `STYLES` entries only, no new class.
- The kit version shown on Plugins (`TOOL_SDK_VERSION`) is now 1.5.0.

## Not done

- Not checked in the browser: the Details dialog needs a registered tool on kit 1.5.0, which exists only after the tool deploys.
