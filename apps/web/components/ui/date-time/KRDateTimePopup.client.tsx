'use client'
// file: apps/web/components/ui/date-time/KRDateTimePopup.client.tsx
/**
 * The pop-up of `KRDateTimePicker`, and of `KRTaskDuePicker`'s "Pick a date" (the requester, Dec 6, 2026: the
 * WorkStream date pop-up's look, "one component for both adding and editing a work date", with the family's keys; built
 * in `apps/test` in web patch 661, moved here with plan stage D4): the layout of `WorkstreamWorkDate`'s pop-up (a typing
 * line, the month, the time and the quick picks), drawn from the family's parts.
 *
 * - **Typing line:** a date and a time typed as numbers (`11/24 3pm`, `2026-11-24 15:00`; Enter takes it and closes).
 *   No words (the requester, Dec 6, 2026): the letters T, N, M, H, Y and R are always keys (`keyActs`; an M right
 *   after an A or a P is typed, for `3pm`). + and − step a day; − is typed inside a date being typed.
 * - **N** is the pop-up's Now with a time (the Now button: for a new WorkStream entry "the time of the save"), in the
 *   typing line, the grid and the time box; for a date alone it is today, as T.
 * - **The month:** `KRMonthGrid` (condensed; its own keys). For a date alone, choosing a day also closes the pop-up.
 * - **The time** (`withTime`): `KRTimeBox` (Up and Down an hour, Ctrl + Up and Ctrl + Down a minute, the list).
 * - **Quick picks:** with a time, Now and Yesterday; a date alone, Today and (when it may be empty) Clear; then Done.
 * - **Keys help:** the `info` button beside the typing line opens this picker's key table (`KRPickerHelp`).
 * - **Escape** puts back the value the pop-up opened with and closes (`onCancel`); Done, Enter and a press outside keep
 *   what was chosen. Escape is marked handled, so a dialog around the picker stays open.
 *
 * The value is a Central Time wall clock (`YYYY-MM-DDTHH:MM`) with a time, or a date (`YYYY-MM-DD`) without; null is
 * "none" (Now, for a new WorkStream entry; no date, for a filter).
 */

import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { addDays, applyDateKey, firmNowWall, keyActs, parseTypedLine, readPickerKey, typedLineText, withinLimits, type DateLimits } from './dateTimeRules'
import KRMonthGrid from './KRMonthGrid.client'
import { KRPickerHelp } from './KRPickerKeys.client'
import KRTimeBox from './KRTimeBox.client'
import { PICKER_TONES, type PickerTone } from './pickerTones'

/** Padding, spacing, display, and layout utilities. */
const LAYOUT_STYLES = {
  // One column held to the pop-up's width (as WorkStream's, web patch 596), so a wide row cannot push the grid out.
  // `relative`: the keys help panel covers the pop-up from its corner.
  popup: 'relative w-[236px] p-[5px] gap-[4px] grid grid-cols-[minmax(0,1fr)]',
  popupDateOnly: 'relative w-[176px] p-[5px] gap-[4px] grid grid-cols-[minmax(0,1fr)]',
  typedRow: 'gap-[3px] grid grid-cols-[minmax(0,1fr)_18px] items-center',
  typed: 'px-[5px] h-[22px] w-full box-border',
  footer: 'gap-[3px] flex min-w-0 items-center',
  button: 'px-[5px] h-[22px] shrink-0',
  spacer: 'flex-1',
} as const

