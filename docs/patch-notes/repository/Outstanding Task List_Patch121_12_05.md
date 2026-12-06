# Outstanding Task List: Repository Patch 121

<small>Version 1.0</small><br>
<small>Updated Dec 5, 2026 6:39pm</small>

**Track:** Repository  **Version:** 1.2.0  **Patch:** 121  **Patch date:** 12-05
**Previous list:** `Outstanding Task List_Patch120_12_05.md`
**Same change set:** web patch 659. No API change.

## Completed by this patch

- **`apps/test`, the place for screens still being designed** (the requester, Dec 5, 2026). A private workspace package (`@krhomebase/test`, `apps/test/README.md`) so React, its types and Vitest resolve from its own folder; `pnpm-lock.yaml` gains its importer.
  - `apps/web` reaches it with `@test/...` (tsconfig paths, the Vite and Vitest aliases, React deduped) through a lazy import behind `process.env.NODE_ENV === 'development'`; `pnpm build` leaves it out.
  - Its tests run with `apps/web`'s (`vitest.config.ts`), and Tailwind reads its classes (`globals.css`, `@source`).
  - When a screen is finished it moves into `apps/web` and its folder is removed.
- Guide: root `AGENTS.md` 2.52 (Current Project Shape, dependency direction).

## Immediate (the requester)

1. Deploy with web patch 659 (`pnpm deploy:hotDelay3`). No migration.
2. Commit, including `apps/test/` and `pnpm-lock.yaml`.

## Open

- Carried from repository patch 120: see that list.
