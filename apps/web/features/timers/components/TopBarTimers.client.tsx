'use client'
// file: apps/web/features/timers/components/TopBarTimers.client.tsx
/**
 * The top bar's timer (FB-0018, web patch 613; one control with a note since web patch 692, plan
 * `docs/22_Top_Bar_Timer_Plan.md`; the requester, Dec 9, 2026: "it plays, it counts, but it doesn't ever shut off. We
 * never really hooked it up to create a billing entry or pause or reset"). Passed to the frame by `app/page.tsx`, so
 * the frame holds no feature code. Desktop only, as before.
 *
 * One control, two parts:
 *  - **The press** (`timer-press`): starts a timer, pauses the running one, or runs the paused one again. It shows the
 *    running timer started last, else the one used last, with its client.
 *  - **The ▾** (`timer-list`): opens the panel. It blinks while a paused timer holds time, and is orange while a timer
 *    was paused by itself (auto-pause) and not looked at yet.
 *
 * The panel shows one timer (the current one, or the one chosen below):
 *  - its client and matter with **Change**; the clock with **−6 min** and **+6 min**; Pause or Resume; **Reset** (asks);
 *  - the orange notice "Auto-paused at the 8-hour limit. See User Settings" with **OK**, while it was paused by itself;
 *  - its **note** (the one note editor, `RichNoteEditor`), saved with the timer for this person on the server;
 *  - **Make time entry**, **Start WorkStream entry** and **Discard** (`useTimerActions`); after an entry is saved the
 *    person is asked "Discard timer and note?" (Yes, No, Cancel);
 *  - the other timers, each a row to show it, and **+ Start new timer** (20 at most).
 *
 * Timers are kept on the server with their notes (`timerStore.client.ts`, `PUT /v1/me/timers`), so they survive a
 * sign-out, a deploy and another computer.
 */

import { autoPauseWords } from '@krhomebase/contracts'
import { useRef, useState } from 'react'
import { U6ConfirmationDialog } from '@/components/dialogs/U6ConfirmationDialog.client'
import { useDismissablePopup } from '@/components/ui/useDismissablePopup.client'
import RichNoteEditor from '@/features/communications/components/RichNoteEditor.client'
import { usePreferences } from '@/features/preferences/PreferencesProvider.client'
import { L } from '@/lib/KRUtilities'
import { adjustTimer, BLANK_CHOICE, clockText, currentTimer, elapsedMs, hasPausedTime, isRunning, linkTimer, pauseTimer, resetTimer, resumeTimer, setTimerNote, type Timer } from '../timers'
import { canStartTimer } from '../timerStore.client'
import { useTimerActions } from '../useTimerActions.client'

export { entryDate } from '../useTimerActions.client'

/** Color, type, border, and general-esthetic utilities. */
const STYLES = {
  control: 'rounded-[2px] border border-white/[.12] bg-(--kr-theme-brand-secondary)/[.34] text-[12px] font-bold text-white',
  part: 'cursor-pointer border-0 bg-transparent text-white hover:bg-white/[.12] focus-visible:outline-2 focus-visible:outline-white/70',
  divider: 'border-l border-white/[.18]',
  running: 'border-(--kr-theme-sync-current)',
  blink: 'text-(color:--kr-theme-orange) motion-safe:animate-pulse',
  flagged: 'bg-(--kr-theme-orange)',
  clock: 'tabular-nums',
  client: 'max-w-[150px] truncate font-semibold text-white/80',
  panel: 'rounded-[3px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) text-(color:--kr-theme-text) shadow-[0_4px_12px_rgba(0,30,58,.25)]',
  panelHeader: 'border-b border-(--kr-theme-line) text-[12px] font-extrabold',
  label: 'min-w-0 truncate text-[12.5px] font-semibold',
  bigClock: 'text-[16px] font-bold tabular-nums',
  muted: 'text-[11px] text-(color:--kr-theme-text-muted)',
  notice: 'rounded-[2px] border border-(--kr-theme-orange) bg-(--kr-theme-orange)/[.1] text-[12px] font-semibold text-(color:--kr-theme-text)',
  link: 'cursor-pointer border-0 bg-transparent p-0 text-[12px] font-bold text-(color:--kr-theme-brand-primary) underline',
  action: 'px-[6px] py-[1px] min-h-[22px] cursor-pointer whitespace-nowrap rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) text-[11px] font-bold text-(color:--kr-theme-text) hover:border-(--kr-theme-brand-primary) disabled:cursor-not-allowed disabled:opacity-60',
  primary: 'border-(--kr-theme-button-primary-background) bg-(--kr-theme-button-primary-background) text-(color:--kr-theme-text-inverse)',
  danger: 'hover:border-(--kr-theme-danger) hover:text-(color:--kr-theme-danger)',
  row: 'cursor-pointer border-0 border-t border-(--kr-theme-line) bg-transparent text-left text-[12px] text-(color:--kr-theme-text) hover:bg-(--kr-theme-muted-surface)',
  rowChosen: 'bg-(--kr-theme-muted-surface)',
  rowDot: 'size-[7px] rounded-full',
  dotRunning: 'bg-(--kr-theme-sync-current)',
  dotPaused: 'bg-(--kr-theme-line)',
  dotFlagged: 'bg-(--kr-theme-orange)',
  error: 'text-[12px] font-[600] text-(color:--kr-theme-danger)',
// b1: ' border-red-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
// b2: ' border-blue-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
// b3: ' border-green-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
// b4: ' border-purple-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
} as const

