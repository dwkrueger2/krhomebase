# Outstanding Task List: Web Patch 672

<small>Version 1.1</small><br>
<small>Updated Dec 6, 2026 10:42pm</small>

**Track:** Web  **Version:** 1.1.5  **Patch:** 672  **Patch date:** 12-06
**Previous list:** `Outstanding Task List_Patch671_12_06.md`
**Same change set:** web only. No API change, no migration.

## Completed by this patch

The requester, Dec 6, 2026: the invoice editor "should allow selection of `invoice-add-open-time-fees` button when ANY matters on the client have billable time", the pop-up should filter by matter with a list beside the status tick boxes, and keep its width by listing the entries "Matter.0 --- Items Matter.1 --- Items" in sections that fold.

- **The cause** (John Harris 307): Invoices → New Invoice with the tab on ALL made the invoice for the first matter (307.0), and the editor offered only that matter's open entries; all 50 Bill Next Invoice entries were on 307.1, so the button was greyed ("No open entries to add").
- **The button** (`InvoiceEditDialog`): on when any matter of the client has open entries (`openEntries`: not on an invoice, not a plan entry, not Billed). `InvoicesTab` now passes every matter's entries, not only the tab's chosen matter. Its tip says when the open work is on another matter.
- **The pop-up** (`AddOpenTimeFeesDialog`):
  - A **Matter** list after the status tick boxes (`open-time-fees-matter-filter`): All matters, or one, with counts; the status counts follow it.
  - The list is grouped by matter in order (`open-time-fees-matter-group`). The requester, same day: each matter is **a line of its own** — **Select all** for that matter (`open-time-fees-matter-select-all`), then "Matter 307.1 · title" (with the `chevron`, it folds the matter), then the count, hours and total at the right — over **a table of its own** (`open-time-fees-matter-table`) with its own column headings, which stay at the top while the list scrolls. **Collapse all / Expand all** beside the Matter list. The table keeps its 810px width and the dialog its `max-w-4xl`.
- **One matter an invoice** (the API refuses another matter's entry, `VALIDATION_INVOICE_ENTRY_MISMATCH`):
  - A new invoice with nothing on it yet takes the matter of the entries added, and its Bill to follows that matter's usual payer unless it was changed by hand (`matterBillTo` now reaches the editor).
  - In the pop-up the first entry ticked chooses the matter; the other matters' tick boxes wait until it is cleared (their tip says why). the toolbar's Select All works on that one matter, and waits while several matters are shown and nothing is ticked.
  - An invoice that holds entries or plan parts, or is saved, adds only its own matter's entries; the pop-up opens on that matter, and the others are folded and held back.
  - The footer says "n selected · bills matter 307.1" (or "one matter per invoice").
- **The editor's header** names the invoice's matter (`invoice-matter`), since it can change now.
- Styling: the existing `STYLES` and `LAYOUT_STYLES` maps with new keys (`groupRow`, `groupSelect`, `groupButton`, `groupTitle`, `groupIcon`, `groupTotals`, `rowBlocked`, `matterSelect`, `matterFilter`, `sections`, `groupLine`, `groupHeading`, `headerMatter`); no new CSS file.
- **Tests:** `addOpenTimeFees.test.tsx` (groups in order and folding, each a heading line with Select all over its own table, the Matter list's place and counts, Select All waiting for one matter, the own matter only, the editor's button on for another matter's work and off with none).
- **Guide:** `apps/web/AGENTS.md` 4.33 (Billing dates, flat fees and Add Open Time & Fees).

## Checks

- `pnpm check`: passed (type check, then every test; web 1047 tests). `workers/` other than the Feedback Viewer is not type checked.
- **Browser** (`pnpm dev`, client 307, nothing saved): Invoices on ALL → New Invoice showed "· Matter 307.0" with Add Open Time & Fees on; the pop-up showed Matter list "All matters (50)" beside the status boxes and one group, Matter 307.1 (50, 15.6 h), which folded and opened; its heading's tick box selected 50 ("bills matter 307.1"); Add to Invoice moved the draft to Matter 307.1 ($5,928.00, button then off: "No open entries to add on any matter"); Cancel asked "Leave without saving?" and Leave closed it. Then, with each matter as its own line and table: the 307.1 line showed Select all, "Matter 307.1 · Loan Amendment to Preserve Old Promissory Note" and "50 entries 15.6 h $5,928.00" over its table; Select all chose 50; the column headings stayed at the top while scrolling; Cancel closed both. No console errors. The client has no open work on 307.0, so the two-group view was checked by the tests only.
- **Help tour:** the invoice editor and this pop-up have none; none was asked for.

## Immediate (the requester)

1. Deploy the web app: `pnpm deploy:hotDelay3` (no API change, no migration).
2. Commit.

## Open

- An invoice still cannot change its matter once saved or once it holds entries (remove them first). A matter picker in the editor was not asked for.
- Carried from web patch 671: docs/17 stage 7; the items carried from web patch 670.
