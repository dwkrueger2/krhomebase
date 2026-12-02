# Future Low-Probability Bugs

<small>Version 1.0</small><br>
<small>Updated Dec 1, 2026 1:57pm</small>

Known problems that are unlikely to happen and are set aside on purpose. Each one says how it would show, why it is unlikely, and what fixing it would take. Moving an item into a plan or a patch is the requester's decision; when one is fixed, mark it **Done** with the patch.

## 1. A client account with history cannot be released (FB-0028 stage 2)

**Set aside by the requester, Dec 1, 2026** ("Lets drop Stage 2 but add it to the future low probability bug list").

- **What happens:** FB-0028 stage 1 (web patch 600, API patch 65) releases a client account made by mistake, so its number can be used again. That works only when the account has no history. An account that already has other matters, WorkStream entries, time entries, invoices, payments or documents cannot be released: `client-release-preflight` lists the history, and `client-release` answers 409 `CONTACT_MAINTENANCE_CLIENT_RELEASE_BLOCKED`.
- **Why it is unlikely:** an account made by mistake is noticed early, before anything is recorded against it. Tim Dove (client 308, the case behind FB-0028) had no history and was released by stage 1; the live database has no client 308.
- **Why it is hard:** `client.client_number` and `matter.matter_number` are UNIQUE, the history rows point at the account and its matters, and sent invoices, statements and stored emails print the numbers (`308.1`) as text. Freeing the number would mean giving the old account and its matters a different, retired number, for example `R308` with matters `R308.0` and `R308.1`, so that a new client 308 does not collide with the old `308.1`.
- **What a fix would need:**
  1. The requester's choice of the retired-number form (`R308`, `308-R`, or another).
  2. A super admin route that renumbers the account and every one of its matters in one guarded batch, with audit rows, after a preflight that lists what keeps the old numbers as text (stored documents, email subjects).
  3. A Danger Zone step in `ClientReleaseSection` that offers it when the history check finds history.
- **Other ways out today:** move or remove the history first, then use stage 1; or leave the number used and give the new client the next one.
