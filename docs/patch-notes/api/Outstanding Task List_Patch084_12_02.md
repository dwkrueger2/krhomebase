# Outstanding Task List: API Patch 84

<small>Version 1.0</small><br>
<small>Updated Dec 2, 2026 8:32pm</small>

**Track:** API (`apps/api/package.json`)
**Version:** 1.2.0  **Patch:** 84  **Patch date:** 12-02
**Previous list:** `Outstanding Task List_Patch083_12_02.md`
**Same change set:** Web patch 633. Branch `impeccable-11-09`. No migration.

## Completed by this patch

- WorkStream lists filter by who entered an entry, who is assigned or on its tasks, who its note tags, when, and open tasks.

### Checks

- `pnpm check`: see the final report. Tests cover each filter, two together, both stored time formats, and a bad date.

## Later

- Mentions are found by searching the note's text. A mentions table is worth it when alerts come (stage 4).
