# Outstanding Task List: API Patch 94

<small>Version 1.0</small><br>
<small>Updated Dec 3, 2026 7:46am</small>

**Track:** API  **Version:** 1.2.0  **Patch:** 94  **Patch date:** 12-03
**Previous list:** `Outstanding Task List_Patch093_12_03.md`
**Same change set:** repository 108, API 94, web 643, tool kit 10 (guide only), Bulk Billing Entry tool 6. No migration.

## Completed by this patch

- `toolTimeEntryProblem`: a `Time` entry of 0 hours and 0.00 may be Delay Bill or Not Billable (`TOOL_ZERO_HOUR_STATUSES`). Bill Next Invoice is still refused. No route or schema changed.
- Tool sandbox: the same rule, and a tab icon on its page (`TAB_ICON`).

## Immediate (the requester)

- Deploy the sandbox and the API before the Bulk Billing Entry live copy.
