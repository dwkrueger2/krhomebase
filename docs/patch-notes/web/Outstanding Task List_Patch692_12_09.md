# Outstanding Task List: Web Patch 692

<small>Version 1.0</small><br>
<small>Updated Dec 9, 2026 10:13am</small>

**Track:** Web  **Version:** 1.1.5  **Patch:** 692  **Patch date:** 12-09
**Previous list:** `Outstanding Task List_Patch691_12_09.md` (another fork's, the note-chip flags)
**Same change set:** API patch 126 and repository patch 149. Migration 149.
**Asked for:** see repository list 149 (the top bar timer, saved with its notes; fresh WorkStream, Tasks and Users data). Plan: `docs/22_Top_Bar_Timer_Plan.md`.

## Completed by this patch

- **The timer control** (`TopBarTimers`): one control (▶/❚❚ with the clock and the client; ▾ for the panel). The panel: Settings, + Start new timer, the chosen timer (client and matter with Change, the clock with −6 min and +6 min, Pause or Resume, Reset after "Reset this timer?"), the auto-pause notice, the note (`RichNoteEditor`, `timer-note`), what it was turned into (Forget), Make time entry, Start WorkStream entry, Discard, and the other timers. Closes after 10 minutes idle.
- **Saved on the server** (`timerStore.client.ts`, `api.client.ts`): one store for the page, saved after a short wait and retried; read on load, on `timers` news and on another tab's change; a copy without notes in `localStorage`; timers kept before move to the server once.
- **Auto-pause** (`timers.ts` `applyAutoPause`): the hours limit, the Central Time clock, and before a sign-out (`addBeforeSignOut` in `forcedLeave.ts`); the ▾ turns orange while a timer was auto-paused.
- **Make time entry** opens `EditTimeAndFeeDialog` with the date the timer started and the note's words; **Start WorkStream entry** fills the Workstream composer (`composerSeed.client.ts`, `useWorkstreamComposer`, `useWorkstreamDraft.startWith`). After either is saved: "Discard timer and note?" (Yes, No, Cancel).
- **User Settings → Timers:** `TimerNotesCard` (each open timer, its time and note: make entry, WorkStream, Copy, Discard) and `TimerAutoPauseCard` (Save Changes in Signal Orange, Undo, `useReportUnsavedChanges`). `choosePreferenceItem` opens the item from the top bar's Settings.
- **Fresh data:** `freshEntries.ts` (`mergeFreshEntries`); `useCommunicationsFeed` (`keepWsid` from `CommunicationsPanel`) and `ClientWorkstreamTab` read their first page again on `workstream` news; `useTaskList` on `tasks` news (behind the list on show); `UsersAndInvitesPage` and `UserEditPage` on `users` news (not while unsaved work is on the page; `UserDetailCard` takes newer saved values into a form with no changes). `features/changes/api.client.ts` drops an area it does not know (`knownChanges`).
- The overview tour's tools step names the merged control.
- `apps/web/AGENTS.md` 4.50.

## Not done

- The Tasks card in the record panel, a lead's notes and the Leads list's lead in its editor are not read again on news.
- A timer's note goes into the time entry's description as plain words (no formatting).

## Checks

- Vitest: `timers.test.tsx` (note, adjust, reset, link, description, auto-pause by hours, clock and sign-out, the entry date, the saved round trip, the top bar), `preferences.test.tsx` (12 cards, the Timers item and request, the clock words), `freshEntries.test.ts`.
- Web, API and contracts type checks pass. `pnpm check`: run at the end of this change; result in the chat.
- Not checked in the browser with saves: `pnpm dev` writes the live database.

## Immediate (the requester)

1. Apply migration 149, then `pnpm deploy:hotDelay3` (API and web together).
2. Try it: start a timer, write a note, make a time entry and a WorkStream entry from it; in a second browser, add a WorkStream entry and see it appear within 30 seconds.
3. Commit with API patch 126 and repository patch 149.
