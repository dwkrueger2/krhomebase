# Outstanding Task List: API Patch 126

<small>Version 1.0</small><br>
<small>Updated Dec 9, 2026 10:12am</small>

**Track:** API  **Version:** 1.2.0  **Patch:** 126  **Patch date:** 12-09
**Previous list:** `Outstanding Task List_Patch125_12_08.md`
**Same change set:** web patch 692 and repository patch 149. Migration 149 goes first.
**Asked for:** see repository list 149 (the top bar timer, saved with its notes; fresh WorkStream, Tasks and Users data).

## Completed by this patch

- **Timers** (`src/features/timers/`, new): `GET` and `PUT /v1/me/timers`, staff roles, own timers only, closed to tools; one batch with its audit row (resource `timers`, never the note); notes cleaned with `cleanNoteHtml`; at most 20 (`TIMERS_LIMIT`), an id held by another person refused (`TIMERS_ID_TAKEN`); 503 `TIMERS_UNAVAILABLE` before migration 149. Shapes in contracts `timers.ts`.
- **Preference `timerAutoPause`** (key `timers`): after hours, clock time, on sign-out; defaults 8, 02:30, off.
- **Changes:** area `timers` (the asking person's own rows only, `OWN_RESOURCE_AREAS`); areas `workstream` (with the entry's client, also none), `tasks` (tasks and the WorkStream) and `users` (users and role sets; users also still contacts). Contracts `knownChanges` lets a browser drop an area it does not know.
- `openapi.json` rewritten. No route open to tools changed, so `tool-calls.json` is unchanged.
- `apps/api/AGENTS.md` 2.20: Timers section and the change areas.

## Not done

- Nothing reads the timers but the person's own pages.

## Checks

- `timers.test.ts` (read, save, delete, limits, other person's id, the audit row without the note, 503 without the table), `changes.test.ts` (own timer rows only; the WorkStream, tasks and users mapping), `preferences.test.ts`. `pnpm check`: see web list 692.

## Immediate (the requester)

1. Apply migration 149 first, then `pnpm deploy:hotDelay3` (API and web together: an older web page refuses a change answer holding the new areas).
