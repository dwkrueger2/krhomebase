# Top Bar Timer and Fresh Data Plan

<small>Version 1.0</small><br>
<small>Updated Dec 9, 2026 10:12am</small>

Repository patch 149, API patch 126, web patch 692, migration 149. Built.

## 1. What was asked

The requester, Dec 9, 2026, about the top bar timer (`data-kr-id="TopTitleBar" data-kr-action="timer-press"`): "it plays, it counts, but it doesn't ever shut off. We never really hooked it up to create a billing entry or pause or reset."

Then: "After this I want to make sure users are getting upto date data. Such as when users in one place make a workstream entry or update a user that we have open... Be careful about efficiency... I noticed the workstream was not getting updated without a refresh."

## 2. The requester's decisions (Dec 9, 2026)

1. **One control.** The two timer buttons are merged: ▶/❚❚ with the clock and the client, and ▾ for the list.
2. **Timer notes per person, apart from the WorkStream.** A simple rich text box on each timer, listed in User Settings as open timer notes, kept through sign-out and server updates (so a migration), and turned into a WorkStream entry or a time entry.
3. **After a WorkStream entry or time entry is saved from a timer,** "Discard timer and note?" with Yes, No and Cancel. No keeps the timer and remembers what it was turned into.
4. **Auto-pause is a user setting:** after 8 hours and at 2:30 AM (Central Time) by default; the person is told ("Auto-paused at the 2:30 AM limit. See User Settings"). Pause on sign-out is a third setting, off by default.
5. **No keyboard shortcut.**
6. **Timers are saved on the server with their notes,** read on load and through the change feed ("Make it part of the refresh package").

## 3. What was built

### Timers (migration 149, API patch 126, web patch 692)

- **Table `user_timer`** (migration 149): one row per open timer of one person, with its note. A discarded timer is deleted with its note.
- **API `src/features/timers/`:** `GET` and `PUT /v1/me/timers` (staff roles, own timers only, closed to tools). The PUT saves only the changed timers and deletes the removed ones in one batch with its audit row (resource `timers`, ids and counts only, never a note). At most 20 open timers (`TIMERS_LIMIT`). Before the migration both answer 503 `TIMERS_UNAVAILABLE` and the web app keeps working from the browser copy.
- **Change area `timers`:** `GET /v1/changes` tells a person of their own timer saves only (another tab or device), never another person's.
- **Preference `timerAutoPause`** (key `timers`): after hours (Off, 4, 6, 8, 10, 12), the clock time, on sign-out.
- **Web:** `timerStore.client.ts` is one store for the page (saved after a short wait, retried after a failure; a copy without notes in `localStorage` so the bar draws at once; timers kept before this patch move to the server once). `TopBarTimers` is the one control and its panel (client and matter, the clock with −6 and +6 minutes, Pause and Resume, Reset, the note in `RichNoteEditor`, Make time entry, Start WorkStream entry, Discard, the other timers). `useTimerActions` holds the dialogs both screens use. User Settings → **Timers** has `TimerNotesCard` (the open timers and notes) and `TimerAutoPauseCard`.
- **Start WorkStream entry** fills the Workstream section's composer with the timer's client, matter and note (`composerSeed.client.ts`); a send from it asks "Discard timer and note?".

### Fresh data (API patch 126, web patch 692)

- **New change areas:** `workstream` (resource `workstream`, with the entry's client), `tasks` (resource `tasks`: the tasks and the WorkStream, with the client) and `users` (resources `users` and `role-sets`). Contracts `knownChanges` drops an area a page does not know, so a future area never breaks an older page.
- **No extra polling.** Every screen listens to the one 30-second change feed (`ChangeFeedHost`), which asks nothing while the tab is hidden. A screen reads only its first page again, and only when the news names its area (and its client).
- **Workstream section and a client's WorkStream tab:** the first page is read again quietly and merged (`freshEntries.ts`, `mergeFreshEntries`): new entries on top, changed ones replaced, deleted ones gone, older pages kept, the entry open in place with a change untouched, and nothing redrawn when nothing changed.
- **Tasks:** the open list is read again behind the list on show, never while the person's own change is on its way or an Undo is showing.
- **Users:** the Users list and an open user read the users again; an open user with unsaved work is not read again, and a form with no changes takes the newer values.

## 4. Not done

- Contacts, leads and billing were already fresh (web patch 676); unchanged.
- The Tasks record panel's open card and a lead's notes are not read again on news.
- The timer's note is not kept with a time entry when the entry dialog is cancelled; the timer keeps it.
- A page built before web patch 692 refuses a change answer holding a new area (the zod list). Deploy the API and the web together (`pnpm deploy:hotDelay3`); a page left open from before loses only its change news until it is reloaded.
