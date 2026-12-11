# Outstanding Task List: API Patch 135

<small>Version 1.0</small><br>
<small>Updated Dec 10, 2026 10:45pm</small>

**Track:** API  **Version:** 1.2.0  **Patch:** 135  **Patch date:** 12-10
**Previous list:** `Outstanding Task List_Patch134_12_10.md`
**Same change set:** repository patch 159 (migration 159, the `krhomebase-ai-connector` Worker, which reports this track) and web patch 701.
**Asked for:** see repository list 159; plan `docs/24_AI_Connector_Plan.md`.

## Completed by this patch

- `src/features/ai-connector/` (`queries.ts`, `rules.ts`, `routes.ts`, `aiConnector.test.ts` with 16 tests), registered in `src/app.ts`: the five key routes (staff; a super admin sees and revokes everyone's) and the three connector routes (public, checked in the handler: the `ai-connector` gateway mark, the key, an active staff owner signed in now), limits of 20 an hour and 100 a day per key, the runaway stop after 30 refused calls, and the wipe with its report.
- WorkStream: every read joins `ai_connector_entry` and answers `aiKey`; `createActivity` takes the key link and writes it in the entry's batch (`AiRequestKeyUsedError` on a repeated request key).
- `test/fakes.ts` applies migration 159 with `fullSchema`; `test/contract.test.ts` gives a public write route the test database (the write gate needs it).
- `pnpm openapi` and `pnpm tool-calls` run: no call open to tools changed meaning (the optional `aiKey` field and the two tables only; call numbers unchanged).
- `apps/api/AGENTS.md` 2.29 ("AI connector").

## Not done

- See repository list 159. Migration 159 goes before this API: every WorkStream read joins the new table.
