# Outstanding Task List: Web Patch 677

<small>Version 1.0</small><br>
<small>Updated Dec 7, 2026 10:24am</small>

**Track:** Web  **Version:** 1.1.5  **Patch:** 677  **Patch date:** 12-07
**Previous list:** `Outstanding Task List_Patch676_12_07.md`
**Same change set:** web only (no API, no migration).

## Completed by this patch

- **The invoice editor no longer slips under the top bar** (the requester, Dec 7, 2026, `invoice-edit-dialog`). Cause: the billing dialogs centered over the working area place their backdrop at `--kr-shell-work-top` and `--kr-shell-work-left`, but nothing ever set those two values, so the backdrop began at the top of the window. On a short window the editor (as tall as the window less 1.5rem) was centered from there, and its header sat under the header bar. Raising its z-index cannot help: the workspace is its own layer (`isolate`), below the header bar.
- `KRHWorkspace` now publishes its top and left edges as those two values on the page's root element (`useWorkAreaEdges`), measured again when the workspace changes size (window, left panel folded, header bar growing) and on window resize. This also places Add Open Time & Fees, the entry editor (`EditTimeAndFeeDialog`), the statement email dialog (`ClientAccountingLedger`) and the trust dialog (`TrustTab`) as their comments always said: below the title bar, right of the left panel.
- The invoice editor is never taller than that area (`max-h-full`); on a short window its entry area scrolls and the header, totals and Save stay in view.
- **The pop-out icon no longer covers a dialog's close X.** Found in the browser check: with the editor now near the top of the working area, the workspace's pop-out icon (z 20) lay over the editor's X, and a press closed nothing. The workspace's content layer had its own z-index (z 10), which kept every dialog inside it below the icon. The content layer now has none (it still paints over the watermark), and the icon is z 30, so it stays over the screens' sticky rows (WorkStream's filters are z 20) and under their dialogs (50 and up).
- Help tours: unchanged and still on top. `TrainerOverlay` is drawn into the page body at z 900 (z 1005 over a dialog), above the whole workspace and so above these dialogs.

## Immediate (the requester)

1. Commit (web only).
2. Deploy: `pnpm deploy:hotDelay3`.

## Checks

- `pnpm check` passed: web 1060 tests, API 1726, and every other package.
- Browser (`pnpm dev`, client 307, invoice #18, window 1000 × 600; nothing saved): the backdrop starts at 83px (the top bar's bottom) and 240px (the left panel's edge); the editor runs from 95px to 588px with its header in full view; a press on the X reaches the X and closes the editor; the help tour "Finding your way around", started with the editor open, draws its grey layer and card over it. No console errors.

## Open

- From list 676: its browser check, the change feed for WorkStream, Tasks and Notes, the Account people and Help tab tours, and a Joint account choice in the create editor.
