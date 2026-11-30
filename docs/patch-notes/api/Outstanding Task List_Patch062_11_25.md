# Outstanding Task List: API Patch 62

<small>Version 1.0</small><br>
<small>Updated Nov 25, 2026 2:37pm</small>

**Track:** API (`apps/api/package.json`)
**Version:** 1.2.0  **Patch:** 62  **Patch date:** 11-25
**Previous list:** `Outstanding Task List_Patch061_11_24.md`
**Same change set:** web patch 595 (`docs/patch-notes/web/Outstanding Task List_Patch595_11_25.md`). No migration.

## Completed by this patch

- **Client matters on the contact list (the requester, Nov 25, 2026: "we have a fuzzy search tool that loads all the clients ... add the matters to that list"):**
  - **What changed:** `GET /v1/contacts` now gives every contact `relatedMatters`: the matters of its client account, with number, title and status label, ordered by number.
  - **Why:** the browser's WorkStream matter tag (`##`) reads them. The list carried none before, so `##` found nothing.
  - **Cost:** one more statement in each load (full, one contact, delta).
  - **The delta:** a matter made or changed since the last load marks its client's contacts as changed, both direct and group members. A matter's change is also part of the contact's `updatedAt`, so the collection version moves.
  - **Contract:** contracts `ContactMatter`, with `relatedMatters` optional so a browser can read an older API.
- **Locked dates for entries KR Homebase wrote (the requester: "These are automatic and should not be able to edit the date"):**
  - **The refusal:** `PATCH /v1/workstream/{wsid}` refuses a new `activityAt` with 409 `WORKSTREAM_DATE_LOCKED` for:
    - a billing document the system sent: the entry carries `documentRecordId`. This covers invoices, statements, payment receipts (including those sent for online payments), refund notices and re-sends;
    - an email sent from WorkStream: titled `Email to …`, with a note that opens `Sent by <name> via KR Homebase.` or holds the `Gmail message id:` line.
  - **What still works:** sending the same time again, and every other field.
  - **The rule:** contracts `workstreamDateLocked`, shared with the screens.
  - **How entries are recognized:** no column records where an entry came from, so the rule reads the entry itself. A document link cannot be removed by a change. An email entry's lines could be deleted by hand in Edit note; the requester accepted reading it this way (choice of Nov 25, 2026).
- **Tests:**
  - `contacts.test.ts`: the matters on the list, their order, and the delta after a new matter.
  - `workstream.test.ts`: the refused date, the same time again, and a typed entry that can move.
  - `packages/contracts/src/workstream.test.ts`: three tests for the rule.
- `openapi/openapi.json` was rewritten.
- `apps/api/AGENTS.md` 1.64.

## Immediate (the requester)

- Deploy with web patch 595: `pnpm.cmd deploy:hot` (the API goes first).
- **The tool sandbox:** `GET /v1/contacts` is open to outside tools and its reply has a new optional field. The sandbox's compliance tests pass unchanged (`pnpm check`, Nov 25, 2026), so `pnpm deploy:sandbox` is not needed for this patch.

## Later

- A column recording where an entry came from (typed, billing document, WorkStream email) would make the lock independent of the note's text. It needs a migration; not planned.
