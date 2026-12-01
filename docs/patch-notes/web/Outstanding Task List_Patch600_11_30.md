# Outstanding Task List: Web Patch 600

<small>Version 1.0</small><br>
<small>Updated Nov 30, 2026 7:50pm</small>

**Track:** Web (`apps/web/package.json`)
**Version:** 1.1.5  **Patch:** 600  **Patch date:** 11-30
**Previous list:** `Outstanding Task List_Patch599_11_30.md`
**Same change set:** API patch 65 (`docs/patch-notes/api/Outstanding Task List_Patch065_11_30.md`). No migration. Branch `impeccable-11-09`.

## Completed by this patch

- **FB-0028, client accounts made by mistake, stage 1 (Dan; the requester's staged design, Nov 30, 2026):**
  - **Release client account,** the first section of the Danger Zone (`ClientReleaseSection`, inside `ContactMaintenanceCard`), for a contact with a client account:
    - **Check client account** lists the account's history with counts: other matters, WorkStream, billing, tasks, documents, other parties or members, a converted lead. Nothing is written.
    - **No history:** **Release client <number>** asks first ("Release client 308?", Release / Keep). It then removes the account and its General Matter and reloads the contact list in full. The contact reads Non Client, and the number can be used again.
    - **History:** the list says what to move (Reassign) or remove first; then check again.
  - **The client-state pill** (`contact-client-state`) is a plain status, no longer a menu. The status changes in the editor, where Non Client only makes a Past Client and keeps the number; the section's text says so.
  - **Top-bar search:** a past client's row reads "Individual · Past client", so the number shown no longer looks current.
- Tests: `features/contacts/clientRelease.test.tsx` (new, 3 tests). The contacts tests pass with the pill change.
- `apps/web/AGENTS.md` 3.67 ("Contact writes").

### Checks

- `pnpm check`: see the final report.
- Not tried in a browser. The screen needs your sign-in, and a release changes the live database.

## Immediate (the requester)

1. Commit with API patch 65, then run `pnpm.cmd deploy:hot` (API first).
2. On Tim Dove (Past Client 308), go to Danger Zone → Check client account.
   - With no history, Release client 308 → Release. The pill should read Non Client, and the client number should be gone from the card and from search.
   - Then Check delete eligibility in the same tab should allow deleting the contact, if that is wanted.
3. Then set FB-0028 to Completed in the viewer, or keep it open for stage 2.

## Later (stage 2, needs the requester's design choice)

- **Force to Non Client over history** and release the number. The account's rows have to stay because the history points at them, so its number must change instead, for example to a retired form such as `R308`, along with its matters (`R308.0`, `R308.1`). The contact must then read Non Client, not Past Client, and making them a client again must open a new account. This needs a decision on the retired number's form, and on whether old invoices and emails may show the new matter numbers.
- **Remove or reassign history from the list:** for example, a link from each history line to the place that moves it (WorkStream Reassign, matter delete).
