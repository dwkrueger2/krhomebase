'use client'
// file: apps/web/components/ui/date-time/KRTimeBox.client.tsx
/**
 * The time box of the date and time picker family (the requester, Dec 5 and Dec 6, 2026: "The time box should also
 * take + and − to step the hour"; built in `apps/test` in web patch 661, moved here with plan stage D4): WorkStream's
 * `WorkTimeField` (a typed time and a list of every half hour) with the family's keys.
 *
 * - Typed times only: what WorkStream read (`4:02 PM`, `4pm`, `16:02`, `9a`) and Attendance's `830p`; Enter or leaving
 *   the box takes it. A time that cannot be read, or that falls outside the limits, is marked and changes nothing.
 * - Keys (the requester's decisions of Dec 6, 2026): T and N now (N is the pop-up's Now when it gives one, `onNow`),
 *   Up and Down an hour, + (or =) and − an hour too, **Ctrl + Up and Ctrl + Down a minute**. Midnight rolls the date.
 *   Alt is not used (Alt + and Alt − were dropped, and Alt alone is the browser's again), and Ctrl + and Ctrl − stay the
 *   browser's zoom. A, P and M are typed, for am and pm. Every other key is the browser's (`readPickerKey`).
 * - Escape puts back the time the box shows for the choice, then (pressed again) is left to the pop-up around it.
 * - The ▾ button opens the half-hour list (Down is a key, not the list as in WorkStream's old box).
 */

import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import KRHomebaseIcon from '@/components/ui/KRHomebaseIcon.client'
import { applyTimeKey, clockLabel, firmNowWall, HALF_HOUR_CHOICES, parseTypedTime, readPickerKey, TIME_KEYS_TIP, withinLimits, type DateLimits } from './dateTimeRules'
import { PICKER_TONES, type PickerTone } from './pickerTones'

/** Padding, spacing, display, and layout utilities. */
const LAYOUT_STYLES = {
  root: 'relative min-w-0 flex-1 gap-[1px] flex items-center',
  field: 'px-[4px] h-[22px] min-w-0 w-full box-border',
  toggle: 'h-[22px] w-[16px] p-0 shrink-0 inline-flex items-center justify-center',
  chevron: 'size-[10px]',
  // Opens upward, over the calendar, so it stays inside the pop-up's area; about seven times show at once.
  list: 'absolute bottom-[calc(100%+2px)] left-0 z-[61] w-[76px] max-h-[136px] p-[1px] grid overflow-y-auto',
  option: 'px-[5px] h-[18px]',
} as const

/** Props of the time box; the pop-up around it owns the chosen date and time. */
export interface KRTimeBoxProps {
  /** The chosen wall clock in Central Time (`YYYY-MM-DDTHH:MM`), or null (the box shows now's time). */
  wall: string | null
  limits?: DateLimits
  tone: PickerTone
  /** Takes a new wall clock; returns false when it is not allowed (outside the limits). */
  onPick: (wall: string) => boolean
  /** N: the pop-up's Now (for a new WorkStream entry, "the time of the save"). Without it N is now, as T. */
  onNow?: () => void
  'aria-label'?: string
  /** The box's `data-kr-element`; its list is the same with `-list`. Default `kr-time-box`. */
  markerElement?: string
}

/**
 * The typed time with its keys and its half-hour list. Holds the typed text and whether the list is open; every key,
 * list choice, Enter or leaving the box calls `onPick` with a whole wall clock.
 *
 * @returns The box, the list button and, while open, the list (`role="listbox"`).
 */
