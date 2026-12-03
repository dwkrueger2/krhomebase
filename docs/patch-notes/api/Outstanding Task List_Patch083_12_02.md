# Outstanding Task List: API Patch 83

<small>Version 1.0</small><br>
<small>Updated Dec 2, 2026 7:48pm</small>

**Track:** API (`apps/api/package.json`)
**Version:** 1.2.0  **Patch:** 83  **Patch date:** 12-02
**Previous list:** `Outstanding Task List_Patch082_12_02.md`
**Same change set:** Web patch 631. Branch `impeccable-11-09`. No migration.

## Completed by this patch

- A task's people are read in the same query as the task: one trip to the database instead of two, for the Tasks list, a task, and the tasks under WorkStream entries.
- When the deploy window must be read, the sign-in check starts at the same time instead of after it. One request, one check; never shared between requests.
- Two comments saved in the same millisecond are listed in the order they were saved (they came in a random order, which also made one test fail now and then).

### Checks

- `pnpm check`: see the final report. A new test counts the sign-in checks.
- **Not measured** on the live server yet.
