# Outstanding Task List: Web Patch 676

<small>Version 1.0</small><br>
<small>Updated Dec 7, 2026 2:41am</small>

**Track:** Web  **Version:** 1.1.5  **Patch:** 676  **Patch date:** 12-07
**Previous list:** `Outstanding Task List_Patch675_12_07.md`
**Same change set:** repository patch 140, API patch 119 (deploy the API first).

## Completed by this patch

- **People in the contact editor** (`ContactDetailEditDialog`): **People (n)** at the end of the Is Client row, in Edit and in Create (Client chosen), opens Account people. For an account not saved yet (`pendingAccount`) its button is **Keep Changes**; the people count as unsaved work and are saved right after the contact (`savePendingMembers`).
- **The editor opens faster:** the form is drawn once, when the full contact is read (before, twice); the client's office is read at the same time instead of after; the Read with AI switch is asked once a minute, not on each open; the duplicate search index is built only when needed.
- **Other people's saves reach open screens** (`features/changes/`, `ChangeFeedHost` in `app/page.tsx`, staff only): every 30 seconds while the tab is shown, and when it is shown again. Contacts read their delta quietly (no busy light; nothing redrawn when nothing changed); an open Billing client reloads quietly once no screen has unsaved work; the Leads list merges its first page and never touches the lead being edited.
- Help tour `contact-editor`: the client step names People (version not raised). Tests: change feed, `mergeFreshLeads`, the pending account. `apps/web/AGENTS.md` 4.35.

## Immediate (the requester)

1. Commit with repository patch 140 and API patch 119.
2. Deploy after the API (`pnpm deploy:hotDelay3`).
3. Check in the browser: open a contact's editor (one load, People button), tick Is Client on a non-client and keep a person, then save; change a contact in a second browser and see the first update within 30 seconds.

## Open

- Not checked in a browser in this session.
- An open WorkStream, Tasks or contact detail Notes do not listen to the change feed yet (only Contacts, Leads and Billing were asked for).
- Help tours for Account people and the Help tab (from list 675). A Joint account choice in the create editor (from list 675).