/** Props of the pop-up. The picker around it owns the value and where the pop-up sits. */
export interface KRDateTimePopupProps {
  /** With a time: the Central wall clock (`YYYY-MM-DDTHH:MM`). A date alone: `YYYY-MM-DD`. Null: none. */
  value: string | null
  withTime: boolean
  /** The firm's today (`YYYY-MM-DD`). */
  today: string
  limits?: DateLimits
  tone: PickerTone
  /** With a time: Now gives null (the time of the save) instead of the current time. */
  nowIsNull?: boolean
  /** A date alone: whether Clear is offered. */
  allowEmpty?: boolean
  onChange: (value: string | null) => void
  /** Done, Enter: keep the choice and close. */
  onDone: () => void
  /** Escape: put back the value the pop-up opened with, and close. */
  onCancel: () => void
  'aria-label'?: string
  id?: string
  /** The pop-up's `data-kr-element`. Default `kr-date-time-popup`. */
  markerElement?: string
  /** The time box's `data-kr-element` (its list adds `-list`). Default `kr-time-box`. */
  timeMarkerElement?: string
}

/**
 * The pop-up's body: typing line, month, time and quick picks. Every pick goes to `onChange` at once, so the chip
 * behind shows it; Escape (`onCancel`) is the way back.
 *
 * @returns A `role="dialog"` panel. Place it (`KRPickerLayer`) from the picker around it.
 */
