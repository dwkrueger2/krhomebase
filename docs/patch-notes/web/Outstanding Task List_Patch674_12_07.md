# Outstanding Task List: Web Patch 674

<small>Version 1.0</small><br>
<small>Updated Dec 7, 2026 1:58am</small>

**Track:** Web  **Version:** 1.1.5  **Patch:** 674  **Patch date:** 12-07
**Previous list:** `Outstanding Task List_Patch673_12_07.md`
**Same change set:** API patch 117, repository patch 138.

## Completed by this patch

- **Danger Zone text is darker** (the requester, Dec 7, 2026: "too light to read").
  - `ContactMaintenanceCard` and `ClientReleaseSection` now draw their descriptions, notes, labels, names and ids in the body text color (`--kr-theme-text`) instead of the muted gray.
  - Descriptions and notes are 12px at weight 500 (they were 11px at 400).
- **Help tab text is darker and heavier** (`ContactAccountsHelp`). Paragraphs and lists are weight 500, bold words 800, and headings Firm Navy (`--kr-theme-brand-primary`).
- **The help says where.** The help document's "Shared Client accounts" (version 1.3.0, repository patch 138) now has "Where the Account people window is" and each column, and every step of the four cases names its screen and button.

## Immediate (the requester)

1. Deploy with API patch 117: `pnpm deploy:hotDelay3`.
2. Open a contact's **Help** and **Danger Zone** tabs and check they read well.
   - If the Help text is still faint, send a screenshot. The firm themes' text color is already #243142, so it may be a personal theme or the dark record panel.

## Open

- Help tours for Account people and the Help tab (asked Dec 7, 2026, not answered).
- A "Joint account" choice in the create editor (deferred from web patch 673).
