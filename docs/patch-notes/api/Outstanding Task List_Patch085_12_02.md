# Outstanding Task List: API Patch 85

<small>Version 1.0</small><br>
<small>Updated Dec 2, 2026 8:59pm</small>

**Track:** API (`apps/api/package.json`)
**Version:** 1.2.0  **Patch:** 85  **Patch date:** 12-02
**Previous list:** `Outstanding Task List_Patch084_12_02.md`
**Same change set:** Web patch 634. Branch `impeccable-11-09`. No migration.

## Completed by this patch

- A client's task made without an entry gets a WorkStream entry of its own, in the same save.
- A task without an entry that is given a client gets one too.
- A task on a lead's entry answers the lead's id, code and name.

### Checks

- `pnpm check` passed. Tests cover the new entry, its audit row, the `.0` matter, a client without one, a firm task given a client, a tool without `workstream:write`, and a taken entry id.

## Known limits

- The entry's note is the task's description when the task is made; changing the description later does not change the note.
- A task whose entry was deleted gets a new one only when its client changes.

## Later

- A task for a lead can be made only on one of the lead's WorkStream entries (no lead in New task).