export default function KRDateTimePopup({ allowEmpty = true, id, limits = {}, markerElement = 'kr-date-time-popup', nowIsNull = false, onCancel, onChange, onDone, timeMarkerElement, today, tone, value, withTime, 'aria-label': ariaLabel }: KRDateTimePopupProps) {
  const look = PICKER_TONES[tone]
  const date = value ? value.slice(0, 10) : null
  const clock = withTime && value ? value.slice(11, 16) : null
  const [typed, setTyped] = useState(() => lineText(date, clock, withTime))
  // The text the line was last given: leaving it unchanged takes nothing (Now stays Now as the minutes pass).
  const givenRef = useRef(typed)
  const [typedBad, setTypedBad] = useState(false)

  // A choice made elsewhere (a day, the time, a quick pick) shows in the typing line.
  useEffect(() => {
    const given = lineText(date, clock, withTime)
    givenRef.current = given
    setTyped(given)
    setTypedBad(false)
  }, [date, clock, withTime])

  /** The Now button (and N with a time): null for "the time of the save", else the current time. */
  function chooseNow(): void {
    onChange(nowIsNull ? null : firmNowWall())
  }

  /** Sends a date (and the time kept, or now's, or noon) to the picker. */
  function pickDate(nextDate: string): void {
    if (!withinLimits(nextDate, limits)) return
    onChange(withTime ? `${nextDate}T${clock ?? firmNowWall().slice(11, 16)}` : nextDate)
  }

  /** Reads the typing line; a line that cannot be read is marked and changes nothing. */
  function applyTyped(): boolean {
    if (!withTime && !typed.trim() && allowEmpty) {
      onChange(null)
      return true
    }
    const read = parseTypedLine(typed, today, clock, limits, withTime)
    if (!read) {
      setTypedBad(true)
      return false
    }
    onChange(withTime ? `${read.date}T${read.clock}` : read.date)
    return true
  }

  function handleTypedKeyDown(event: KeyboardEvent<HTMLInputElement>): void {
    const key = readPickerKey(event, 'date')
    if (!key || key === 'cancel') return
    if (key === 'accept') {
      event.preventDefault()
      if (applyTyped()) onDone()
      return
    }
    const read = parseTypedLine(typed, today, clock, limits, withTime)
    const box = { text: typed, selectionStart: event.currentTarget.selectionStart, selectionEnd: event.currentTarget.selectionEnd }
    if (!keyActs(key, event, box, Boolean(read), withTime)) return
    event.preventDefault()
    const input = event.currentTarget
    requestAnimationFrame(() => input.select())
    if (key === 'now' && withTime) {
      chooseNow()
      return
    }
    const next = applyDateKey(key, read?.date ?? date, today, limits)
    if (next) pickDate(next)
  }

  return (
    <div
      aria-label={ariaLabel ?? (withTime ? 'Choose a date and time' : 'Choose a date')}
      className={`${withTime ? LAYOUT_STYLES.popup : LAYOUT_STYLES.popupDateOnly} ${look.popup}`}
      data-kr-element={markerElement}
      id={id}
      role="dialog"
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || event.defaultPrevented) return
        event.preventDefault()
        onCancel()
      }}
    >
      {/* Typing line: a date (and time) typed as numbers, Enter takes it and closes; and the keys help */}
      <div className={LAYOUT_STYLES.typedRow}>
        <input
          aria-invalid={typedBad || undefined}
          aria-label={withTime ? 'Type a date and time, for example 11/24 3pm' : 'Type a date, for example 11/24'}
          autoFocus
          className={`${LAYOUT_STYLES.typed} ${typedBad ? look.fieldBad : look.field}`}
          data-kr-element="kr-date-time-typed"
          placeholder={withTime ? '11/24 3pm' : '11/24'}
          title={`Type, then Enter. Keys: T today, N ${withTime ? 'Now' : 'today'}, M/H first and end of month, Y/R first and end of year, + and − a day.`}
          type="text"
          value={typed}
          onBlur={() => {
            if (typed !== givenRef.current) applyTyped()
          }}
          onChange={(event) => {
            setTyped(event.target.value)
            setTypedBad(false)
          }}
          onFocus={(event) => event.currentTarget.select()}
          onKeyDown={handleTypedKeyDown}
        />
        <KRPickerHelp kind={withTime ? 'date-time' : 'date-only'} tone={tone} />
      </div>
      {/* The month's days, condensed */}
      <KRMonthGrid
        limits={limits}
        today={today}
        tone={tone}
        value={date}
        onNow={withTime ? chooseNow : undefined}
        onPick={(day) => {
          pickDate(day)
          // A date alone is settled by its day; with a time the pop-up stays open for the time.
          if (!withTime) onDone()
        }}
      />
      {/* The time (with a time), the quick picks and Done */}
      <div className={LAYOUT_STYLES.footer}>
        {withTime ? (
          <KRTimeBox
            limits={limits}
            markerElement={timeMarkerElement}
            tone={tone}
            wall={value}
            onNow={chooseNow}
            onPick={(wall) => {
              onChange(wall)
              return true
            }}
          />
        ) : null}
        {withTime ? (
          <>
            <button className={`${LAYOUT_STYLES.button} ${look.button}`} title={nowIsNull ? 'The time of the save (N)' : 'The current time (N)'} type="button" onClick={chooseNow}>
              Now
            </button>
            <button className={`${LAYOUT_STYLES.button} ${look.button}`} disabled={!withinLimits(addDays(today, -1), limits)} title="This time yesterday" type="button" onClick={() => onChange(`${addDays(today, -1)}T${firmNowWall().slice(11, 16)}`)}>
              Yesterday
            </button>
          </>
        ) : (
          <>
            <button className={`${LAYOUT_STYLES.button} ${look.button}`} disabled={!withinLimits(today, limits)} title="Today (T or N)" type="button" onClick={() => onChange(today)}>
              Today
            </button>
            {allowEmpty ? (
              <button className={`${LAYOUT_STYLES.button} ${look.button}`} title="No date" type="button" onClick={() => onChange(null)}>
                Clear
              </button>
            ) : null}
            <span className={LAYOUT_STYLES.spacer} />
          </>
        )}
        <button className={`${LAYOUT_STYLES.button} ${look.button}`} title="Keep this and close (Enter)" type="button" onClick={onDone}>
          Done
        </button>
      </div>
    </div>
  )
}

/** The typing line's text for a choice: the date (and time), or now's with a time, or '' for no date. */
function lineText(date: string | null, clock: string | null, withTime: boolean): string {
  if (date) return typedLineText(date, withTime ? clock : null)
  if (!withTime) return ''
  const now = firmNowWall()
  return typedLineText(now.slice(0, 10), now.slice(11, 16))
}