export default function KRTimeBox({ limits = {}, markerElement = 'kr-time-box', onNow, onPick, tone, wall, 'aria-label': ariaLabel }: KRTimeBoxProps) {
  const look = PICKER_TONES[tone]
  const shownWall = wall ?? firmNowWall()
  const label = clockLabel(shownWall.slice(11, 16))
  const [text, setText] = useState(label)
  const [bad, setBad] = useState(false)
  const [listOpen, setListOpen] = useState(false)
  const listRef = useRef<HTMLDivElement>(null)
  const listId = useId()
  const current = shownWall.slice(11, 16)

  // A choice made elsewhere (a day, Now, a key) shows here.
  useEffect(() => {
    setText(label)
    setBad(false)
  }, [label])

  // The open list starts at the half hour nearest the time; only the list scrolls (as WorkStream's, web patch 596).
  useEffect(() => {
    const list = listRef.current
    if (!listOpen || !list) return
    const nearest = `${current.slice(0, 3)}${Number(current.slice(3)) < 30 ? '00' : '30'}`
    const option = list.querySelector<HTMLElement>(`[data-clock="${nearest}"]`)
    if (option) list.scrollTop = option.offsetTop - (list.clientHeight - option.offsetHeight) / 2
  }, [current, listOpen])

  /** Sends a wall clock on the chosen day; marks the box when it is refused. */
  function pick(next: string): boolean {
    const taken = withinLimits(next.slice(0, 10), limits) && onPick(next)
    setBad(!taken)
    return taken
  }

  /** Reads the typed text as a time on the chosen day. */
  function applyText(): boolean {
    const clock = parseTypedTime(text)
    if (!clock) {
      setBad(true)
      return false
    }
    return pick(`${shownWall.slice(0, 10)}T${clock}`)
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>): void {
    const key = readPickerKey(event, 'time')
    if (!key) return
    if (key === 'accept') {
      event.preventDefault()
      applyText()
      return
    }
    if (key === 'cancel') {
      if (listOpen) {
        event.preventDefault()
        event.stopPropagation()
        setListOpen(false)
      } else if (text !== label) {
        event.preventDefault()
        event.stopPropagation()
        setText(label)
        setBad(false)
      }
      return
    }
    event.preventDefault()
    if (key === 'now' && onNow) {
      onNow()
      return
    }
    const next = applyTimeKey(key, wall, firmNowWall(), limits)
    if (next) pick(next)
  }

  return (
    <span className={LAYOUT_STYLES.root}>
      <input
        aria-invalid={bad || undefined}
        aria-label={ariaLabel ?? 'Time, for example 4:02 PM'}
        autoComplete="off"
        className={`${LAYOUT_STYLES.field} ${bad ? look.fieldBad : look.field}`}
        data-kr-element={markerElement}
        title={`Type a time (4:02 PM, 4pm, 16:02, 830p) and press Enter, or pick one from the list. ${TIME_KEYS_TIP}`}
        type="text"
        value={text}
        onBlur={() => {
          if (text !== label) applyText()
        }}
        onChange={(event) => {
          setText(event.target.value)
          setBad(false)
        }}
        onFocus={(event) => event.currentTarget.select()}
        onKeyDown={handleKeyDown}
      />
      <button
        aria-controls={listOpen ? listId : undefined}
        aria-expanded={listOpen}
        aria-label="Choose a time"
        className={`${LAYOUT_STYLES.toggle} ${look.toggle}`}
        title="Choose a time"
        type="button"
        onClick={() => setListOpen((isOpen) => !isOpen)}
      >
        <KRHomebaseIcon className={`${LAYOUT_STYLES.chevron} ${listOpen ? 'rotate-180' : ''}`} name="chevron" />
      </button>
      {listOpen ? (
        <div
          aria-label="Times"
          className={`${LAYOUT_STYLES.list} ${look.list}`}
          data-kr-element={`${markerElement}-list`}
          id={listId}
          ref={listRef}
          role="listbox"
          onKeyDown={(event) => {
            if (event.key !== 'Escape') return
            event.preventDefault()
            event.stopPropagation()
            setListOpen(false)
          }}
        >
          {HALF_HOUR_CHOICES.map((choice) => (
            <button
              aria-selected={choice.value === current}
              className={`${LAYOUT_STYLES.option} ${choice.value === current ? look.optionChosen : look.option}`}
              data-clock={choice.value}
              key={choice.value}
              role="option"
              type="button"
              onClick={() => {
                pick(`${shownWall.slice(0, 10)}T${choice.value}`)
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
