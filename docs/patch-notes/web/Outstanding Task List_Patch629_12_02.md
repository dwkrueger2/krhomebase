# Outstanding Task List: Web Patch 629

<small>Version 1.0</small><br>
<small>Updated Dec 2, 2026 5:31pm</small>

**Track:** Web (`apps/web/package.json`)
**Version:** 1.1.5  **Patch:** 629  **Patch date:** 12-02
**Previous list:** `Outstanding Task List_Patch628_12_02.md`
**Same change set:** web only. No migration, no API change. Branch `impeccable-11-09`.

## Completed by this patch

- **The task dialog is gone** (`TaskEditDialog` deleted). A task is changed on its card: choices save at once; typed text, and the client with its matter, wait for Save Changes. Leaving asks "Leave without saving?".
- **New task** opens in the panel (`TaskCreateCard`): the cursor is in the title, Enter creates it, and the panel then shows it. Nothing is saved before that.
- **`CodePanel` is now `RecordPanel`** (`data-kr-id="RecordPanel"`; `registerRecordPanelSlot`, `record-panel-*` markers).
- **Sign-in page after a hot deploy:** it loads itself again when a new version is live. An old signed-in page whose session has ended goes to the sign-in page, unless something is not saved.

### Checks

- `pnpm check` and `pnpm build:web`: see the final report. Headless Chrome with made-up tasks: every field, refused saves, Escape, Cancel, the questions before leaving, New task, phone width; the sign-in page with a pretend new version (loads again once, keeps its message).
- **Not tried** signed in, on real records, or through a real deploy. The card in a popped-out window was not tried again.

## Known limits

- A choice refused after the card was closed is put back without a message (it is logged).
- Finishing a task on its card has no Undo bar in the list; the card's own check box reopens it.
- Pages already open from web patch 628 or before do not have the sign-in fix: it works from the second deploy on.

## Reviewed, waiting for the requester

- Whether the Bill to dialog and the new Tasks screen get a help tour (tours are on hold).

## Later

- Entry Context's Insert uses the main window (`workstreamInsert.client.ts`), so it does not work in a popped-out Workstream screen.
- Stage 3: tasks and WorkStream joined. Stage 4: review. Stage 5: FB-0021.
