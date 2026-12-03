# Outstanding Task List: Bulk Billing Entry Patch 5

<small>Version 1.0</small><br>
<small>Updated Dec 3, 2026 2:29am</small>

**Version:** 1.0.0  **Patch:** 5  **Patch date:** 12-03
**Previous list:** `04_Outstanding_Task_List_Patch004_12_03.md` (patch 4 was not committed or deployed by itself)
**Same change set:** repository 107. No API, web or kit change. No migration.

## Completed by this patch

- **A wizard** in place of the Instructions and Import tabs, with a colorful progress bar: 1 Download, 2 Ask the GPT, 3 Upload, 4 Validate, 5 Inject, 6 Review. History is the second tab.
- **Three numbered files:** `01 Billing Instructions for the GPT.md`, `02 JSON Example.json`, `03 Client Package - <number> <name>.md`. Their names are given at download; they are kept under `public/instructions/`.
- **Keep or undo** in Step 6, with an error report. Undo deletes the saved entries.
- **Copy these problems for the GPT,** for a file that does not pass.
- **Outside the sandbox, a file for the made-up client Casey Testperson is refused,** because file 02 can now be downloaded there.
- **`billing-instructions.md` 1.4:** names the numbered files; `billing-note.md` is optional.
- Tried in a local sandbox with made-up client 901. Not tried with a GPT or on live data.

## Next (the requester)

1. Commit (patches 4 and 5 together).
2. `pnpm.cmd run deploy:sandbox`.
3. Later: deploy and register the live copy.
