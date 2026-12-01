# Outstanding Task List: Web Patch 608

<small>Version 1.0</small><br>
<small>Updated Dec 1, 2026 10:54am</small>

**Track:** Web (`apps/web/package.json`)
**Version:** 1.1.5  **Patch:** 608  **Patch date:** 12-01
**Previous list:** `Outstanding Task List_Patch607_12_01.md`
**Same change set:** none. Branch `impeccable-11-09`.

## Completed by this patch

The requester asked (Dec 1, 2026):
- a Close button for `gpt-model-editor`;
- delete `gpt-models-status`;
- a new tip for the pencil in `gpt-models-ledger-row`.

- **Close:** at the top right of both editors, above Enabled (`EditorCloseButton` in `GptDenseEditorParts`; `onClose` in `GptEditorProps`). It hides the editor until a model row is chosen again.
  - With unsaved work (a changed form or a typed key), the page first asks "Leave without saving?" (the Unsaved Changes Standard). **Leave** discards the changes and closes; **Stay** keeps them (`closeEditor`, `confirmClose`, `leaveAndClose` in `useGptGateway`).
- **The status line (`gpt-models-status`) is gone.** Its success and progress sentences are no longer shown.
  - Only a failure (a save, a key, a report or a delete that did not complete) still shows, as `gpt-models-error`. A failed save should not pass silently.
  - The readiness result keeps its own panel.
- **The pencil's tip and label:** "Edit Model Connection (changing the connection type deletes the old connection data)". This is the requester's text with its wording tidied ("will change delete"). It matches the Edit Model Connection dialog's own warning.
- **Docs:** `AGENTS.md` (web) 3.74.

### Checks

- `gpt.test.tsx` has a new test: Close in both editors (above Enabled), and the ledger tip.
- `pnpm check` passes (API 1310, web 727).
- Seen in the browser pane (local only, nothing saved):
  - The status line is gone, and the pencil shows the new tip.
  - Close on a clean editor hides it.
  - With Set as default ticked, Close asked "Leave without saving?" (Stay, Leave). Leave closed the editor, and reopening it showed the tick discarded and Save greyed.

## Immediate (the requester)

- Commit. Deploy with the next web deploy (`pnpm.cmd deploy:hot`).
