# Outstanding Task List: API Patch 131

<small>Version 1.0</small><br>
<small>Updated Dec 9, 2026 8:09pm</small>

**Track:** API  **Version:** 1.2.0  **Patch:** 131  **Patch date:** 12-09
**Previous list:** `Outstanding Task List_Patch130_12_09.md`
**Same change set:** web patch 697 and repository patch 154. **Needs migration 154 first.**
**Asked for:** see repository list 154 (B002 and B003).

## Completed by this patch

- Billing (`queries.ts`, `rules.ts`, `routes.ts`): `POST` and `PATCH .../time-entries` take `wsid` (`entryLink`: the client's own entry, else 422 `VALIDATION_WORKSTREAM_ENTRY_NOT_FOUND`; left out on `PATCH` keeps the link, null removes it); an outside tool may not send it (422 `VALIDATION_TOOL_ENTRY_REFUSED`). Linking adds the WIP type and the last link going takes it off, with `LINK_TIME_ENTRY` and `UNLINK_TIME_ENTRY` audit rows (resource `workstream`) in the same batch; a delete or move does the same. The record's entries carry `wsid`.
- `GET /v1/billing/wip` (staff with billing read; closed to tools): the entries made, grouped by Central Time day, staff member and client.
- WorkStream (`queries.ts`, `rules.ts`, `routes.ts`): every entry carries `timeEntries`; left out for an outside tool without `billing:read` (`withoutTimeEntries`).
- Tests in `billing.test.ts`; the test database applies migration 154 (`test/fakes.ts`).
- `openapi.json` and `tool-calls.json` rewritten (new optional fields; call numbers unchanged).
- `apps/api/AGENTS.md` 2.25.

## Not done

- See repository list 154.
