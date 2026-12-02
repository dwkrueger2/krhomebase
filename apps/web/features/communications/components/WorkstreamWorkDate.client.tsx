'use client'
// file: apps/web/features/communications/components/WorkstreamWorkDate.client.tsx
/**
 * The date of the work (web patch 594, the requester, Nov 25, 2026; item C1 of the WorkStream usability review): a
 * small date chip at the end of the editor's formatting row (`WorkStreamRTE`), in the composer, + AddActivity and
 * Edit note.
 *
 * - Adding: "Now" (null) leaves the time to the API (the moment of the save). A chosen time is sent as `activityAt`.
 * - Editing: the chip starts at the entry's own time; Now there means the current time, sent as a time.
 * - A chosen time stands out (accent border and words), so a back-dated entry is not sent by mistake.
 * - Escape inside closes the pop-up only (`preventDefault`, web patch 592).
 * - No time after the end of today.
 *
 * Changed Nov 25, 2026 (web patch 595, the requester: "Clicking the When Button ... consumes unnecessary space"):
 * - The chip shows a calendar icon and the date alone ("Now", "Nov 24, 1:23 PM"), no "When:".
 * - Pressing it opens a small pop-up over the page (it no longer pushes the note down): a typing line
 *   (`11/24 3pm`, `yesterday 9am`; Enter takes it), the month with its days, the time, and Now and Yesterday. A day
 *   keeps the chosen time of day. It closes on Escape, a click outside, Done, or Enter in the typing line.
 * - `locked`: an entry KR Homebase wrote itself (contracts `workstreamDateLocked`, API patch 62) shows its date with a
 *   padlock and no pop-up; the API refuses a new date for it (`WORKSTREAM_DATE_LOCKED`).
 *
 * Changed Nov 30, 2026 (web patch 596, the requester: "The text does not fit in the box"; "The pop up on the time is
 * huge"):
 * - The browser's time field (its own large picker) is replaced by `WorkTimeField`: the time typed as words
 *   (`4:02 PM`, `4pm`, `16:02`; Enter or leaving takes it) and a small list of every half hour beside it.
 * - The pop-up's one column is held to its width (`minmax(0,1fr)`), so a wide row can no longer push the calendar past
 *   its right edge (Saturday was cut off).
 */

import { useEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import KRHomebaseIcon from '@/components/ui/KRHomebaseIcon.client'
import {
  WORK_DATE_CLOCK_CHOICES,
  workDateAtClock,
  workDateClockLabel,
  workDateClockValue,
  workDateMonthDays,
  workDateMonthHeading,
  workDateOnDay,
  workDateParseClock,
  workDateParseTyped,
  workDateShortLabel,
  workDateTypedValue,
  workDateYesterday,
} from '../workstreamWorkDate'

export interface WorkstreamWorkDateProps {
  /** The chosen time (ISO), or null for Now. */
  value: string | null
  /** Adding: Now means "the time of the save" (null). Editing: Now picks the current time. */
  allowNow: boolean
  onChange: (value: string | null) => void
  disabled?: boolean
  /** An entry KR Homebase wrote itself: its date is shown and cannot change (web patch 595). */
  locked?: boolean
}

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']

/** Color, type, border, and general-esthetic utilities (Communication Colors, as the toolbar buttons beside it). */
const STYLES = {
  // The chip's colors come from exactly one of `chipNow` and `chipChosen`: two color utilities on one element are
  // settled by Tailwind's stylesheet order, not the class order, so the chosen colors must not sit beside the plain ones.
  chip: 'cursor-pointer rounded-[3px] border bg-transparent text-[11px] font-bold leading-tight whitespace-nowrap hover:border-(--kr-theme-communication-accent-strong) hover:text-(color:--kr-theme-communication-text) disabled:cursor-not-allowed disabled:opacity-40',
  chipNow: 'border-(--kr-theme-communication-line) text-(color:--kr-theme-communication-text-muted)',
  chipChosen: 'border-(--kr-theme-communication-accent-strong) text-(color:--kr-theme-communication-accent)',
  chipLocked: 'rounded-[3px] border border-dashed border-(--kr-theme-communication-line) text-[11px] font-bold leading-tight whitespace-nowrap text-(color:--kr-theme-communication-text-muted)',
  popup: 'rounded-[3px] border border-(--kr-theme-communication-accent-strong) bg-(--kr-theme-communication-surface-raised) shadow-[0_6px_18px_rgba(0,0,0,.35)]',
  typed: 'rounded-[3px] border border-(--kr-theme-communication-line) bg-(--kr-theme-communication-composer-surface) text-[11px] text-(color:--kr-theme-communication-text) outline-none focus:border-(--kr-theme-communication-accent-strong)',
  typedBad: 'rounded-[3px] border border-(--kr-theme-orange) bg-(--kr-theme-communication-composer-surface) text-[11px] text-(color:--kr-theme-communication-text) outline-none',
  heading: 'text-[11px] font-bold text-(color:--kr-theme-communication-text)',
  step: 'cursor-pointer rounded-[3px] border-0 bg-transparent text-[12px] font-bold leading-none text-(color:--kr-theme-communication-text-muted) hover:text-(color:--kr-theme-communication-accent)',
  weekday: 'text-center text-[10px] font-bold text-(color:--kr-theme-communication-text-subtle)',
  // A day's look: exactly one of these (see `chip` above for why).
  day: 'cursor-pointer rounded-[3px] border border-transparent bg-transparent text-[11px] leading-none text-(color:--kr-theme-communication-text) hover:border-(--kr-theme-communication-accent-strong)',
  dayOther: 'cursor-pointer rounded-[3px] border border-transparent bg-transparent text-[11px] leading-none text-(color:--kr-theme-communication-text-subtle) hover:border-(--kr-theme-communication-accent-strong)',
  dayToday: 'cursor-pointer rounded-[3px] border border-(--kr-theme-communication-line) bg-transparent text-[11px] font-bold leading-none text-(color:--kr-theme-communication-text) hover:border-(--kr-theme-communication-accent-strong)',
  dayChosen: 'cursor-pointer rounded-[3px] border border-(--kr-theme-communication-accent-strong) bg-(--kr-theme-communication-accent-strong) text-[11px] font-bold leading-none text-(color:--kr-theme-communication-surface-raised)',
  dayFuture: 'cursor-not-allowed rounded-[3px] border border-transparent bg-transparent text-[11px] leading-none text-(color:--kr-theme-communication-text-subtle) opacity-40',
  // The time field and its list (web patch 596). One border color each (see `chip` above for why).
  time: 'rounded-[3px] border border-(--kr-theme-communication-line) bg-(--kr-theme-communication-composer-surface) text-[11px] text-(color:--kr-theme-communication-text) outline-none focus:border-(--kr-theme-communication-accent-strong)',
  timeBad: 'rounded-[3px] border border-(--kr-theme-orange) bg-(--kr-theme-communication-composer-surface) text-[11px] text-(color:--kr-theme-communication-text) outline-none',
  timeToggle: 'cursor-pointer rounded-[3px] border border-(--kr-theme-communication-line) bg-transparent text-(color:--kr-theme-communication-text-muted) hover:border-(--kr-theme-communication-accent-strong) hover:text-(color:--kr-theme-communication-text)',
  timeList: 'rounded-[3px] border border-(--kr-theme-communication-accent-strong) bg-(--kr-theme-communication-surface-raised) shadow-[0_4px_12px_rgba(0,0,0,.35)]',
  timeOption: 'cursor-pointer border-0 bg-transparent text-left text-[11px] leading-none text-(color:--kr-theme-communication-text) hover:bg-(--kr-theme-communication-reaction-surface)',
  timeOptionChosen: 'cursor-pointer border-0 bg-(--kr-theme-communication-accent-strong) text-left text-[11px] font-bold leading-none text-(color:--kr-theme-communication-surface-raised)',
  button: 'cursor-pointer rounded-[3px] border border-(--kr-theme-communication-line) bg-transparent text-[11px] font-bold leading-tight text-(color:--kr-theme-communication-text-muted) hover:border-(--kr-theme-communication-accent-strong) hover:text-(color:--kr-theme-communication-text)',
} as const

/** Padding, spacing, display, and layout utilities. */
const LAYOUT_STYLES = {
  // `ml-auto` puts the chip at the right end of the toolbar; the pop-up hangs from it, over the note.
  root: 'relative ml-auto inline-flex',
  chip: 'px-[6px] h-[22px] gap-[4px] inline-flex items-center',
  icon: 'size-[12px] shrink-0',
  // One column held to the pop-up's width (web patch 596): a wide row can no longer push the calendar past the edge.
  popup: 'absolute top-[calc(100%+3px)] right-0 z-[60] w-[236px] p-[6px] gap-[4px] grid grid-cols-[minmax(0,1fr)]',
  typed: 'px-[5px] h-[22px] w-full box-border',
  header: 'gap-[4px] flex items-center justify-between',
  step: 'px-[6px] h-[20px]',
  grid: 'gap-[1px] grid grid-cols-[repeat(7,minmax(0,1fr))]',
  day: 'h-[22px] p-0',
  footer: 'gap-[3px] flex min-w-0 items-center',
  button: 'px-[5px] h-[22px] shrink-0',
  timeField: 'relative min-w-0 flex-1 gap-[1px] flex items-center',
  time: 'px-[4px] h-[22px] min-w-0 w-full box-border',
  timeToggle: 'h-[22px] w-[16px] p-0 shrink-0 inline-flex items-center justify-center',
  timeChevron: 'size-[10px]',
  // Opens upward over the calendar, so it never leaves the pop-up's area; about seven times show at once.
  timeList: 'absolute bottom-[calc(100%+2px)] left-0 z-[61] w-[76px] max-h-[136px] p-[1px] grid overflow-y-auto',
  timeOption: 'px-[5px] h-[18px]',
} as const

/** The date chip and, while open, its pop-up. Drawn inside a wrapping flex toolbar. */
export default function WorkstreamWorkDate({ allowNow, disabled = false, locked = false, onChange, value }: WorkstreamWorkDateProps) {
  const [open, setOpen] = useState(false)
  const [typed, setTyped] = useState('')
  const [typedBad, setTypedBad] = useState(false)
  const [shown, setShown] = useState(() => monthOf(value))
  const rootRef = useRef<HTMLSpanElement>(null)
  const chipRef = useRef<HTMLButtonElement>(null)
  const popupId = useId()
  const label = workDateShortLabel(value)
  const chosen = value ? new Date(value) : new Date()

  // A press anywhere outside the chip and its pop-up closes the pop-up.
  useEffect(() => {
    if (!open) return
    function closeOutside(event: PointerEvent): void {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    // The page it is drawn on: the main window's, or a pop-out's (web patch 627).
    const page = rootRef.current?.ownerDocument ?? document
    page.addEventListener('pointerdown', closeOutside, true)
    return () => page.removeEventListener('pointerdown', closeOutside, true)
  }, [open])

  if (locked) {
    return (
      <span className={LAYOUT_STYLES.root}>
        <span
          className={`${LAYOUT_STYLES.chip} ${STYLES.chipLocked}`}
          data-kr-element="workstream-work-date-locked"
          title="KR Homebase wrote this entry itself (a document or email it sent), so its date cannot change."
        >
          <KRHomebaseIcon className={LAYOUT_STYLES.icon} name="lock" />
          {label}
        </span>
      </span>
    )
  }

  function openPopup(): void {
    setShown(monthOf(value))
    setTyped(workDateTypedValue(value))
    setTypedBad(false)
    setOpen(true)
  }

  function close(refocus: boolean): void {
    setOpen(false)
    if (refocus) chipRef.current?.focus()
  }

  /** Takes a new choice and shows it in the typing line and the calendar. */
  function pick(next: string | null): void {
    onChange(next)
    setTyped(workDateTypedValue(next))
    setTypedBad(false)
    setShown(monthOf(next))
  }

  /** Reads the typing line; a line that cannot be read is marked and changes nothing. */
  function applyTyped(): boolean {
    const next = workDateParseTyped(typed, value)
    if (!next) {
      setTypedBad(true)
      return false
    }
    pick(next)
    return true
  }

  function stepMonth(by: number): void {
    setShown((current) => {
      const date = new Date(current.year, current.month + by, 1)
      return { year: date.getFullYear(), month: date.getMonth() }
    })
  }

  // Escape closes the pop-up only: marked handled, so a dialog around the editor stays open (web patch 592).
  function handleKeyDown(event: ReactKeyboardEvent<HTMLElement>): void {
    if (event.key === 'Escape' && open) {
      event.preventDefault()
      close(true)
    }
  }

  const days = workDateMonthDays(shown.year, shown.month)
  const latest = new Date()
  const atLatestMonth = shown.year > latest.getFullYear() || (shown.year === latest.getFullYear() && shown.month >= latest.getMonth())

  return (
    <span className={LAYOUT_STYLES.root} ref={rootRef} onKeyDown={handleKeyDown}>
      <button
        aria-controls={open ? popupId : undefined}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={`When the work was done: ${label}`}
        className={`${LAYOUT_STYLES.chip} ${STYLES.chip} ${value && allowNow ? STYLES.chipChosen : STYLES.chipNow}`}
        data-kr-element="workstream-work-date"
        disabled={disabled}
        ref={chipRef}
        title="When the work was done"
        type="button"
        onClick={() => (open ? close(false) : openPopup())}
        onMouseDown={(event) => event.preventDefault()}
      >
        <KRHomebaseIcon className={LAYOUT_STYLES.icon} name="calendar" />
        {label}
      </button>
      {open ? (
        <div aria-label="Date and time the work was done" className={`${LAYOUT_STYLES.popup} ${STYLES.popup}`} data-kr-element="workstream-work-date-editor" id={popupId} role="dialog">
          {/* Typing line: a date typed in words or numbers; Enter takes it and closes */}
          <input
            aria-invalid={typedBad}
            aria-label="Type a date and time, for example 11/24 3pm or yesterday 9am"
            autoFocus
            className={`${LAYOUT_STYLES.typed} ${typedBad ? STYLES.typedBad : STYLES.typed}`}
            placeholder="11/24 3pm, yesterday 9am"
            title="Type a date and time (11/24/2026 3:00 PM, 11/24 3pm, yesterday 9am), then press Enter"
            type="text"
            value={typed}
            onBlur={() => {
              if (typed.trim() && typed !== workDateTypedValue(value)) applyTyped()
            }}
            onChange={(event) => {
              setTyped(event.target.value)
              setTypedBad(false)
            }}
            onKeyDown={(event) => {
              if (event.key !== 'Enter') return
              event.preventDefault()
              if (applyTyped()) close(true)
            }}
          />
          {/* Month heading with the previous and next month */}
          <div className={LAYOUT_STYLES.header}>
            <button aria-label="Previous month" className={`${LAYOUT_STYLES.step} ${STYLES.step}`} type="button" onClick={() => stepMonth(-1)}>
              ‹
            </button>
            <span className={STYLES.heading}>{workDateMonthHeading(shown.year, shown.month)}</span>
            <button aria-label="Next month" className={`${LAYOUT_STYLES.step} ${STYLES.step}`} disabled={atLatestMonth} type="button" onClick={() => stepMonth(1)}>
              ›
            </button>
          </div>
          {/* The month's days, Sunday first; days after today cannot be chosen */}
          <div className={LAYOUT_STYLES.grid} role="grid">
            {WEEKDAYS.map((weekday) => (
              <span className={STYLES.weekday} key={weekday}>
                {weekday}
              </span>
            ))}
            {days.map((day) => {
              const isChosen = day.year === chosen.getFullYear() && day.month === chosen.getMonth() && day.day === chosen.getDate()
              const look = day.future ? STYLES.dayFuture : isChosen ? STYLES.dayChosen : day.today ? STYLES.dayToday : day.inMonth ? STYLES.day : STYLES.dayOther
              return (
                <button
                  aria-current={day.today ? 'date' : undefined}
                  aria-pressed={isChosen}
                  className={`${LAYOUT_STYLES.day} ${look}`}
                  disabled={day.future}
                  key={`${day.year}-${day.month}-${day.day}`}
                  type="button"
                  onClick={() => {
                    const next = workDateOnDay(value, day.year, day.month, day.day)
                    if (next) pick(next)
                  }}
                >
                  {day.day}
                </button>
              )
            })}
          </div>
          {/* The time (typed, or from the half-hour list), and the quick picks */}
          <div className={LAYOUT_STYLES.footer}>
            <WorkTimeField value={value} onPick={(clock) => {
              const next = workDateAtClock(value, clock)
              if (next) pick(next)
              return Boolean(next)
            }} />
            <button className={`${LAYOUT_STYLES.button} ${STYLES.button}`} title={allowNow ? 'The time of the save' : 'The current time'} type="button" onClick={() => pick(allowNow ? null : new Date().toISOString())}>
              Now
            </button>
            <button className={`${LAYOUT_STYLES.button} ${STYLES.button}`} title="This time yesterday" type="button" onClick={() => pick(workDateYesterday())}>
              Yesterday
            </button>
            <button className={`${LAYOUT_STYLES.button} ${STYLES.button}`} type="button" onClick={() => close(true)}>
              Done
            </button>
          </div>
        </div>
      ) : null}
    </span>
  )
}

/**
 * The time of the work (web patch 596): a small field that takes typed words (`4:02 PM`, `4pm`, `16:02`; Enter or
 * leaving the field) and, beside it, a list of every half hour. It replaces the browser's own time field, whose
 * picker was far larger than the pop-up. A time that cannot be read, or one later than now on today, is marked and
 * changes nothing. Escape closes the list only.
 *
 * @param props.onPick - Takes `HH:MM`; returns false when the time is not allowed (after the end of today).
 */
function WorkTimeField({ onPick, value }: { value: string | null; onPick: (clock: string) => boolean }) {
  const [text, setText] = useState(() => workDateClockLabel(value))
  const [bad, setBad] = useState(false)
  const [listOpen, setListOpen] = useState(false)
  const listRef = useRef<HTMLDivElement>(null)
  const listId = useId()
  const current = workDateClockValue(value)

  // A choice made elsewhere (a day, Now, Yesterday) shows here.
  useEffect(() => {
    setText(workDateClockLabel(value))
    setBad(false)
  }, [value])

  // The open list starts at the half hour nearest the current time. Only the list scrolls: `scrollIntoView` would also
  // scroll the page around it (seen in the browser, Nov 30, 2026).
  useEffect(() => {
    const list = listRef.current
    if (!listOpen || !list) return
    const nearest = `${current.slice(0, 3)}${Number(current.slice(3)) < 30 ? '00' : '30'}`
    const option = list.querySelector<HTMLElement>(`[data-clock="${nearest}"]`)
    if (option) list.scrollTop = option.offsetTop - (list.clientHeight - option.offsetHeight) / 2
  }, [current, listOpen])

  function apply(): boolean {
    const clock = workDateParseClock(text)
    const taken = clock ? onPick(clock) : false
    setBad(!taken)
    return taken
  }

  return (
    <span className={LAYOUT_STYLES.timeField}>
      <input
        aria-invalid={bad}
        aria-label="Time the work was done, for example 4:02 PM"
        className={`${LAYOUT_STYLES.time} ${bad ? STYLES.timeBad : STYLES.time}`}
        data-kr-element="workstream-work-time"
        title="Type a time (4:02 PM, 4pm, 16:02) and press Enter, or pick one from the list"
        type="text"
        value={text}
        onBlur={() => {
          if (text !== workDateClockLabel(value)) apply()
        }}
        onChange={(event) => {
          setText(event.target.value)
          setBad(false)
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault()
            apply()
          } else if (event.key === 'ArrowDown') {
            event.preventDefault()
            setListOpen(true)
          } else if (event.key === 'Escape' && listOpen) {
            event.preventDefault()
            event.stopPropagation()
            setListOpen(false)
          }
        }}
      />
      <button
        aria-controls={listOpen ? listId : undefined}
        aria-expanded={listOpen}
        aria-label="Choose a time"
        className={`${LAYOUT_STYLES.timeToggle} ${STYLES.timeToggle}`}
        title="Choose a time"
        type="button"
        onClick={() => setListOpen((open) => !open)}
      >
        <KRHomebaseIcon className={`${LAYOUT_STYLES.timeChevron} ${listOpen ? 'rotate-180' : ''}`} name="chevron" />
      </button>
      {listOpen ? (
        <div
          aria-label="Times"
          className={`${LAYOUT_STYLES.timeList} ${STYLES.timeList}`}
          data-kr-element="workstream-work-time-list"
          id={listId}
          ref={listRef}
          role="listbox"
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.preventDefault()
              event.stopPropagation()
              setListOpen(false)
            }
          }}
        >
          {WORK_DATE_CLOCK_CHOICES.map((choice) => (
            <button
              aria-selected={choice.value === current}
              className={`${LAYOUT_STYLES.timeOption} ${choice.value === current ? STYLES.timeOptionChosen : STYLES.timeOption}`}
              data-clock={choice.value}
              key={choice.value}
              role="option"
              type="button"
              onClick={() => {
                setBad(!onPick(choice.value))
                setListOpen(false)
              }}
            >
              {choice.label}
            </button>
          ))}
        </div>
      ) : null}
    </span>
  )
}

/** The month a choice is in (now's month for Now). */
function monthOf(iso: string | null): { year: number; month: number } {
  const date = iso ? new Date(iso) : new Date()
  const shown = Number.isNaN(date.getTime()) ? new Date() : date
  return { year: shown.getFullYear(), month: shown.getMonth() }
}
