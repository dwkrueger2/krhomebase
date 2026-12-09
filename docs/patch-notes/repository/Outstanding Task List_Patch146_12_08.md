# Outstanding Task List: Repository Patch 146

<small>Version 1.0</small><br>
<small>Updated Dec 8, 2026 1:53pm</small>

**Track:** Repository  **Version:** 1.2.0  **Patch:** 146  **Patch date:** 12-08
**Previous list:** `Outstanding Task List_Patch145_12_08.md`
**Same change set:** API patch 123 and web patch 687 (voice notes stage V3b). No migration.

## Completed by this patch

- `docs/20_Voice_Notes_Plan.md` 1.4:
  - V3b marked built, with an "As built" list: the existing fuzzy thresholds, one undo step per approved chip, the row under the note, the jag's left space, the several-word match, Not a name, and what was checked;
  - questions 5 (task defaults become a user setting; mockup `/test/user-settings`) and 6 (the thresholds in use) answered;
  - V3d's defaults now point to the person's Task defaults.
- Root `AGENTS.md` 2.71: the plan's line says V3b is built and names the mockup.

## Checks

- `pnpm check`: see web list 687.

## Immediate (the requester)

1. Commit with API patch 123 and web patch 687.
2. Decide the User Settings mockup's questions (`/test/user-settings`).

## Open

- Deploy of patch 144's GPT Worker, API 122 and web 685 (list 144), if not yet done; API 123 and web 687 follow it.
- Voice notes V2, V3c, V3d, V4 and V5 (`docs/20_Voice_Notes_Plan.md`).
- Carried from patch 143: training plan questions 5 and 6; Module 1's tests need stage 2; Data Import still checks duplicates its own way.
