'use client'
// file: apps/web/features/preferences/components/TimerAutoPauseCard.client.tsx
/**
 * User Settings → Preferences → Timers → **Auto-pause** (web patch 692; plan `docs/22_Top_Bar_Timer_Plan.md`; the
 * requester, Dec 9, 2026: "the default auto pause is over 8 hours and anything after 2:30 a.m." and "Set Auto-pause
 * setting off by default" for a sign-out).
 *
 * - **After**: a run longer than 4, 6, 8 (the default), 10 or 12 hours pauses at that moment; or Off.
 * - **At**: a running timer pauses at this time of day, Central Time (2:30 a.m. by default); or Off.
 * - **When I sign out**: running timers pause before a sign-out (Log out, the idle sign-out, maintenance); off by
 *   default.
 *
 * A timer paused this way says so in the top bar ("Auto-paused at the 8-hour limit") until it runs again. The rule is
 * contracts `autoPauseOf`; the preference is `timerAutoPause` (key `timers`, API patch 126).
 *
 * Follows the Unsaved Changes Standard: Undo and Save Changes (Signal Orange) show only while a value differs from the
 * saved one, their place kept, and the card reports its draft (`useReportUnsavedChanges`).
 *
 * @returns The Auto-pause card (`data-kr-id="user-timer-auto-pause-KRModuleCard"`).
 */

import { TIMER_AUTO_PAUSE_HOURS, type TimerAutoPausePreference } from '@krhomebase/contracts'
import { useEffect, useState } from 'react'
import { KRModuleCard } from '@/components/ui/KRModuleCard.client'
import RainbowBusySpinner from '@/components/ui/RainbowBusySpinner.client'
import { useReportUnsavedChanges } from '@/components/ui/unsavedChanges.client'
import { PreferencesApiError } from '@/features/preferences/api.client'
import { PREFERENCE_SECTION_BAR } from '@/features/preferences/components/preferenceSectionStyles'
import { usePreferences } from '@/features/preferences/PreferencesProvider.client'
import { L } from '@/lib/KRUtilities'

/** Color, type, border, and general-esthetic utilities. */
const STYLES = {
  label: 'text-[12.5px] text-(color:--kr-theme-text)',
  choice: 'cursor-pointer text-[12.5px] text-(color:--kr-theme-text)',
  select: 'px-[3px] py-[2px] h-[22px] rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) text-[12px] text-(color:--kr-theme-text) outline-none focus:border-(--kr-theme-brand-primary-active) disabled:opacity-60',
  time: 'px-[3px] py-[2px] h-[22px] w-[64px] rounded-[2px] border bg-(--kr-theme-card-surface) text-right text-[13px] tabular-nums text-(color:--kr-theme-text) outline-none focus:border-(--kr-theme-brand-primary-active) disabled:opacity-60',
  timeGood: 'border-(--kr-theme-line)',
  timeBad: 'border-(--kr-theme-danger)',
  hint: 'm-0 text-[11px] text-(color:--kr-theme-text-muted)',
  error: 'm-0 text-[12px] font-[600] text-(color:--kr-theme-danger)',
  status: 'm-0 text-[12px] text-(color:--kr-theme-text-muted)',
  save: 'min-h-[24px] px-[8px] py-[2px] cursor-pointer whitespace-nowrap rounded-[2px] border border-(--kr-theme-orange) bg-(--kr-theme-orange) text-[12px] font-extrabold text-white disabled:cursor-not-allowed disabled:opacity-[0.56]',
  undo: 'min-h-[24px] px-[8px] py-[2px] cursor-pointer whitespace-nowrap rounded-[2px] border border-(--kr-theme-line) bg-transparent text-[12px] font-semibold text-(color:--kr-theme-text) disabled:cursor-not-allowed disabled:opacity-[0.56]',
} as const

/** Padding, spacing, display, and layout utilities. */
const LAYOUT_STYLES = {
  body: 'gap-[4px] grid',
  row: 'gap-x-[3px] gap-y-[2px] flex flex-wrap items-center justify-self-start',
  actions: 'gap-[6px] flex items-center',
  hidden: 'invisible',
} as const

/** "14:30" from "2:30 pm", "2:30a", "0230" or "14:30"; null when it is not a time. */
export function readClockText(text: string): string | null {
  const match = /^\s*(\d{1,2})(?::?(\d{2}))?\s*([ap])?\.?\s*m?\.?\s*$/i.exec(text)
  if (!match) return null
  let hour = Number(match[1])
  const minute = Number(match[2] ?? '0')
  const half = match[3]?.toLowerCase()
  if (minute > 59) return null
  if (half) {
    if (hour < 1 || hour > 12) return null
    hour = (hour % 12) + (half === 'p' ? 12 : 0)
  } else if (hour > 23) return null
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
}

/** "2:30 AM" from "02:30". */
export function clockWords(clock: string): string {
  const [hour, minute] = clock.split(':').map(Number) as [number, number]
  return `${hour % 12 === 0 ? 12 : hour % 12}:${String(minute).padStart(2, '0')} ${hour < 12 ? 'AM' : 'PM'}`
}

