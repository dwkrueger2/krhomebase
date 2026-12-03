# Outstanding Task List: Repository Patch 108

<small>Version 1.0</small><br>
<small>Updated Dec 3, 2026 7:46am</small>

**Track:** Repository  **Version:** 1.2.0  **Patch:** 108  **Patch date:** 12-03
**Previous list:** `Outstanding Task List_Patch107_12_03.md`
**Same change set:** repository 108, API 94, web 643, tool kit 10 (guide only), Bulk Billing Entry tool 6. No migration.

## Completed by this patch (the requester, Dec 3, 2026)

- A tool may save a no-charge entry (0 hours, 0.00) as **Delay Bill**, so it waits for the client's invoice at $0.00. Before, only Not Billable was accepted.
- The tools are listed under a **Tools** heading in the left menu.
- The screens say **Plugins** in place of "Outside Tools".
- The tool sandbox's page has a browser tab icon.

## Immediate (the requester), in this order

1. Commit.
2. `pnpm.cmd deploy:sandbox`.
3. `pnpm.cmd deploy:hot` (API and web). The tool's live copy goes after it.
4. In the tool's folder: `deploy:sandbox`, then `deploy:live`.
5. Download file 01 again and give the GPT the new one.

## Carried from patch 107

- The SDK clone commit, the two R2 uploads for 1.3.1, the IT Overview decision.
