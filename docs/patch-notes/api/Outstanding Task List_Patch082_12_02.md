# Outstanding Task List: API Patch 82

<small>Version 1.0</small><br>
<small>Updated Dec 2, 2026 6:23pm</small>

**Track:** API (`apps/api/package.json`)
**Version:** 1.2.0  **Patch:** 82  **Patch date:** 12-02
**Previous list:** `Outstanding Task List_Patch081_12_02.md`
**Same change set:** Repository patch 98 and web patch 630. Branch `impeccable-11-09`. Migration 098.

## Completed by this patch

- A task belongs to its WorkStream entry by a real link; an entry may have several tasks (`apps/api/AGENTS.md`, "A task's WorkStream entry").
- `POST /v1/tasks` takes `workstreamWsid`; an entry's create and change bodies take `tasks`; replies carry `entry` and `tasks`. New refusals: `TASK_ENTRY_NOT_FOUND`, `TASK_ENTRY_CLIENT_DIFFERS`, `TASK_ENTRY_NOT_ALLOWED`, `TASK_GENERAL_MATTER_MISSING`.
- A task made with an entry no longer names it in its description (the link does).

### Checks

- `pnpm check`: see the final report. Tests cover several tasks, moving, leaving, renaming, lead entries, deleting and outside tools.

## Later

- The conversation (step 4) reads `task_note` and entry comments together.
