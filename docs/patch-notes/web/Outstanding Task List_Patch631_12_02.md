# Outstanding Task List: Web Patch 631

<small>Version 1.0</small><br>
<small>Updated Dec 2, 2026 7:48pm</small>

**Track:** Web (`apps/web/package.json`)
**Version:** 1.1.5  **Patch:** 631  **Patch date:** 12-02
**Previous list:** `Outstanding Task List_Patch630_12_02.md`
**Same change set:** API patch 83. Branch `impeccable-11-09`. No migration.

## Completed by this patch

- People's small pictures, cached in the browser, with a hover card; also in the composer.
- WorkStream: Entry Context stays in view and follows the selected entry.
- Edit note takes the cursor; the blue box stays while another program is used; Save note is off until something changes.
- "Leave without saving?" also for menu items, open items, a contact's tabs, Back, the filters and another entry.
- Yellow bar for the selected entry, muted one under the pointer. Close buttons are a bright X.
- Tasks shows at once from what was already read; a task card opens filled.
- The words in the new task box ("Enter Task details (Enter saves)") are the requester's own change.

### Checks

- `pnpm check` and `pnpm build:web`: see the final report. Headless Chrome with made-up records: every item above.
- **Not tried** signed in, with real photos, or in a popped-out window.

## Known limits

- The first time a computer shows a person's picture, the full photo is read once.
- The composer is outside the questions: its text is kept as a draft.

## Later

- Stage 3 steps 3 and 4. Stage 4: review. Stage 5: FB-0021.
