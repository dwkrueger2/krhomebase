# Outstanding Task List: Web Patch 613

<small>Version 1.0</small><br>
<small>Updated Dec 2, 2026 11:21am</small>

**Track:** Web (`apps/web/package.json`)
**Version:** 1.1.5  **Patch:** 613  **Patch date:** 12-02
**Previous list:** `Outstanding Task List_Patch612_12_02.md`
**Same change set:** repository patch 89 and API patch 76. Branch `impeccable-11-09`. No migration.

## Completed by this patch

- **FB-0018, top bar:**
  - Title, search and buttons on one row; the breadcrumb on the row below.
  - **Timer:** start, pause and resume; "+ Start new timer" on hover, with client, matter and the two run choices. Kept in this browser only (the requester's choice).
  - **Time Entry:** blinks while a paused timer holds time; opens My timers (Pause or Resume, Make Time Entry, Discard). Make Time Entry opens the billing dialog with matter, date and hours.
  - **Create new:** client or contact, matter, lead, workstream note, each through the screens that exist.
- The two old GPT editors and their shared pieces are removed.
- Pay link dates on the Billing screen are Dallas dates.
- `apps/web/AGENTS.md` 3.79.

### Checks

- `features/timers/timers.test.tsx` and the changed tests.
- **Not tried in a browser:** the screens need your sign-in.

## Immediate (the requester)

1. Restart `pnpm dev`.
2. Try the timers, Make Time Entry (Cancel it unless the time is real: it saves to live billing) and each Create new choice.
3. Set FB-0018's status in the Feedback Viewer.

## Later

- **Tasks:** open on the tagged user's tasks.
- A Suggest button inside the billing area's time entry dialog.
- The billing note in the client tab's WorkStream and the entry dialog.
