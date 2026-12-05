# Outstanding Task List: Web Patch 655

<small>Version 1.0</small><br>
<small>Updated Dec 4, 2026 11:34pm</small>

**Track:** Web  **Version:** 1.1.5  **Patch:** 655  **Patch date:** 12-04
**Previous list:** `Outstanding Task List_Patch654_12_04.md`
**Same deploy as:** API patch 103, repository patch 118 (migration 118). Web patch 654 is not committed yet; this patch sits on top of it.

## Completed by this patch

- **Billing plan line labels (the requester, Dec 4, 2026, reviewing `billing-plan-lines`):**
  - A label still as KR Homebase wrote it ("Phase 2") is renumbered by its place when lines move, so the new first line reads "Phase 1" (`renumberDefaultLabels`, `moveDraftLine` in `billingPlanDraft.ts`).
  - A label the person typed ("Phase I", "Phase 1 - Exhibit A", "Exhibit C: deed") is never changed.
  - Taking a line off renumbers the default labels too (`removeDraftLine`). The requester asked about moving only; removing leaves the same kind of gap, so it follows the same rule.
- **Hover on the plan form's buttons** (`billing-plan-dialog`):
  - Add fills with Ledger Slate and white text.
  - The move and remove icon buttons get a Shell Mist background and a Warm Camel border.
  - Cancel gets a Shell Mist background and a Ledger Slate border.
  - Save Changes brightens a little and lifts with a 1px shadow.
  - All show the pointer hand; a disabled button does not change.
- **The tour flag on hover:** `TrainerHelpButton` shows `tour-flag-teal-shaded` under the pointer or with keyboard focus. This applies to every tour flag.
- **The hover rule is recorded for Impeccable:**
  - `apps/web/DESIGN.md` (Components, Buttons, "Hover"; version 1.27): "Hovering over icons, and buttons should signify that they are clickable", with the look for each kind of button.
  - `components/trainer/DESIGN.md` (version 1.5) records the tour flag's hover.
  - It applies going forward: an existing button gets it when its screen is next worked on.
- Tests: `billingPlans.test.tsx` (renumbering after a move and a removal; typed labels kept).

## Immediate (the requester)

1. Deploy with API patch 103 after migration 118 (`pnpm deploy:hotDelay3`).
2. Commit.

## Open

- Not checked in the browser: the plan form needs migration 118 on the live database (the local API reads its columns, and `pnpm dev` writes the live database).
- Other screens' buttons get the hover look when each is next worked on (DESIGN.md rule). A sweep of the whole app needs the requester's approval (root `AGENTS.md`, Impeccable rule 3).
