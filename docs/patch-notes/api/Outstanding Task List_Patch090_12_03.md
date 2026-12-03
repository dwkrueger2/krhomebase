# Outstanding Task List: API Patch 90

<small>Version 1.0</small><br>
<small>Updated Dec 3, 2026 1:02am</small>

**Track:** API (`apps/api/package.json`; the sandbox reports it too)
**Version:** 1.2.0  **Patch:** 90  **Patch date:** 12-03
**Previous list:** `Outstanding Task List_Patch089_12_03.md`
**Same change set:** repository patch 101 (`docs/patch-notes/repository/Outstanding Task List_Patch101_12_03.md`), API patch 90, web patch 639, tool kit patch 8 (kit 1.3.0). Branch `impeccable-11-09`.

## Completed by this patch

- Time entry create and delete opened to tools (`billing:write`, frame only) with tracking, strict checks and own deletes; new `GET /v1/billing/time-entry-batches` and `/{batchId}`. Contract `packages/contracts/src/toolBilling.ts`; tests `billing/toolEntries.test.ts`. The create reply also carries `bcid`, `created` and `batchId`.
- `environment` in `GET /v1/tools/context`; `GET /v1/workstream/{wsid}/comments` open with `workstream:read`.
- Sandbox: the same routes with sample data; `[sandbox fail]`.
- `openapi/openapi.json` rewritten: 64 routes open to tools.

## Immediate (the requester)

- `pnpm.cmd deploy:hot`, then `pnpm.cmd deploy:sandbox`. No migration.
