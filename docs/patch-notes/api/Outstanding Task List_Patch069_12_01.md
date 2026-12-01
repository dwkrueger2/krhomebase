# Outstanding Task List: API Patch 69

<small>Version 1.0</small><br>
<small>Updated Dec 1, 2026 7:34am</small>

**Track:** API (`apps/api/package.json`)
**Version:** 1.2.0  **Patch:** 69  **Patch date:** 12-01
**Previous list:** `Outstanding Task List_Patch068_12_01.md`
**Same change set:** repository patch 84, the GPT usage database migration log. No route change.

## Completed by this patch

- `src/features/gpt/gpt.test.ts`:
  - It reads the GPT usage migrations from their new folder, `docs/Schema_GPT_Usage_1.1/migrations/` (GPT002 is `Migration_GPT002_12_01_usage_metadata.sql`).
  - A new group, "GPT usage migration log", has three tests: the log rows after GPT003; a second run of GPT003 or GPT002 fails and changes nothing; and the CHECK rules on `id` and `file_name`.
  - It also checks that the folder is numbered in order and that every migration from GPT004 on opens with its own plain `INSERT INTO kr_schema_migration`.

## Immediate (the requester)

- Commit with repository patch 84. The API itself has not changed, so it needs no deploy for this patch.
