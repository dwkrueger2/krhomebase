'use client'
// file: apps/web/components/ui/date-time/KRMonthGrid.client.tsx
/**
 * Built in `apps/test` (web patch 661) and moved here with plan stage D4 (the requester, Dec 6, 2026: "I would like days to have less padding so that the
 * weeks take up much less rows. In general make this more condensed"). The one month grid of the date and time picker
 * family, drawn inside `KRDatePicker`'s calendar and `KRDateTimePopup`. It replaces the browser's own calendar
 * (`showPicker`), which cannot be styled, and is WorkStream's month grid made smaller: 20px days with 1px gaps, so a
 * six-week month is about 130px tall.
 *
 * - The heading: ‹ and › step a month; the month and the year are two small lists (a date of birth is two choices away).
 * - Keys inside the grid: arrows a day or a week, Page Up and Page Down a month, T today, N today (or the pop-up's
 *   Now, `onNow`), M and H the first and end of the month, Y and R the first and end of the year; Enter or Space
 *   chooses the day in focus. Escape is left to the pop-up around it.
 * - Days outside the limits are faint and cannot be chosen.
 */

import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { addDays, applyDateKey, clampDate, dateParts, isoDate, monthGrid, monthName, readPickerKey, type DateLimits } from './dateTimeRules'
import { PICKER_TONES, type PickerTone } from './pickerTones'

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']
const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** Padding, spacing, display, and layout utilities. */
const LAYOUT_STYLES = {
  root: 'gap-[2px] grid',
  header: 'gap-[2px] grid grid-cols-[18px_minmax(0,1fr)_minmax(0,1fr)_18px] items-center',
  step: 'h-[20px] w-[18px] p-0 inline-flex items-center justify-center',
  select: 'px-[1px] h-[20px] min-w-0 w-full',
  grid: 'gap-[1px] grid',
  row: 'gap-[1px] grid grid-cols-[repeat(7,minmax(0,1fr))]',
  weekday: 'h-[14px] leading-[14px]',
  day: 'h-[20px] min-w-[20px] w-full p-0',
} as const

/** Props of the month grid; the pop-up around it owns the chosen date. */
export interface KRMonthGridProps {
  /** The chosen date (`YYYY-MM-DD`), or null. */
  value: string | null
  /** The firm's today (`YYYY-MM-DD`), marked in the grid. */
  today: string
  limits?: DateLimits
  tone: PickerTone
  /** Takes a chosen day. */
  onPick: (date: string) => void
  /** Puts the keyboard focus on the day in focus when the grid is first drawn (a pop-up opened from the keyboard). */
  autoFocus?: boolean
  /** N in the grid: the pop-up's Now (a date and time pop-up). Without it N is today, as T. */
  onNow?: () => void
}

/**
 * The condensed month grid. Shows the chosen date's month (else today's), and follows the chosen date when it changes
 * outside (a key in the box beside it). The day in focus moves with the keys; a click or Enter calls `onPick`.
 *
 * @returns The heading and the weeks, as an ARIA grid.
 */
