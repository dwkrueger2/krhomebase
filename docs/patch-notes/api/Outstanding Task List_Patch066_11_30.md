# Outstanding Task List: API Patch 66

<small>Version 1.0</small><br>
<small>Updated Nov 30, 2026 10:55pm</small>

**Track:** API (`apps/api/package.json`)
**Version:** 1.2.0  **Patch:** 66  **Patch date:** 11-30
**Previous list:** `Outstanding Task List_Patch065_11_30.md`
**Same change set:** web patch 601 (`docs/patch-notes/web/Outstanding Task List_Patch601_11_30.md`). No migration.

## Completed by this patch

- **Built-in billing rate classes keep their names** (the requester, Nov 30, 2026).
  - `readBillingRateSchedule` (`packages/contracts/src/billingRates.ts`) gives each built-in class its built-in name, both when the settings row is read and when `PUT /v1/firm/billing-rates` saves (the route builds the saved list through it).
  - Only the rate and On change.
  - A name already changed in the live row reads as the built-in name again, and the next save stores it.
  - The `builtIn` field's description says so.
- Tests: `packages/contracts/src/billingRates.test.ts` expects the restored name.
- `openapi/openapi.json` rewritten. `apps/api/AGENTS.md` 1.68 (billing rate classes).

## Immediate (the requester)

- Deploy with web patch 601, API first: `pnpm.cmd deploy:hot`.
