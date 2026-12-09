# Outstanding Task List: Web Patch 689

<small>Version 1.0</small><br>
<small>Updated Dec 8, 2026 7:12pm</small>

**Track:** Web  **Version:** 1.1.5  **Patch:** 689  **Patch date:** 12-08
**Previous list:** `Outstanding Task List_Patch688_12_08.md`
**Same change set:** API patch 125 and repository patch 148. No migration.
**Asked for:** the requester, Dec 8, 2026: "In data-kr-id="user-task-defaults-KRModuleCard" let the user set the task to another user or task default." Then: "Allow user to select default multiple user assignment."

## Completed by this patch

- **Task defaults** (`TaskDefaultsCard`, `data-kr-id="user-task-defaults-KRModuleCard"`): the tick box "Assign a suggested task to me" is now a choice, "When the note names no staff member, assign the task to":
  - **Me** (the default);
  - **These people**: each person a chip with a remove button, and a list to add one more ("Choose a person...", then "Add another person..."; up to 10); choosing a person turns this choice on; the staff list comes from `useTaskStaff` (read once per page); a person no longer listed shows as "A user no longer listed" so they can be removed;
  - **My task default**, naming what the Task Settings card says ("me" or "nobody").
- Save Changes stays off while These people has nobody, with the reason under the fields. The sample line names who would get the task.
- Rules in `taskDefaults.ts`: `taskDefaultsDraft` (people kept only with These people), `taskDefaultsPeopleProblem`, `staffName`, `assignedWords`; `taskDefaultsChanged` compares the choice and the people in order.
- `apps/web/AGENTS.md` 4.47.

## Checks

- `preferences.test.tsx`: the rules above, and the card drawn with two people chosen (the three choices, two chips, the Add list). `dashboard.test.tsx` and `theme.test.tsx` fixtures updated.
- `pnpm check` passed (contracts 110, tool kit 48, documents 51, API 1762, external API 5, sandbox 163, Feedback Viewer 56, web 1189), then the card's render test was added and passed on its own (web 1190).
- **Not seen in the browser:** the in-app browser's sign-in had ended, and signing in needs the Cloudflare check and Google. Checked only by the render test.

## Immediate (the requester)

1. Commit with API patch 125 and repository patch 148.
2. Deploy the API first, then the web (`pnpm deploy:hotDelay3`). No migration.
3. Look at User Settings → Preferences → Tasks → Task defaults (choose These people, add two people, remove one; Undo).

## Open

- Carried from list 688: V3d (suggested tasks in the task strip, using the Task defaults); choose the probable chip at `/test/note-chips`; the WIP plan's questions; whether to remove the `/test/user-settings` mockup; the editor tour's note step; no help tour for User Settings yet; the items carried from list 687.
- The mockup at `/test/user-settings` still shows the old tick box (it keeps its own copy of the rules).
