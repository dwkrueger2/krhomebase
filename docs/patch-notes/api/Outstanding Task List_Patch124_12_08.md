# Outstanding Task List: API Patch 124

<small>Version 1.0</small><br>
<small>Updated Dec 8, 2026 6:09pm</small>

**Track:** API  **Version:** 1.2.0  **Patch:** 124  **Patch date:** 12-08
**Previous list:** `Outstanding Task List_Patch123_12_08.md`
**Same change set:** web patch 688 and repository patch 147. No migration.
**Asked for:** the requester, Dec 8, 2026: suggested tasks' defaults become a user setting (voice notes plan question 5), and "Lets implement this in user settings."

## Completed by this patch

- **Contracts `preferences.ts`:** `SuggestedTaskDefaultsPreference` (`assignToMeWhenNoStaff`, `dueInBusinessDays` 1 to 30), `SUGGESTED_TASK_DUE_DAYS_MIN` and `_MAX`, `DEFAULT_SUGGESTED_TASK_DEFAULTS` (true, 2), and `suggestedTaskDefaults` on `UserPreferences`.
- **`preferences/rules.ts`:** `PREFERENCE_FIELDS` maps it to the new key `task-defaults` in `user_preference` (one row per person and key; no migration).
- `openapi.json` rewritten. The preferences route is not open to outside tools, so `tool-calls.json` is unchanged.
- `apps/api/AGENTS.md` 2.18 (the key list).

## Checks

- `preferences.test.ts`: the full replies include the default; a save writes key `task-defaults`; 0 and 31 days are refused with 422. Contracts `preferences.test.ts` checks the default.
- `pnpm check`: see web list 688.

## Immediate (the requester)

1. Commit with web patch 688 and repository patch 147.
2. Deploy the API before the web (`pnpm deploy:hotDelay3` does).

## Open

- V3d: the note-cleanup reply's `tasks` are not yet shown as suggestions (web).
