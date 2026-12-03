# Outstanding Task List: API Patch 89

<small>Version 1.0</small><br>
<small>Updated Dec 3, 2026 12:07am</small>

**Track:** API (`apps/api/package.json`)
**Version:** 1.2.0  **Patch:** 89  **Patch date:** 12-03
**Previous list:** `Outstanding Task List_Patch088_12_02.md`
**Same change set:** repository patch 100 (migration 100) and web patch 638. Branch `impeccable-11-09`.

## Completed by this patch

- A task's description may hold bold words, links and tags (`descriptionHtml`), cleaned by the new `cleanNoteHtml`. `description` keeps the plain words.
- **WorkStream notes use the same stronger cleaner** (the requester, Dec 3, 2026). The old one let a tag such as `<img/src=x/onerror=...>` through, so pasted text or an outside tool could store a script. It cleans when saving and when answering, so older notes are clean too. It is in `packages/contracts`, used by the API and the screens.
- The WorkStream entry made for a client's task gets the same note.
- The tool sandbox answers the new field, so its test follows `openapi.json`.

### Checks

- `pnpm check` passed: contracts 82, tool kit 32, documents 39, API 1425, external API 5, sandbox 151, Feedback Viewer 54, web 904 tests. `pnpm build:web` passed.
- 60,000 made-up notes meant to break the cleaner were drawn in Chrome: nothing but the allowed tags and attributes came out.

## Deploy

1. Migration 100 first. `pnpm dev` reads the same database, so it is needed for local work too.
2. The API and web together (`pnpm deploy:hot`), then `pnpm deploy:sandbox`.

## Known limits

- A picture pasted into a note is not kept. No saved note has one (checked read-only, Dec 3, 2026: of 31 formatted notes, none has a picture, table, heading, `onerror` or `onload`).
- The links a note may have are web, email and file links.
