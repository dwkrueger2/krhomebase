# Outstanding Task List: Web Patch 625

<small>Version 1.0</small><br>
<small>Updated Dec 2, 2026 2:51pm</small>

**Track:** Web (`apps/web/package.json`)
**Version:** 1.1.5  **Patch:** 625  **Patch date:** 12-02
**Previous list:** `Outstanding Task List_Patch624_12_02.md`
**Same change set:** none. Branch `impeccable-11-09`. No API change, no migration.

## Completed by this patch (Tasks and WorkStream, stage 1: the ID links)

- **One panel for every ID,** at the right, dark, with Back and Close. The task and WorkStream pop-ups are gone; a client, matter, lead, contact or person no longer moves the screen.
- **Jumps that open a new tab:** each person's tasks, the client's tasks, the client's WorkStream, the record's own page.
- **Tasks for one person or one client** by address, shown as a chip with a way out.
- **More IDs are links:** the Tasks list (task, matter, client), the task card (client, matter, people), the WorkStream feed (the entry's task), the matter on an entry, a contact's record number.
- **IDs typed in text** (`Task #ABC1234`, `WS #XYZ7890`) are links in notes, comments and task notes.
- **Top search** opens an ID.
- An overdue date on the task card is red again (a plain color class won before).
- `TaskCodeDialog` replaced by `TaskCodeView`. `apps/web/AGENTS.md`, "Following a code".
- Help tour: the panel is not a screen; the requester has not been asked for a tour.

### Checks

- `codePanel.test.tsx` (new) and the changed tests; `pnpm check`: see the final report.
- The real panel, Tasks, search and frame in headless Chrome with made-up records: links, Back with a half-typed note kept, Leave and Stay, a wrong ID, the new-tab addresses, 1280 and 390 wide.
- **Not tried** signed in, on real records, or from a pop-out window (the panel opens in the main window).

## Immediate (the requester)

- Commit, then `pnpm.cmd deploy:hot`. Try a task ID in Tasks, a client number in WorkStream, and each new-tab button.

## Later

- **Not links yet:** client, matter, invoice and payment codes in Billing; IDs in search lists and menus.
- Stage 2: the new Tasks screen. Stage 3: tasks and WorkStream joined (the requester: a small sign or an indented line between them, dense). Stage 4: review (the requester: someone checks finished work). Stage 5: FB-0021.
