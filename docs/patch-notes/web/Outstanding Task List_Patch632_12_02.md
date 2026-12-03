# Outstanding Task List: Web Patch 632

<small>Version 1.0</small><br>
<small>Updated Dec 2, 2026 8:18pm</small>

**Track:** Web (`apps/web/package.json`)
**Version:** 1.1.5  **Patch:** 632  **Patch date:** 12-02
**Previous list:** `Outstanding Task List_Patch631_12_02.md`
**Same change set:** web only. Branch `impeccable-11-09`. No migration.

## Completed by this patch

- People's pictures show: the saved contact list keeps which account a contact belongs to (`linkedUserId`). A list saved before is read in full once.
- The hover picture is 72 pixels.
- A double-click on a note's text edits it, in the feed and in an opened entry.

### Checks

- `pnpm check` and `pnpm build:web`: see the final report. Headless Chrome with made-up records; the saved list by a test.
- **Not tried** signed in, with real photos.

## Waiting for the requester

- The person card (who sees what) and More filters.

## Later

- Stage 3 steps 3 and 4. Stage 4: review. Stage 5: FB-0021.
