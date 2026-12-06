# Outstanding Task List: Web Patch 659

<small>Version 1.0</small><br>
<small>Updated Dec 5, 2026 6:39pm</small>

**Track:** Web  **Version:** 1.1.5  **Patch:** 659  **Patch date:** 12-05
**Previous list:** `Outstanding Task List_Patch658_12_05.md`
**Same change set:** repository patch 121. No API change.

## Completed by this patch

- **Legacy is again the only contact editor in the deployed app** (the requester, Dec 5, 2026: "return the legacy editor as the main form"). `ContactEditDialog` draws `ContactEditCard`; the Default office, the Leave guard and Log out guard stay.
- **The Paste & fill design moved to `apps/test/client-editor-dialog`** with its paste reader, its tests and its help tour (parked, not registered in `app/trainerTours.ts`). Under `pnpm dev` only, **Test design** beside Close draws it over the same draft (`ContactEditPreview`, kept in this browser as `kr.contactEditor.preview`). The production build leaves it out (checked: none of its names in the built Worker).
- **Step 1 of the critique plan (the height), in the test design:** Save Changes in the title row (`invisible` until there are changes), no note line, paired rows (Preferred name with Date of birth, SSN with Attorney), one label column, 24px inputs, 4px row gaps, client and office on one row, Notes at 2 rows, a business's compliance folded behind a summary line. A person about 535px tall (was 724; Legacy about 837), a business about 597px (was 990).
- Guide: `apps/web/AGENTS.md` 4.20 (boundary rule 6; the contact editor bullet).

## Immediate (the requester)

1. Deploy (`pnpm deploy:hotDelay3`). No migration, no API change. The deployed editor is the Legacy one, as before patch 657.
2. Commit.

## Open

- Steps 2 to 5 of the test design: the people in the text in a side column; the paste box on one row; clarify (name the changes, lock the login email, dash only real guesses, Revert all in the outline style); polish.
- In the test design, pasted text not yet applied does not count as unsaved work.
- The contact editor help tour is parked in `apps/test` until the design is settled.
- Save Changes (white on Signal Orange) is 3.5:1 contrast, under the WCAG AA 4.5:1 for normal text. The requester's decision; nothing changed.
- Check the test design in the browser yourself (`pnpm dev` writes the live database).
