# Outstanding Task List: Repository Patch 101

<small>Version 1.0</small><br>
<small>Updated Dec 3, 2026 1:02am</small>

**Track:** Repository (root `package.json`)
**Version:** 1.2.0  **Patch:** 101  **Patch date:** 12-03
**Previous list:** `Outstanding Task List_Patch100_12_03.md`
**Same change set:** API patch 90, web patch 639, tool kit patch 8 (kit 1.3.0), Feedback Viewer README (its registration sheet). No migration.

## Completed by this patch

- `billing:write` for outside tools, with the existing single routes (the requester, Dec 3, 2026): tracked entries, strict checks, own deletes, history. `docs/05_Outside_Tools.md`, "Time entries written by tools".
- `environment` in the tool context; WorkStream comments readable by tools.
- Kit 1.3.0, released into `D:\Repos\krhomebase-sdk` (nothing committed there).
- `standalone-sdk-tools/bulk-billing-entry` (its own version track, patch 1).

## Immediate (the requester), in this order

1. Commit this checkout.
2. `pnpm.cmd deploy:hot` (API 90 and web 639). No migration.
3. `pnpm.cmd deploy:sandbox`.
4. Commit and push the SDK clone (only the kit files; `hello-krhomebase` has other, earlier work in it).
5. The two R2 uploads (below).
6. Deploy the tool's sandbox copy, register it, make its sandbox secret, try it.
7. Deploy the tool's live copy and register it.

```powershell
Set-Location "D:\Repos\krhomebase"
pnpm.cmd exec wrangler r2 object put "krhomebase-media-dev/tool-sdk/krhomebase-sdk-1.3.0.zip" --file "D:\Repos\krhomebase\dist\tool-sdk\krhomebase-sdk-1.3.0.zip" --content-type "application/zip" --remote --config "apps/api/kr-api-wrangler.jsonc"
pnpm.cmd exec wrangler r2 object put "krhomebase-media-dev/tool-sdk/latest.json" --file "D:\Repos\krhomebase\dist\tool-sdk\tool-sdk\latest.json" --content-type "application/json" --remote --config "apps/api/kr-api-wrangler.jsonc"
```

## Checked

- `pnpm check` passed: type check and 2,731 tests.
- The released kit installs and imports in an empty project. No email address in the release.
- The billing link in a new tab (web) was not opened in a browser: `pnpm dev` uses live data.

## Later

- Kit gaps still open: `docs/13_Tool_Kit_Shortcomings_Hello_KRH.md`.
- Hello KRH is still on kit 1.2.0; move it in a session started in the SDK clone.
- Kit 1.2.0's zip in the clone still holds three staff emails. Removing the old zip is the requester's decision.
