# Outstanding Task List: Web Patch 626

<small>Version 1.0</small><br>
<small>Updated Dec 2, 2026 3:26pm</small>

**Track:** Web (`apps/web/package.json`)
**Version:** 1.1.5  **Patch:** 626  **Patch date:** 12-02
**Previous list:** `Outstanding Task List_Patch625_12_02.md`
**Same change set:** web patch 625 (not committed before this one). Branch `impeccable-11-09`. No API change, no migration.

## Completed by this patch

**One task card**

- `TaskDetail-KRModuleCard` and `code-panel-body` are one: the panel's look, the card's name. The card that was always at the right of Tasks is gone.
- It opens beside `tasks-ledger` when a row is clicked, and has **Pop out** (a browser window of its own), **Put back** and **Close**. Typed work is kept when it moves.
- The Tasks screen and its Edit dialog are dark.

**Tasks and WorkStream, stage 2: the new Tasks list**

- A check box completes a task, with Undo for 8 seconds.
- Status, priority, due date and people change in the row.
- Groups: Overdue, Today, This week, Later, No date.
- Open tasks are read once, so Mine, Everyone, Person and the search are instant. Done reads the finished tasks.
- A change that cannot be saved is put back, and the header says why.
- The list and the open card stay the same without loading again.

### Checks

- `tasks.test.tsx`, `codePanel.test.tsx`; `pnpm check`: see the final report.
- The real screen in headless Chrome with made-up tasks: opening, Pop out, Put back, closing the window with a half-typed note, Edit inside the window, check box and Undo, two quick changes, a refused change, a half-typed date, 124 tasks, 1280 and 390 wide.
- **Not tried** signed in, on real records, or from a popped-out Tasks screen.

## Immediate (the requester)

- Commit (625 and 626 together), then `pnpm.cmd deploy:hot`.
- Help tour: does the Tasks screen get one? (It has none now; the tours are on hold.)

## Known limits

- A WorkStream entry's own dialogs (Reassign, Email) open in the main window when the panel is popped out.
- On a phone the list scrolls sideways to reach priority, status and people.

## Later

- The Edit dialog still says "Save task" and "Discard changes?" instead of the Unsaved Changes Standard's words.
- Stage 3: tasks and WorkStream joined. Stage 4: review. Stage 5: FB-0021.
