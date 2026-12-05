# Outstanding Task List: Web Patch 653

<small>Version 1.0</small><br>
<small>Updated Dec 4, 2026 8:36pm</small>

**Track:** Web  **Version:** 1.1.5  **Patch:** 653  **Patch date:** 12-04
**Previous list:** `Outstanding Task List_Patch652_12_04.md`
**Same change set:** API patch 102 (the flat fee amount rule), repository patch 117 (the deploy's sign-in check). No database change.

## Completed by this patch

- **FB-0034 (critical): Add Open Time & Fees** (`AddOpenTimeFeesDialog`). With 39 open entries the list could not scroll and Select All was out of reach: the dialog was drawn inside the invoice editor, whose drag transform held it and whose frame clipped it.
  - It is drawn on the page itself (a portal), at z 60 over the invoice editor (50), and stays modal.
  - It is never taller than the working area: the header, Select All and the footer stay; only the list scrolls, with its column headings fixed at the top.
  - It can be dragged by its header (part of the header always stays on screen).
  - **Pop out** moves it into its own browser window, as the time entry dialog does; closing that window brings it back.
  - Follow-up (the requester's screenshot, Dec 4, 2026): the dialog's body was see-through, because a dialog drawn on the page lacked `data-kr-theme-scope` and so had no theme colors; it now carries it.
  - Each entry shows its billing status as a chip (colors shared with Time & Fees, `billingStatusClasses.ts`), and **Show** tick boxes beside Select All (Bill Next Invoice, Delay Bill, Not Billable, each with its count) filter the list. A Billed entry is never offered. Select All works on the entries shown; hiding a status unselects its entries. The dialog is at least 420px tall, so the tick boxes do not move when the list empties.
- **Flat fee with a leftover rate** (the requester: the rate "had been added to the flat fee"):
  - The time entry dialog saves a flat fee with rate 0, and with hours only when its time is tracked.
  - Changing a Time entry to Flat Fee Service starts the Flat Fee Amount at 0 (before, the time entry's hours × rate stayed in the box).
  - The shared money field (`U6CurrencyInput`) keeps the whole amount selected after a click into it: the selection used to end at the mouse-up, so typed digits were added after the old amount.
  - Time & Fees shows a dash for a flat fee's Rate, and for its Hours unless tracked.
  - The API half is API patch 102.
- **One Billing date field** (`AccountingDatePicker`, rules in `features/billing/accountingDate.ts`), now also the invoice editor's Invoice date and Bill from plan's Invoice date (the time entry and register entry already used it):
  - Typing is never rewritten while it happens (the old field rewrote `11/5` to `11/05/2026` and added the rest of the year after it, and put a deleted year back).
  - Leaving the field reads YYYY-MM-DD, MM/DD/YYYY (M/D/YY, M/D too), MMDD, MMDDYY and MMDDYYYY and writes MM/DD/YYYY; anything else turns the field red until it holds a date.
  - QuickBooks keys: T today, M a month back, H a month ahead, Y a year back, R a year ahead (the old keys went to the start and end of the month and year). Ctrl, Alt and Meta keys are left to the browser.
  - The calendar button draws the `calendar` icon (it was the ▣ glyph).
  - The invoice editor and Bill from plan wait for a real date, and send it as MM/DD/YYYY.
- **Invoice editor header:** the close X stands 12px from Print and Send.
- **Billing Plans guide, step 3** (the requester's words): "Activate Billing Plan: Clicking the button 'Bill from plan' generates an invoice from the plan with the partial payment amount desired."
- Tests: `features/billing/accountingDate.test.tsx` (the five forms, the keys, short months, the field) and `features/billing/addOpenTimeFees.test.tsx` (39 entries: the list scrolls; Select All, Pop out and the footer outside it).

### Checks

- `pnpm check`: passed (type check and every test; 961 web tests in 102 files before the FB-0034 test was added, which passes on its own with the web type check).
- **Browser (the pane, 800 by 411, light theme), client 228, a new invoice that was never saved:** Add Open Time & Fees over the editor with a solid background, 39 Bill Next Invoice entries with their chips, the list scrolling inside, the Show tick boxes hiding and showing them, and the X spaced from Print and Send. Nothing was saved. Not checked: drag, Pop out, the date keys, dark theme.

## Immediate (the requester)

1. Commit, then deploy with the API (API patch 102 first, the usual order of `pnpm deploy:hotDelay3`).

## Open (the requester's decisions)

- **Billing plan invoices (B2):** how a plan invoice divides an amount (whole invoice, the default; each phase in order; in proportion) and the separate printed and emailed plan invoice. Needs a migration; planned, not built.
- **Office state (C):** a client's office (Texas or Kansas), the invoice's own choice in the editor ("Preferred Invoice State"), and printing and emails following it. Needs a migration; planned, not built.
- The help tour `billing-plans` says nothing about step 3's new words; it still reads true.
- Dark theme not looked at for the Add Open Time & Fees dialog.
