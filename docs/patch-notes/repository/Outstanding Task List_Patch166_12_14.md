# Outstanding Task List: Repository Patch 166

<small>Version 1.0</small><br>
<small>Updated Dec 14, 2026 9:12am</small>

**Track:** Repository  **Version:** 1.2.0  **Patch:** 166  **Patch date:** 12-14
**Previous list:** `Outstanding Task List_Patch165_12_13.md`
**Same change set:** API patch 140, web patch 708 and migration 166.
**Asked for:** the requester, Dec 14, 2026: "change it so that everyone's practice accounts is visible to each other. But 304 was supposed to be available for everyone to see. I didn't mean for that to be Marcus's MER1's account. Lets make a new practice account for Marcus." (plan `docs/19_Practice_Accounts_Plan.md`, section 8)

## Completed by this patch

- `Migration_Patch166_12_14_practice_304_shared.sql`: Santa Clause (304) stays a practice account with no owner; new practice account 908, Cupid Marcus Clause, with matter 908.0, for MER1; two audit rows. Tested on an in-memory copy of the schema: the rows are right, a second run is refused, and an empty database is left unchanged. `pnpm deploy:check-tools`: safe, no tool would stop.
- `docs/19`, `docs/24` and `docs/help-docs/Practice-Accounts.md` say so.

## Not done

- **Not applied:** migration 166 (the requester). Not deployed: API patch 140 and web patch 708. Either may go first.
- **To do, later:** audio guidance in the help tours (docs/15, section 11).
- Regenerate the Schema 9.0 pages (migrations 161 and 162; migration 166 changes rows only).
- Not built from docs/25: the look-up calls (decision 9), `go=task`, sign-in returning to the address, the skill's change list and fingerprint test, changing an entry's links by hand.
- Found while planning, separate from docs/25: `cleanNoteHtml` keeps `file:` links in every note.
- From docs/19: Reset practice account; a practice switch in the Tasks list; a test that fails when a new cross-client report forgets the practice filter.