/** See the file comment. */
export default function TimerAutoPauseCard() {
  const { data, save } = usePreferences()
  const saved = data.preferences.timerAutoPause
  const [hours, setHours] = useState(saved.afterHours)
  const [clockOn, setClockOn] = useState(saved.atClock !== null)
  const [clockText, setClockText] = useState(clockWords(saved.atClock ?? '02:30'))
  const [onSignOut, setOnSignOut] = useState(saved.onSignOut)
  const [saving, setSaving] = useState(false)
  const [status, setStatus] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  // A newer saved value (this card's save, or another copy) replaces the form.
  useEffect(() => {
    setHours(saved.afterHours)
    setClockOn(saved.atClock !== null)
    setClockText(clockWords(saved.atClock ?? '02:30'))
    setOnSignOut(saved.onSignOut)
  }, [saved])

  const clock = clockOn ? readClockText(clockText) : null
  const clockBad = clockOn && clock === null
  const draft: TimerAutoPausePreference = { afterHours: hours, atClock: clockOn ? clock ?? saved.atClock : null, onSignOut }
  const dirty = clockBad || draft.afterHours !== saved.afterHours || draft.atClock !== saved.atClock || draft.onSignOut !== saved.onSignOut
  useReportUnsavedChanges('user-timer-auto-pause', dirty)

  async function saveDraft(): Promise<void> {
    if (clockBad || saving) return
    setSaving(true)
    setError(null)
    try {
      await save({ timerAutoPause: draft })
      setStatus('Auto-pause saved to your account.')
    } catch (caught) {
      L(`[TIMER_AUTO_PAUSE:112] save failed error=${caught instanceof Error ? caught.message : 'unknown'}`)
      setError(caught instanceof PreferencesApiError ? caught.message : 'Auto-pause was not saved. Try again.')
    } finally {
      setSaving(false)
    }
  }

  function undo(): void {
    setHours(saved.afterHours)
    setClockOn(saved.atClock !== null)
    setClockText(clockWords(saved.atClock ?? '02:30'))
    setOnSignOut(saved.onSignOut)
    setStatus(null)
    setError(null)
  }

  return (
    <KRModuleCard
      actions={(
        <div className={LAYOUT_STYLES.actions}>
          {saving ? <RainbowBusySpinner busy hideWhenIdle={false} label="Saving..." size={14} /> : null}
          <button className={`${STYLES.undo} ${dirty ? '' : LAYOUT_STYLES.hidden}`} data-kr-action="undo-timer-auto-pause" disabled={saving} onClick={undo} type="button">
            Undo
          </button>
          <button className={`${STYLES.save} ${dirty ? '' : LAYOUT_STYLES.hidden}`} data-kr-action="save-timer-auto-pause" disabled={clockBad || saving} onClick={() => void saveDraft()} type="button">
            Save Changes
          </button>
        </div>
      )}
      className={PREFERENCE_SECTION_BAR}
      component="TimerAutoPauseCard"
      krId="user-timer-auto-pause"
      note="A running timer pauses by itself, so a timer left on overnight does not count the night."
      title="Auto-pause"
    >
      <div className={LAYOUT_STYLES.body}>
        {/* Hours row: a run longer than this pauses */}
        <label className={`${LAYOUT_STYLES.row} ${STYLES.label}`} data-kr-element="timer-auto-pause-hours">
          Pause a timer that runs longer than
          <select
            className={STYLES.select}
            disabled={saving}
            onChange={(event) => {
              setHours(Number(event.target.value))
              setStatus(null)
            }}
            value={hours}
          >
            {TIMER_AUTO_PAUSE_HOURS.map((value) => (
              <option key={value} value={value}>
                {value === 0 ? 'Off (no limit)' : `${value} hours`}
              </option>
            ))}
          </select>
        </label>

        {/* Clock row: a running timer pauses at this time of day */}
        <div className={`${LAYOUT_STYLES.row} ${STYLES.label}`} data-kr-element="timer-auto-pause-clock">
          <label className={`${LAYOUT_STYLES.row} ${STYLES.choice}`}>
            <input
              checked={clockOn}
              disabled={saving}
              onChange={(event) => {
                setClockOn(event.target.checked)
                setStatus(null)
              }}
              type="checkbox"
            />
            Pause running timers at
          </label>
          <input
            aria-label="Time of day"
            className={`${STYLES.time} ${clockBad ? STYLES.timeBad : STYLES.timeGood}`}
            disabled={saving || !clockOn}
            onBlur={() => clock && setClockText(clockWords(clock))}
            onChange={(event) => {
              setClockText(event.target.value)
              setStatus(null)
            }}
            value={clockText}
          />
          <span>Central Time</span>
        </div>

        {/* Sign-out row: pause before Log out, the idle sign-out and maintenance */}
        <label className={`${LAYOUT_STYLES.row} ${STYLES.choice}`} data-kr-element="timer-auto-pause-sign-out">
          <input
            checked={onSignOut}
            disabled={saving}
            onChange={(event) => {
              setOnSignOut(event.target.checked)
              setStatus(null)
            }}
            type="checkbox"
          />
          Pause running timers when I sign out
        </label>

        {/* Result line: the problem, the save result, or the rule in words */}
        {clockBad ? (
          <p className={STYLES.error} role="alert">Enter a time such as 2:30 AM or 23:00.</p>
        ) : error ? (
          <p className={STYLES.error} role="alert">{error}</p>
        ) : status ? (
          <p className={STYLES.status} role="status">{status}</p>
        ) : (
          <p className={STYLES.hint}>A paused timer keeps its time up to the moment it paused, and the top bar says why. Press it to run it again.</p>
        )}
      </div>
    </KRModuleCard>
  )
}
