# Outstanding Task List: Repository Patch 115

<small>Version 1.0</small><br>
<small>Updated Dec 4, 2026 9:39am</small>

**Track:** Repository  **Version:** 1.2.0  **Patch:** 115  **Patch date:** 12-04
**Previous list:** `Outstanding Task List_Patch114_12_03.md`
**Same change set:** repository 115, API 100, web 647. Migration 115.

## Completed by this patch

- Stage 6 of the plan that keeps outside tools safe (`docs/05_Outside_Tools.md`, section 4a; the requester, Dec 4, 2026): a tool's list is read when a person opens it and kept as that person's list; a call that fails is checked once more against a fresh list; then the tool is stopped (a super admin turns it back on) or paused (until its list can be read). API 100, web 647.
- The firm-wide switch **Watch only / Stop plugins** on the Plugins screen. It goes live as Watch only.
- Migration 115 (`workspace_tool_open_list`, `workspace_tool.stopped_at`, `stopped_because`), written and tested here, not applied.
- Stage 5 marked live (migration 114 applied and deployed Dec 3, 2026).
- The tool kit is unchanged (1.4.0): no kit change is needed.

## Immediate (the requester)

1. Commit and push this checkout.
2. Apply migration 115 and verify it.
3. Deploy the API and web.
4. Open Bulk Billing Entry and KRH FB Viewer once each, then press **Calls** on the Plugins screen.
5. When the badges show `calls ok`, set "Plugin calls" to **Stop plugins**.

## Open

- Stage 5's watching has not been seen working on live data yet (no plugin was used after the Dec 3 deploy).
- Hello KRH and Chat Scraper have no list of calls yet: with Stop plugins on, both are turned off now, and either one would be stopped at its first call if turned on.
- Kit 1.4.0: the zip and `latest.json` are not uploaded to R2 yet.
- The IT Overview: adding the two Bulk Billing Workers.
- `docs/patch-notes/README.md`, "Current lists", still names the lists of Nov 21, 2026.
