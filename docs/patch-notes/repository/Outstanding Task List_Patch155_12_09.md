# Outstanding Task List: Repository Patch 155

<small>Version 1.0</small><br>
<small>Updated Dec 9, 2026 9:48pm</small>

**Track:** Repository  **Version:** 1.2.0  **Patch:** 155  **Patch date:** 12-09
**Previous list:** `Outstanding Task List_Patch154_12_09.md`
**Same change set:** API patch 132 and web patch 698. **Migration 155** (`docs/Schema_9.0/migrations/Migration_Patch155_12_09_practice_accounts.sql`).
**Asked for (the requester, Dec 9, 2026; plan `docs/19_Practice_Accounts_Plan.md`, answers in its section 7.1):** practice accounts such as client 304 "Santa Clause": one for each user ("Reindeer UserFirstName Clause"), shown on the Employee card and offered by Add user; emails only to staff ("Send to me"); Stripe sandbox only; P-numbered invoices; numbers 901 to 999; the document line; everyone sees them with the pill; super admin marks; tools treat them as any client; candy-cane stripes of holiday green and candy-cane red on the Billing tabs, the user screens and WorkStream entries; practice entries only through More filters, with a notice on the practice client's WorkStream and a tour step.

## Completed by this patch

- Migration 155: `client.is_practice`, `client.practice_owner_user_id`, their indexes; Santa Clause (304, Marcus) marked; 901 to 907 made for the other current users (tracks itself in `kr_schema_migration`).
- Contracts (`practice.ts`, new, with its test): the constants, `practiceNameFor`, `nextPracticeClientNumber`, `nextPracticeInvoiceNumber`, `practiceSubject`, `practiceRefusedAddresses`, the route shapes, `PracticeRecipients` (with `isViewer`), `PracticeAccountSummary`; practice fields on contacts, billing, billing documents, WorkStream and users; the Practice Colors tokens in `themes.ts` and `BUILT_IN_THEME`.
- Documents: `@krhomebase/documents/practice` (`withPracticeNoticeHtml`, `withPracticeNoticeText`, with its test).
- `docs/19_Practice_Accounts_Plan.md` 1.2 (section 8, what was built); help document `docs/help-docs/Practice-Accounts.md` (new); root `AGENTS.md` 2.75.
- The API and web lists 132 and 698 hold the rest.

## Not done

- Reset practice account (docs/19, 4.7; not asked for).
- A practice switch in the Tasks list; a test that fails when a new cross-client report forgets the practice filter (docs/19 stage 4).
- Santa Clause keeps his name (not "Santa Marcus Clause"); the requester may rename him in the contact editor.
- Schema 9.0 pages: regenerate after migration 155 is applied (`docs/Schema_9.0/README.md`, "Regenerating").
- No browser check: a click-through would write to the live database; checked by `pnpm check` only.
- Carried from list 154: tasks from a billing entry (later); no link for time entries made before patch 154; a theme saved with the old WIP orange keeps it until changed.

## Immediate (the requester)

1. **Commit 3a8f383 already holds part of this work** (migration 155, contracts, the contacts and billing reads of `is_practice`). Do not deploy any commit from 3a8f383 on before migration 155 is applied: the contact reads would fail.
2. Apply migration 155 (commands in the migration file's header), and verify it.
3. Then `pnpm deploy:hotDelay3` (API patch 132 and web patch 698 together).
