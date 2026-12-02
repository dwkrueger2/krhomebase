# Outstanding Task List: Web Patch 627

<small>Version 1.0</small><br>
<small>Updated Dec 2, 2026 4:01pm</small>

**Track:** Web (`apps/web/package.json`)
**Version:** 1.1.5  **Patch:** 627  **Patch date:** 12-02
**Previous list:** `Outstanding Task List_Patch626_12_02.md`
**Same change set:** web patches 625 and 626 (not committed before this one). Branch `impeccable-11-09`. No API change, no migration.

## Completed by this patch

- **Tasks list:** the # column is gone.
- **Task card:** a click on the WorkStream entry's title or text edits the entry right there. Save or Cancel returns to the short box.
- **Pop-out windows:** Bold, Italic, Underline, Link, the tags and the date pop-up of the WorkStream editor work in a pop-out window (they did nothing there before).

### Checks

- `pnpm check`: see the final report. Headless Chrome with made-up records: edit, Stay, Save, the new text in the box, and Bold and tags inside a popped-out window.
- **Not tried** signed in or on real records.

## Reviewed, waiting for the requester

- Replace `TaskEditDialog` with fields in the panel: possible for every field, and for New task.
- Rename `CodePanel`: it shows eight kinds of record from many screens, so `RecordPanel` fits better than `TaskDetailPanel`.

## Later

- Entry Context's Insert uses the main window (`workstreamInsert.client.ts`), so it does not work in a popped-out Workstream screen.
- Stage 3: tasks and WorkStream joined. Stage 4: review. Stage 5: FB-0021.
