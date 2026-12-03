# Outstanding Task List: Web Patch 634

<small>Version 1.0</small><br>
<small>Updated Dec 2, 2026 8:59pm</small>

**Track:** Web (`apps/web/package.json`)
**Version:** 1.1.5  **Patch:** 634  **Patch date:** 12-02
**Previous list:** `Outstanding Task List_Patch633_12_02.md`
**Same change set:** API patch 85. Branch `impeccable-11-09`. No migration.

## Completed by this patch

- Tasks tab on each client.
- All, Clients, Leads and Firm in Tasks; a lead's task shows its lead.
- A lead's notes show their tasks, with + Task.

### Checks

- `pnpm check` and `pnpm build:web` passed. Headless Chrome with made-up records: each filter, the lead's card, the client tab, a new task from it, lead notes, 390px wide.
- **Not tried** signed in, with real records, in a popped-out window, or in the dark theme's Leads screen.

## Known limits

- The chosen filter is not remembered after the page is loaded again.
- Leads have no Tasks tab of their own; their tasks are on their notes and in Tasks, Leads.

## Later

- Help tour for the client's Tasks tab: not asked yet (help tours are on hold).
- Stage 3 step 4: one conversation. Stage 4: review. Stage 5: FB-0021.
