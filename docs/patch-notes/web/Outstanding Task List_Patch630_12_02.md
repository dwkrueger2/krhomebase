# Outstanding Task List: Web Patch 630

<small>Version 1.0</small><br>
<small>Updated Dec 2, 2026 6:23pm</small>

**Track:** Web (`apps/web/package.json`)
**Version:** 1.1.5  **Patch:** 630  **Patch date:** 12-02
**Previous list:** `Outstanding Task List_Patch629_12_02.md`
**Same change set:** Repository patch 98 and API patch 82. Branch `impeccable-11-09`. Migration 098.

## Completed by this patch

- An entry's tasks hang under it on a thin line, changed in place: the feed, the client's WorkStream tab, the entry's full view, the task card (the other tasks of its entry). + Task adds one.
- Several tasks are written with an entry, in rows under the editor; drafts keep them. The Assignees menu is gone.
- Moving a task whose entry has other tasks, or taking its client away, asks first. Deleting an entry says its tasks stay.

### Checks

- `pnpm check` and `pnpm build:web`: see the final report. Headless Chrome with made-up records: the feed, adding, finishing, the rows, a draft kept, the client tab, the task card and its question.
- **Not tried** signed in, on real records, in a popped-out window, or sending an entry with its rows through the real API.

## Known limits

- A lead's WorkStream notes (Leads screen) do not show their tasks.
- The choices on a task line have no Undo; untick the box.

## Reviewed, waiting for the requester

- Whether the new Tasks and WorkStream screens get a help tour (tours are on hold).

## Later

- Entry Context's Insert uses the main window (`workstreamInsert.client.ts`).
- Stage 3 steps 3 and 4. Stage 4: review. Stage 5: FB-0021.
