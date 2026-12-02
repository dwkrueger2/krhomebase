# Outstanding Task List: Web Patch 618

<small>Version 1.0</small><br>
<small>Updated Dec 2, 2026 12:18pm</small>

**Track:** Web (`apps/web/package.json`)
**Version:** 1.1.5  **Patch:** 618  **Patch date:** 12-02
**Previous list:** `Outstanding Task List_Patch617_12_02.md` (another session, not committed when this was written)
**Same change set:** none. Branch `impeccable-11-09`. No API change, no migration.

## Completed by this patch

- **FB-0029, the printed time card fits one page:** a normal card was 54 pixels too tall, so the summary's last lines printed alone on page 2.
  - **Summary:** short facts two to a line; the lock and the problems across the whole width. Printed stays.
  - **Above the grid:** the line with the employee and card status is gone (the summary has both).
  - **Grid:** print rows are 20px (22px before) with a little less padding. The scroll bar that printed on cards with problems is gone.
  - **Long cards:** the whole summary moves to page 2, never one line.
- Only the print changes; the Attendance screen is the same.
- `apps/web/AGENTS.md` 3.83; the Attendance surface brief 1.5.

### Checks

- Test PDFs from the real print component (headless Chrome, Letter landscape, made-up people). Pages before and after: normal 2 and 1; locked 2 and 1; three problems 2 and 1; one to five extra punch rows 2 and 1; six or more 2 and 2, with the summary whole.
- `timekeeping.test.tsx` (two new tests); `pnpm check`: see the final report.
- Not printed from the signed-in screen, and not tried in another browser.

## Immediate (the requester)

- Commit, then `pnpm.cmd deploy:hot`. Print a real time card, then close FB-0029.
