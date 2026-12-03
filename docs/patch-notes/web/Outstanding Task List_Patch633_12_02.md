# Outstanding Task List: Web Patch 633

<small>Version 1.0</small><br>
<small>Updated Dec 2, 2026 8:32pm</small>

**Track:** Web (`apps/web/package.json`)
**Version:** 1.1.5  **Patch:** 633  **Patch date:** 12-02
**Previous list:** `Outstanding Task List_Patch632_12_02.md`
**Same change set:** API patch 84. Branch `impeccable-11-09`. No migration.

## Completed by this patch

- Person card: from a writer's picture or name, and wherever a person's link is followed. Copy buttons beside the email, phone and street address.
- More filters: one button with a hover menu.

### Checks

- `pnpm check` and `pnpm build:web`: see the final report. Headless Chrome with made-up records: the card beside the entries, an entry clicked while it is open, the X, a narrow screen, every part of the menu, the address.
- **Not tried** signed in, with real photos, by touch, or in a popped-out window.

## Known limits

- The Employee File link of another person opens the Users list, not that person's page.
- The filters are not remembered after the page is loaded again.
- Comments cannot tag people yet, so Mentions me looks at notes only.

## Later

- Stage 3 steps 3 and 4. Stage 4: review. Stage 5: FB-0021.
