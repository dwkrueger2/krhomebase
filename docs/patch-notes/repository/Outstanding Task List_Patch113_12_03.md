# Outstanding Task List: Repository Patch 113

<small>Version 1.0</small><br>
<small>Updated Dec 3, 2026 5:08pm</small>

**Track:** Repository  **Version:** 1.2.0  **Patch:** 113  **Patch date:** 12-03
**Previous list:** `Outstanding Task List_Patch112_12_03.md`
**Same change set:** repository 113, API 98. No migration.

## Completed by this patch

- `scripts/Deploy-Krhomebase.ps1` runs the tool check before it uploads the API. Hot refuses when tools would stop; warn asks for `STOP TOOLS`; not sure stops, unless `-DeployUnchecked`.
- `pnpm deploy:check-tools` (new). `pnpm deploy:api` now runs the same script (`-Mode hot -Only api`), so it cannot skip the check.
- The words "(with uncommitted changes)" in a deploy message are never cut off any more; the check reads them.
- `docs/04_Deployed_Architecture.md`: today's deploys of both tools (Bulk Billing Entry patch 7, Feedback Viewer 1.8.1), read from Cloudflare.
- Tried: the real check on the live data (safe); made-up changes against the two real tools and the live table structure (the right tool was named each time); each of the nine outcomes of the deploy step, without deploying.

## Immediate (the requester)

1. Commit and push this checkout. Nothing needs to be deployed for the check to work.

## Open

- A real deploy through the new step has not been made yet.
- Stages 5 and 6 of `docs/05_Outside_Tools.md`, section 4a.
- Kit 1.4.0: R2 still offered 1.3.2 when last read (Dec 3, 2026).
- The IT Overview: adding the two Bulk Billing Workers (an app change with a deploy).
- `docs/patch-notes/README.md`, "Current lists", still names the lists of Nov 21, 2026.
