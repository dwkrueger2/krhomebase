# Outstanding Task List: Web Patch 628

<small>Version 1.0</small><br>
<small>Updated Dec 2, 2026 4:32pm</small>

**Track:** Web (`apps/web/package.json`)
**Version:** 1.1.5  **Patch:** 628  **Patch date:** 12-02
**Previous list:** `Outstanding Task List_Patch627_12_02.md`
**Same change set:** API patch 81 and repository patch 96. Branch `impeccable-11-09`. Migration 096.

## Completed by this patch

- **Bill to** in the matter dialog and the invoice editor: choose a contact (who does not become a client) or type a name, address and email.
- **Invoices list:** a bill titled to someone else says so under the matter number.
- **Email:** the invoice and the receipt start with the payer's address only, never the client's.
- **Post Payment:** "Received from"; the receipt shows "On Behalf Of".
- **Matter dialog and invoice editor** now ask "Leave without saving?", and their save button is orange while something changed.

### Checks

- `pnpm check` and `pnpm build:web`: see the final report. Headless Chrome with made-up names: the dialog, the matter dialog, the invoice editor, the invoice list and Post Payment (drawn, not clicked).
- **Not tried** signed in or on real records (`pnpm dev` uses the live database, which has no migration 096 yet).

## Reviewed, waiting for the requester

- Whether the Bill to dialog gets a help tour (tours are on hold).
- Replace `TaskEditDialog` with fields in the panel: possible for every field, and for New task.
- Rename `CodePanel`: it shows eight kinds of record from many screens, so `RecordPanel` fits better than `TaskDetailPanel`.

## Later

- Entry Context's Insert uses the main window (`workstreamInsert.client.ts`), so it does not work in a popped-out Workstream screen.
- Stage 3: tasks and WorkStream joined. Stage 4: review. Stage 5: FB-0021.