// const b1 = STYLES.b1
// const b2 = STYLES.b2
// const b3 = STYLES.b3
// const b4 = STYLES.b4

/** Padding, spacing, display, and layout utilities. */
const LAYOUT_STYLES = {
  wrap: 'relative hidden lg:block',
  control: 'min-h-[32px] inline-flex items-stretch',
  press: 'px-[8px] gap-[6px] inline-flex items-center',
  more: 'w-[26px] p-0 inline-flex items-center justify-center',
  panel: 'absolute top-[38px] right-0 z-[200] w-[400px]',
  panelHeader: 'px-[8px] py-[4px] gap-[6px] flex items-center justify-between',
  body: 'px-[8px] py-[6px] gap-[4px] grid',
  line: 'gap-[6px] flex items-center justify-between',
  group: 'gap-[4px] flex flex-wrap items-center',
  notice: 'm-0 px-[6px] py-[3px] gap-[6px] flex items-center justify-between',
  list: 'm-0 p-0 max-h-[30vh] grid list-none overflow-y-auto',
  row: 'px-[8px] py-[3px] gap-[6px] w-full grid grid-cols-[7px_minmax(0,1fr)_auto] items-center',
  message: 'm-0 px-[8px] py-[4px]',
} as const

/** Six minutes: the tenth of an hour a time entry counts in. */
const ADJUST_MS = 6 * 60_000

/** What a press on the timer does. */
export function timerPress(current: Timer | null): 'start' | 'pause' | 'resume' {
  return !current ? 'start' : isRunning(current) ? 'pause' : 'resume'
}