export default function KRMonthGrid({ autoFocus = false, limits = {}, onNow, onPick, today, tone, value }: KRMonthGridProps) {
  const look = PICKER_TONES[tone]
  const start = value && dateParts(value) ? value : today
  const [focusDate, setFocusDate] = useState(start)
  const gridRef = useRef<HTMLDivElement>(null)
  const moved = useRef(autoFocus)
  const labelId = useId()
  const shown = dateParts(focusDate) ?? dateParts(today)!

  // A date chosen outside the grid (a key in the box) brings its month into view.
  useEffect(() => {
    if (value && dateParts(value)) setFocusDate(value)
  }, [value])

  // The keyboard's day takes the focus after a key moved it, or when the grid opens from the keyboard (only then, so
  // typing in the box keeps its focus).
  useEffect(() => {
    if (!moved.current) return
    moved.current = false
    gridRef.current?.querySelector<HTMLButtonElement>(`[data-date="${focusDate}"]`)?.focus({ preventScroll: true })
  }, [focusDate])

  /** Moves the day in focus and the keyboard focus with it. */
  function moveTo(date: string): void {
    moved.current = true
    setFocusDate(clampDate(date, limits))
  }

  /** Shows another month (the day in focus keeps its number, or the month's last day). */
  function showMonth(year: number, month: number): void {
    const first = dateParts(isoDate(year, month, 1))!
    const last = Number(isoDate(first.year, first.month + 1, 0).slice(8, 10))
    setFocusDate(clampDate(isoDate(first.year, first.month, Math.min(shown.day, last)), limits))
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>): void {
    const arrows: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }
    if (event.key in arrows) {
      event.preventDefault()
      moveTo(addDays(focusDate, arrows[event.key]!))
      return
    }
    if (event.key === 'PageUp' || event.key === 'PageDown') {
      event.preventDefault()
      moved.current = true
      showMonth(shown.year, shown.month + (event.key === 'PageUp' ? -1 : 1))
      return
    }
    const key = readPickerKey(event, 'date')
    if (!key || key === 'accept' || key === 'cancel' || key === 'next' || key === 'previous') return
    if (key === 'now' && onNow) {
      event.preventDefault()
      onNow()
      return
    }
    const next = applyDateKey(key, focusDate, today, limits)
    if (!next) return
    event.preventDefault()
    moveTo(next)
  }

  const days = monthGrid(shown.year, shown.month, today, limits)
  const weeks = Array.from({ length: days.length / 7 }, (_, index) => days.slice(index * 7, index * 7 + 7))
  const thisYear = Number(today.slice(0, 4)) || shown.year
  const firstYear = limits.min ? Number(limits.min.slice(0, 4)) : Math.min(thisYear - 120, shown.year)
  const lastYear = limits.max ? Number(limits.max.slice(0, 4)) : Math.max(thisYear + 10, shown.year)
  const years = Array.from({ length: lastYear - firstYear + 1 }, (_, index) => lastYear - index)
  const canGoBack = !limits.min || isoDate(shown.year, shown.month, 0) >= limits.min
  const canGoOn = !limits.max || isoDate(shown.year, shown.month + 1, 1) <= limits.max

  return (
    <div className={LAYOUT_STYLES.root} data-kr-element="kr-month-grid">
      {/* Heading: the month before, the month and year lists, the month after */}
      <div className={LAYOUT_STYLES.header} id={labelId}>
        <button aria-label="Previous month" className={`${LAYOUT_STYLES.step} ${look.step}`} disabled={!canGoBack} title="Previous month (Page Up)" type="button" onClick={() => showMonth(shown.year, shown.month - 1)}>
          ‹
        </button>
        <select aria-label="Month" className={`${LAYOUT_STYLES.select} ${look.select}`} value={shown.month} onChange={(event) => showMonth(shown.year, Number(event.target.value))}>
          {MONTH_SHORT.map((name, index) => (
            <option key={name} value={index + 1}>
              {name}
            </option>
          ))}
        </select>
        <select aria-label="Year" className={`${LAYOUT_STYLES.select} ${look.select}`} value={shown.year} onChange={(event) => showMonth(Number(event.target.value), shown.month)}>
          {years.map((year) => (
            <option key={year} value={year}>
              {year}
            </option>
          ))}
        </select>
        <button aria-label="Next month" className={`${LAYOUT_STYLES.step} ${look.step}`} disabled={!canGoOn} title="Next month (Page Down)" type="button" onClick={() => showMonth(shown.year, shown.month + 1)}>
          ›
        </button>
      </div>
      {/* The weeks, Sunday first: one row each, 20px days */}
      <div aria-label={`${monthName(shown.month)} ${shown.year}`} className={LAYOUT_STYLES.grid} ref={gridRef} role="grid" onKeyDown={handleKeyDown}>
        <div className={LAYOUT_STYLES.row} role="row">
          {WEEKDAYS.map((weekday) => (
            <span className={`${LAYOUT_STYLES.weekday} ${look.weekday}`} key={weekday} role="columnheader">
              {weekday}
            </span>
          ))}
        </div>
        {weeks.map((week) => (
          <div className={LAYOUT_STYLES.row} key={week[0]!.date} role="row">
            {week.map((day) => {
              const chosen = day.date === value
              const dayLook = day.disabled ? look.dayDisabled : chosen ? look.dayChosen : day.today ? look.dayToday : day.inMonth ? look.day : look.dayOther
              return (
                <span aria-selected={chosen} key={day.date} role="gridcell">
                  <button
                    aria-current={day.today ? 'date' : undefined}
                    aria-label={day.date}
                    className={`${LAYOUT_STYLES.day} ${dayLook}`}
                    data-date={day.date}
                    disabled={day.disabled}
                    tabIndex={day.date === focusDate ? 0 : -1}
                    type="button"
                    onClick={() => onPick(day.date)}
                  >
                    {day.day}
                  </button>
                </span>
              )
            })}
          </div>
        ))}
      </div>
    </div>
  )
}

