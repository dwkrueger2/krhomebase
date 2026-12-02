# Outstanding Task List: Web Patch 620

<small>Version 1.0</small><br>
<small>Updated Dec 2, 2026 12:42pm</small>

**Track:** Web (`apps/web/package.json`)
**Version:** 1.1.5  **Patch:** 620  **Patch date:** 12-02
**Previous list:** `Outstanding Task List_Patch619_12_02.md` (another session, not committed when this was written)
**Same change set:** none. Branch `impeccable-11-09`. No API change, no migration.

## Completed by this patch

- **Feedback pop-out, title:** the suggested title can be sent as it is, or changed. An empty title still cannot be sent.
- **Feedback pop-out, cursor:** it starts on the line just below "Problem Statement:", so typing and the first Pick from page land there. The same after Send and Clear. A cursor the person moves stays where they put it.
- `apps/web/AGENTS.md` (Homebase Feedback).

### Checks

- `feedbackTemplate.test.ts` (two new tests); `pnpm check`: see the final report.
- The real form in headless Chrome, outside the app: cursor on opening, two picks, undo, a pick at the end of the text, the suggested title, Clear, a pick after Clear. Nothing was sent.
- Not tried in the signed-in pop-out window.

## Immediate (the requester)

- Commit, then `pnpm.cmd deploy:hot`. Open Feedback and press Pick from page.
