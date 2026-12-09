# Outstanding Task List: API Patch 125

<small>Version 1.0</small><br>
<small>Updated Dec 8, 2026 7:12pm</small>

**Track:** API  **Version:** 1.2.0  **Patch:** 125  **Patch date:** 12-08
**Previous list:** `Outstanding Task List_Patch124_12_08.md`
**Same change set:** web patch 689 and repository patch 148. No migration.
**Asked for:** the requester, Dec 8, 2026: "In data-kr-id="user-task-defaults-KRModuleCard" let the user set the task to another user or task default." Then: "Allow user to select default multiple user assignment."

## Completed by this patch

- **Contracts `preferences.ts`:** `SuggestedTaskDefaultsPreference` replaces `assignToMeWhenNoStaff` with `assignWhenNoStaff` (`me`, `users` or `task-default`; `SUGGESTED_TASK_ASSIGN_CHOICES`, `SuggestedTaskAssignChoice`) and `assignUserIds` (the people for `users`: 1 to 10, `SUGGESTED_TASK_MAX_USERS`, each once; empty for the other two). `DEFAULT_SUGGESTED_TASK_DEFAULTS` is me, nobody listed, 2 days. Same key `task-defaults`; no migration.
- A row saved with API patch 124 (`assignToMeWhenNoStaff`) no longer fits, so it reads as the default (the preferences rule for a value no longer allowed): me and 2 days. The day count saved then is lost; the person sets it again.
- `openapi.json` rewritten. The preferences route is not open to outside tools, so `tool-calls.json` is unchanged.
- `apps/api/AGENTS.md` 2.19 (Preferences, the key list).

## Not done

- The API does not check that `assignUserIds` are active staff users: only the suggested tasks (stage V3d, not built) read the preference, and they will check the people when a task is made, as `POST /v1/tasks` does (`TASK_ASSIGNEE_NOT_FOUND`).

## Checks

- `preferences.test.ts`: a save writes key `task-defaults`; 0 and 31 days are refused; several people are saved; `users` with nobody, people without `users`, a repeated person and an unknown choice are refused with 422. Contracts `preferences.test.ts` checks the default.
- `pnpm check`: see web list 689.

## Immediate (the requester)

1. Commit with web patch 689 and repository patch 148.
2. Deploy the API first (`pnpm deploy:hotDelay3` deploys the API before the web). No migration.

## Open

- Stage V3d (the suggested tasks) reads this preference.
