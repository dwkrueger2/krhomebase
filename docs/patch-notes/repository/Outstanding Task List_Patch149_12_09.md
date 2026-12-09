# Outstanding Task List: Repository Patch 149

<small>Version 1.0</small><br>
<small>Updated Dec 9, 2026 10:12am</small>

**Track:** Repository  **Version:** 1.2.0  **Patch:** 149  **Patch date:** 12-09
**Previous list:** `Outstanding Task List_Patch148_12_08.md`
**Same change set:** API patch 126 and web patch 692. Migration 149.
**Asked for:** the requester, Dec 9, 2026: the top bar timer "doesn't ever shut off. We never really hooked it up to create a billing entry or pause or reset", then "make sure users are getting upto date data ... I noticed the workstream was not getting updated without a refresh."

## Completed by this patch

- `docs/22_Top_Bar_Timer_Plan.md` (new): the requester's decisions and what was built.
- Migration `docs/Schema_9.0/migrations/Migration_Patch149_12_09_user_timer.sql` (new): table `user_timer`. Not applied.
- Root `AGENTS.md` 2.73: docs/22 under Important Documentation.

## Not done

- Schema 9.0 pages are regenerated after the migration is applied (`docs/Schema_9.0/README.md`, "Regenerating").

## Checks

- See web list 692.

## Immediate (the requester)

1. Apply migration 149 (the Apply and Verify blocks are in the migration file's header).
2. Deploy the API and the web together: `pnpm deploy:hotDelay3`.
3. Commit with API patch 126 and web patch 692.
