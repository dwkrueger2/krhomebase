'use client'
// file: apps/web/features/timers/components/TimerNotesCard.client.tsx
/**
 * User Settings → Preferences → Timers → **Open timers and notes** (web patch 692; plan `docs/22_Top_Bar_Timer_Plan.md`;
 * the requester, Dec 9, 2026: "under the user settings, it could just be open timer notes").
 *
 * Lists the person's open timers, each with its client and matter, its time, when it was started, its state (running,
 * paused, or paused by itself) and its note as plain words. Each row has **Make time entry**, **Start WorkStream entry**,
 * **Copy** (the note's words) and **Discard** (asked first), the same as the top bar (`useTimerActions`). The note is
 * written in the top bar's panel; this card shows it.
 *
 * Saves nothing of its own: every change goes through the timer store, so this card has no Save Changes.
 *
 * @returns The Timers card (`data-kr-id="user-timer-notes-KRModuleCard"`).
 */

import KRCopyButton from '@/components/ui/KRCopyButton.client'
import { KRModuleCard } from '@/components/ui/KRModuleCard.client'
import RainbowBusySpinner from '@/components/ui/RainbowBusySpinner.client'
import { PREFERENCE_SECTION_BAR } from '@/features/preferences/components/preferenceSectionStyles'
import { clockText, elapsedMs, isRunning, noteWords } from '../timers'
import { useTimerActions } from '../useTimerActions.client'

/** Color, type, border, and general-esthetic utilities. */
const STYLES = {
  table: 'w-full border-collapse text-[12px] leading-tight text-(color:--kr-theme-text)',
  head: 'border-b border-(--kr-theme-line) text-left text-[10.5px] font-[850] uppercase tracking-[0.05em] text-(color:--kr-theme-text-muted)',
  row: 'border-b border-(--kr-theme-line) align-top',
  client: 'font-semibold',
  clock: 'text-right tabular-nums',
  state: 'text-[11px] text-(color:--kr-theme-text-muted)',
  stateFlagged: 'text-[11px] font-bold text-(color:--kr-theme-orange)',
  note: 'text-(color:--kr-theme-text)',
  noNote: 'italic text-(color:--kr-theme-text-muted)',
  action: 'px-[6px] py-[1px] min-h-[22px] cursor-pointer whitespace-nowrap rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) text-[11px] font-bold text-(color:--kr-theme-text) hover:border-(--kr-theme-brand-primary)',
  hint: 'm-0 text-[11px] text-(color:--kr-theme-text-muted)',
  error: 'm-0 text-[12px] font-[600] text-(color:--kr-theme-danger)',
} as const

/** Padding, spacing, display, and layout utilities. */
const LAYOUT_STYLES = {
  body: 'gap-[4px] grid',
  cell: 'px-[3px] py-[2px]',
  note: 'max-w-[420px] whitespace-pre-wrap break-words',
  actions: 'gap-[3px] flex flex-wrap justify-end',
} as const

/** "Dec 9, 8:42 AM". */
function startedWords(ms: number): string {
  return new Date(ms).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
}

/** See the file comment. */
export default function TimerNotesCard() {
  // The top bar started the page's timer store for the signed-in person; this card only reads and changes it.
  const actions = useTimerActions({ userId: '' })
  const { timers, now, loaded, problem, labelOf } = actions

  return (
    <KRModuleCard
      className={PREFERENCE_SECTION_BAR}
      component="TimerNotesCard"
      krId="user-timer-notes"
      note="Your open timers and their notes, kept on the server until you make an entry or discard them. Write a note in the top bar's timer (▾)."
      title="Open timers and notes"
    >
      <div className={LAYOUT_STYLES.body}>
        {!loaded && !timers.length ? (
          <RainbowBusySpinner busy hideWhenIdle={false} label="Reading your timers..." size={14} />
        ) : timers.length ? (
          <table className={STYLES.table} data-kr-element="timer-notes-table">
            <thead>
              <tr className={STYLES.head}>
                <th className={LAYOUT_STYLES.cell}>Client · matter</th>
                <th className={LAYOUT_STYLES.cell}>Time</th>
                <th className={LAYOUT_STYLES.cell}>Note</th>
                <th className={LAYOUT_STYLES.cell}>
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {timers.map((timer) => {
                const words = noteWords(timer.noteHtml)
                return (
                  <tr className={STYLES.row} data-kr-element="timer-notes-row" key={timer.id}>
                    <td className={LAYOUT_STYLES.cell}>
                      <span className={STYLES.client}>{labelOf(timer)}</span>
                      <br />
                      <span className={timer.autoPaused ? STYLES.stateFlagged : STYLES.state}>
                        {timer.autoPaused ? 'Paused by itself' : isRunning(timer) ? 'Running' : 'Paused'} · started {startedWords(timer.createdAt)}
                      </span>
                    </td>
                    <td className={`${LAYOUT_STYLES.cell} ${STYLES.clock}`}>{clockText(elapsedMs(timer, now))}</td>
                    <td className={`${LAYOUT_STYLES.cell} ${LAYOUT_STYLES.note} ${words ? STYLES.note : STYLES.noNote}`}>{words || 'No note'}</td>
                    <td className={LAYOUT_STYLES.cell}>
                      <span className={LAYOUT_STYLES.actions}>
                        <button className={STYLES.action} data-kr-action="timer-notes-make-entry" onClick={() => void actions.makeEntry(timer)} type="button">
                          Make time entry
                        </button>
                        <button className={STYLES.action} data-kr-action="timer-notes-workstream-entry" onClick={() => actions.startWorkstreamEntry(timer)} type="button">
                          Start WorkStream entry
                        </button>
                        {words ? <KRCopyButton label="Copy" title="Copy the note's words" value={words} /> : null}
                        <button className={STYLES.action} data-kr-action="timer-notes-discard" onClick={() => actions.askDiscard(timer)} type="button">
                          Discard
                        </button>
                      </span>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        ) : (
          <p className={STYLES.hint}>No open timers. Start one with ▶ in the top bar.</p>
        )}
        {actions.error ? <p className={STYLES.error} role="alert">{actions.error}</p> : null}
        {problem ? <p className={STYLES.error} role="alert">{problem}</p> : null}
      </div>
      {actions.dialogs}
    </KRModuleCard>
  )
}
