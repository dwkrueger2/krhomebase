# Outstanding Task List: Web Patch 682

<small>Version 1.0</small><br>
<small>Updated Dec 7, 2026 2:08pm</small>

**Track:** Web  **Version:** 1.1.5  **Patch:** 682  **Patch date:** 12-07
**Previous list:** `Outstanding Task List_Patch681_12_07.md`
**Same change set:** none; web patch 681 was committed before it (42a0f16). No API change and no migration in this patch.
**Asked for:** the requester, Dec 7, 2026, about the entry dialog's create mode, which no screen used after web patch 681: "Remove it".

## Completed by this patch

- **The entry dialog's create mode is removed.** `WorkstreamEntryDialog` only shows and edits a saved entry. `activity` is never null. These are gone: `onCreate`, `matters`, `defaultMatterId`, `WorkstreamEntryCreateInput`, the Matter row, the new entry's title line and its styles.
- New entries are written in a composer: the Workstream section, or the composer on a client's WorkStream tab (web patch 681).
- "Leave without saving?" no longer counts a matter change: `workstreamEntryChanged` takes no `matterId`. Its test in `clientWorkstream.test.tsx` was changed to match.
- `apps/web/AGENTS.md` 4.41 (Communications, "One composer" bullet).

## Checks

- `pnpm check` passed: web 1081 tests, API 1730, and every other package, type check included.
- Not checked in the browser. No screen opened the removed mode. Viewing and editing an entry use the same code as before.

## Immediate (the requester)

1. Commit.
2. Deploy: `pnpm deploy:hotDelay3`. It carries web patch 681 too if that is not live yet. No migration.
3. On krhomebase.com: open an entry on a client's WorkStream tab, edit its note, then close it.

## Open

Carried from list 681:

- **Decision (help tour):** raise the editor tour's version (so people see it again) or not. This is the requester's choice.
- Entry Context layout polish on the client tab.
- From list 680:
  - The feed tour's version.
  - Leads has no tour.
  - The contact editor's tour does not name the Lead search.
