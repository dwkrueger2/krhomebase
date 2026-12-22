# Outstanding Task List: Repository Patch 169

<small>Version 1.1</small><br>
<small>Updated Dec 21, 2026 11:16pm</small>

**Track:** Repository  **Version:** 1.2.0  **Patch:** 169  **Patch date:** 12-21
**Previous list:** `Outstanding Task List_Patch168_12_21.md`
**Same change set:** API patch 141, web patch 709, migration 169.
**Asked for:** the requester, Dec 21, 2026: "go ahead and bring stage A to go ahead and implement that." (stage A1 of `docs/26_Flat_Fee_Work_Plan.md`), and in the same turn: "separate the financial reporting sections of document 26 ... so that the financial reporting sits in its own document. And flat fee work will be in this and in 26."

## Completed by this patch

- `docs/26_Flat_Fee_Work_And_Financial_Reports_Plan.md` is split in two:
  - `docs/26_Flat_Fee_Work_Plan.md` (version 1.2): Flat Fee Work only, stages A1 to A6. Its decisions are now section 7 (they were section 13), and stage A1 is marked built.
  - `docs/27_Financial_Reports_Plan.md` (version 1.0): the fourteen reports, their shared rules, the dense usability guidelines, tests and stages R0 to R7. Its decisions are section 9.
- Root `AGENTS.md` 2.88: Important Documentation names docs/26 and docs/27 as two lines.
- Migration 169 (`docs/Schema_9.0/migrations/Migration_Patch169_12_21_flat_fee_work.sql`): `time_entry.included_in_entry_id` (the flat fee a Flat Fee Work entry is included in) and its index `idx_time_entry_included_in`. It records itself in `kr_schema_migration` first. Checked read-only on the live database: no entry is marked included yet.
- `docs/Schema_9.0/table_time_entry.html` lists the new column, its key and its index.
- `pnpm deploy:check-tools` (read-only) with migrations 166 and 169 waiting: SAFE, no tool would stop.
- The decisions D1 to D6 of `docs/26` section 7 are taken as recommended (the requester's "go ahead"); the requester has not answered them one by one, and each can still be changed.

## Not done

- Migrations 166 and 169 were applied by the requester on Dec 21, 2026, and checked read-only: both rows are in `kr_schema_migration`, along with the column, the index and no foreign-key problems. The API of patch 141 and the web of patch 709 are not deployed yet.
- The Schema 9.0 export (`schema_d1_v9_0.sql`, `live_schema.json`, `schema_full.html`) is regenerated from the live database after the migrations are applied. It also still lacks migration 154's `time_entry.workstream_activity_id`.
- Patch 168's task list says "the decisions of docs/26 section 13"; that is now section 7 of `docs/26_Flat_Fee_Work_Plan.md`.
- Stages A2 to A6 of docs/26, and every stage of docs/27, are not started.
- Carried from patch 168: `docs/02_AGENTS_Review.md` keeps the old header history; the GPT checkout gets the new guides only after it merges.