/** The control, its panel and its dialogs. */
export default function TopBarTimers({ userId }: { userId: string }) {
  const [open, setOpen] = useState(false)
  const [chosenId, setChosenId] = useState<string | null>(null)
  const [askReset, setAskReset] = useState<string | null>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const actions = useTimerActions({ userId, listenForEntries: true, onLeavePanel: () => setOpen(false) })
  const { timers, now, update, problem, labelOf } = actions
  const autoPause = usePreferences().data.preferences.timerAutoPause
  // The note editor's own pop-ups (tags, links) stay inside the panel; a press elsewhere closes it.
  useDismissablePopup(open, panelRef, () => setOpen(false), 10 * 60_000)

  const current = currentTimer(timers)
  const shown = timers.find((timer) => timer.id === chosenId) ?? current
  const press = timerPress(current)
  const clock = clockText(current ? elapsedMs(current, now) : 0)
  const pressWords = { start: 'Start a timer', pause: 'Pause the timer', resume: 'Resume the timer' }[press]
  const flagged = timers.some((timer) => timer.autoPaused)
  const resetting = askReset ? timers.find((timer) => timer.id === askReset) : undefined

  function pressTimer(): void {
    if (!current) {
      actions.start(BLANK_CHOICE)
      return
    }
    update((list, at) => (isRunning(current) ? pauseTimer(list, current.id, at) : resumeTimer(list, current.id, at)))
  }

  function toggle(timer: Timer): void {
    update((list, at) => (isRunning(timer) ? pauseTimer(list, timer.id, at) : resumeTimer(list, timer.id, at)))
  }

  return (
    <>
      {/* Control: the press (start, pause, resume) and the ▾ that opens the panel */}
      <div className={LAYOUT_STYLES.wrap} data-kr-element="top-bar-timer" ref={panelRef}>
        <div className={`${LAYOUT_STYLES.control} ${STYLES.control} ${press === 'pause' ? STYLES.running : ''}`}>
          <button aria-label={`${pressWords}, ${clock}`} className={`${LAYOUT_STYLES.press} ${STYLES.part}`} data-kr-action="timer-press" onClick={pressTimer} title={pressWords} type="button">
            <span aria-hidden="true">{press === 'pause' ? '❚❚' : '▶'}</span>
            <span className={STYLES.clock}>{clock}</span>
            {current?.clientId ? <span className={STYLES.client}>{labelOf(current)}</span> : null}
          </button>
          <button
            aria-expanded={open}
            aria-label={flagged ? 'My timers: a timer paused by itself' : hasPausedTime(timers) ? 'My timers: a paused timer is waiting' : 'My timers'}
            className={`${LAYOUT_STYLES.more} ${STYLES.part} ${STYLES.divider} ${flagged ? STYLES.flagged : hasPausedTime(timers) ? STYLES.blink : ''}`}
            data-kr-action="timer-list"
            onClick={() => {
              setChosenId(null)
              setOpen((was) => !was)
            }}
            title="My timers and notes"
            type="button"
          >
            <span aria-hidden="true">▾</span>
          </button>
        </div>

        {open ? (
          <div aria-label="My timers" className={`${LAYOUT_STYLES.panel} ${STYLES.panel}`} data-kr-element="timer-list-panel" role="dialog">
            {/* Header: title, User Settings and + Start new timer */}
            <div className={`${LAYOUT_STYLES.panelHeader} ${STYLES.panelHeader}`}>
              <span>My timers</span>
              <span className={LAYOUT_STYLES.group}>
                <button className={STYLES.link} data-kr-action="timer-settings" onClick={actions.openSettings} type="button">
                  Settings
                </button>
                <button className={STYLES.action} data-kr-action="timer-start-new" disabled={!canStartTimer(timers)} onClick={actions.askStart} title={canStartTimer(timers) ? 'Start another timer' : 'You may keep at most 20 timers.'} type="button">
                  + Start new timer
                </button>
              </span>
            </div>

            {shown ? (
              <div className={LAYOUT_STYLES.body} data-kr-element="timer-detail">
                {/* Client line: client and matter, Change */}
                <span className={LAYOUT_STYLES.line}>
                  <span className={STYLES.label} title={labelOf(shown)}>{labelOf(shown)}</span>
                  <button className={STYLES.link} data-kr-action="timer-change-client" onClick={() => actions.askChange(shown)} type="button">
                    Change
                  </button>
                </span>

                {/* Clock line: the time, −6 and +6 minutes, Pause or Resume, Reset */}
                <span className={LAYOUT_STYLES.line}>
                  <span className={STYLES.bigClock}>{clockText(elapsedMs(shown, now))}</span>
                  <span className={LAYOUT_STYLES.group}>
                    <button className={STYLES.action} data-kr-action="timer-less" onClick={() => update((list, at) => adjustTimer(list, shown.id, -ADJUST_MS, at))} title="Take 6 minutes off" type="button">
                      −6 min
                    </button>
                    <button className={STYLES.action} data-kr-action="timer-more" onClick={() => update((list, at) => adjustTimer(list, shown.id, ADJUST_MS, at))} title="Add 6 minutes" type="button">
                      +6 min
                    </button>
                    <button className={`${STYLES.action} ${STYLES.primary}`} data-kr-action="timer-pause" onClick={() => toggle(shown)} type="button">
                      {isRunning(shown) ? 'Pause' : 'Resume'}
                    </button>
                    <button className={STYLES.action} data-kr-action="timer-reset" onClick={() => setAskReset(shown.id)} type="button">
                      Reset
                    </button>
                  </span>
                </span>

                {/* Auto-pause notice: why the timer stopped, with OK */}
                {shown.autoPaused ? (
                  <p className={`${LAYOUT_STYLES.notice} ${STYLES.notice}`} data-kr-element="timer-auto-paused" role="status">
                    <span>
                      Auto-paused at the {autoPauseWords(shown.autoPaused, autoPause)}.{' '}
                      <button className={STYLES.link} onClick={actions.openSettings} type="button">
                        See User Settings
                      </button>
                    </span>
                    <button className={STYLES.action} onClick={() => update((list) => list.map((timer) => (timer.id === shown.id ? { ...timer, autoPaused: null } : timer)))} type="button">
                      OK
                    </button>
                  </p>
                ) : null}

                {/* Note: kept with the timer, for this person only */}
                <RichNoteEditor
                  ariaLabel="Timer note"
                  contacts={actions.contacts}
                  dataKrElement="timer-note"
                  initialHtml={shown.noteHtml}
                  key={shown.id}
                  low
                  onChange={(value) => update((list) => setTimerNote(list, shown.id, value.html), 'typing')}
                  placeholder="What is this time for? Kept with the timer until you make an entry."
                  tagClientId={shown.clientId}
                  tone="page"
                />
                {shown.timeEntryId || shown.workstreamWsid ? (
                  <span className={STYLES.muted}>
                    {shown.timeEntryId ? 'A time entry was made from this timer. ' : ''}
                    {shown.workstreamWsid ? `WorkStream entry ${shown.workstreamWsid} was made from it. ` : ''}
                    <button className={STYLES.link} onClick={() => update((list) => linkTimer(list, shown.id, { timeEntryId: null, workstreamWsid: null }))} type="button">
                      Forget
                    </button>
                  </span>
                ) : null}

                {/* Actions: the entry it becomes, or Discard */}
                <span className={LAYOUT_STYLES.line}>
                  <span className={LAYOUT_STYLES.group}>
                    <button className={STYLES.action} data-kr-action="timer-make-entry" onClick={() => void actions.makeEntry(shown)} type="button">
                      Make time entry
                    </button>
                    <button className={STYLES.action} data-kr-action="timer-workstream-entry" onClick={() => actions.startWorkstreamEntry(shown)} type="button">
                      Start WorkStream entry
                    </button>
                  </span>
                  <button className={`${STYLES.action} ${STYLES.danger}`} data-kr-action="timer-discard" onClick={() => actions.askDiscard(shown)} type="button">
                    Discard
                  </button>
                </span>
              </div>
            ) : (
              <p className={`${LAYOUT_STYLES.message} ${STYLES.muted}`}>No timers. Press ▶ to start one, or + Start new timer to choose its client first.</p>
            )}

            {/* Other timers: a row shows that timer above */}
            {timers.length > 1 ? (
              <ul className={LAYOUT_STYLES.list}>
                {timers.map((timer) => (
                  <li key={timer.id}>
                    <button
                      aria-current={timer.id === shown?.id}
                      className={`${LAYOUT_STYLES.row} ${STYLES.row} ${timer.id === shown?.id ? STYLES.rowChosen : ''}`}
                      data-kr-element="timer-row"
                      onClick={() => setChosenId(timer.id)}
                      type="button"
                    >
                      <span aria-hidden="true" className={`${STYLES.rowDot} ${timer.autoPaused ? STYLES.dotFlagged : isRunning(timer) ? STYLES.dotRunning : STYLES.dotPaused}`} />
                      <span className={STYLES.label}>{labelOf(timer)}</span>
                      <span className={STYLES.clock}>{clockText(elapsedMs(timer, now))}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}

            {actions.error ? <p className={`${LAYOUT_STYLES.message} ${STYLES.error}`} role="alert">{actions.error}</p> : null}
            {problem ? <p className={`${LAYOUT_STYLES.message} ${STYLES.error}`} role="alert">{problem}</p> : null}
          </div>
        ) : null}
      </div>

      {actions.dialogs}
      <U6ConfirmationDialog
        cancelLabel="Keep"
        confirmLabel="Reset"
        description={resetting ? `${labelOf(resetting)} goes back to 00:00:00. Its note stays.` : ''}
        onCancel={() => setAskReset(null)}
        onConfirm={() => {
          if (resetting) {
            L('[TOP_BAR_TIMERS:252] timer reset')
            update((list, at) => resetTimer(list, resetting.id, at))
          }
          setAskReset(null)
        }}
        open={Boolean(resetting)}
        title="Reset this timer?"
      />
    </>
  )
}
