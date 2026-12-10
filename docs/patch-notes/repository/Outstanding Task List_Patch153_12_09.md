# Outstanding Task List: Repository Patch 153

<small>Version 1.0</small><br>
<small>Updated Dec 9, 2026 7:50pm</small>

**Track:** Repository  **Version:** 1.2.0  **Patch:** 153  **Patch date:** 12-09
**Previous list:** `Outstanding Task List_Patch152_12_09.md`
**Same change set:** API patch 130 and web patch 696. No migration.
**Asked for (the requester, Dec 9, 2026, bug entries B004 to B006 of `krh_open_bug_reports.md`, then "B004 to B006 first"):**
- B004: the dictation microphone and the Tidy button on the Feedback request text.
- B005: the client name in the Billing header links to the client's Contact Detail; the Client Billing Account button moves under the SSN in the contact's identity details, still dark with white text; Contact Notes full width, edited in place, saved when the box is left with a spinner, with Revert until the contact is closed or another is shown (a notes-only route, the requester's choice).
- B006: the registered outside tools' rows easy to tell apart without more height: subtle row colors, low-contrast rules and the left bar of the User Settings sections.

## Completed by this patch

- Contracts (`contactEdits.ts`): `ContactNotesBody` (`kind`, `notes` at most 4,000 characters, `expectedUpdatedAt`) and `ContactNotesData`.
- The API and web lists 130 and 696 hold the rest.
- `pnpm check` passed (every type check and test, Dec 9, 2026 7:50pm).

## Not done

- B002 and B003 (the billing entry from Entry Context, the WIP button and view): the next stage, planned in `docs/21_WorkStream_WIP_Plan.md`.
- The browser check of B004 to B006 waits for the requester's sign-in in the browser pane.

## Immediate (the requester)

1. `pnpm deploy:hotDelay3`. This change set needs no migration.
