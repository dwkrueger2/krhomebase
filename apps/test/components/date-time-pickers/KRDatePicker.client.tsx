'use client'
// file: apps/test/components/date-time-pickers/KRDatePicker.client.tsx
/**
 * Development only (web patch 661; the requester, Dec 6, 2026). The date picker of the family, the "Accounting DTP":
 * Billing's `AccountingDatePicker` (the requester's favourite for how it works) with the family's keys and a condensed
 * calendar of its own (`KRMonthGrid`) in place of the browser's. It is also meant for a date of birth and wherever a
 * browser date box (`<input type="date">`) is used today. Plan: `docs/16_Date_Time_Picker_Plan.md`, stages D2 and D6.
 *
 * How it works (rules in `dateTimeRules.ts`):
 * - The box shows MM/DD/YYYY. Typing is never rewritten while it happens; Enter or leaving the box reads it (every form
 *   Billing reads) and writes it as MM/DD/YYYY. A box that cannot be read turns red (`aria-invalid`) and gives nothing.
 * - Keys: T today, M and H the first and end of the month, Y and R the first and end of the year, + (or =) and − a day,
 *   Up and Down as + and −, Enter takes the text, Escape closes the calendar or puts back the date the box had when it
 *   was entered. − is typed while a date is being typed (`2026-12-04`); see `keyActs`.
 * - The calendar button (or Alt + Down) opens the condensed month grid with Today and Clear.
 * - The value given to the screen is `YYYY-MM-DD` ('' for none). Billing would turn it into MM/DD/YYYY until the
 *   requester decides otherwise (plan, decision 5).
 */

import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import KRHomebaseIcon from '@/components/ui/KRHomebaseIcon.client'
import { applyDateKey, DATE_KEYS_TIP, firmToday, formatDisplayDate, keyActs, parseTypedDate, readPickerKey, withinLimits, type DateLimits } from './dateTimeRules'
import KRMonthGrid from './KRMonthGrid.client'
import { usePressOutside } from './pickerHooks.client'
import { PICKER_TONES, type PickerTone } from './pickerTones'

/** Color, type, border, and general-esthetic utilities. */
const STYLES = {
  icon: 'size-[13px]',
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
  root: 'relative inline-flex min-w-0',
  // 24px tall (Density Contract: fields 22px to 26px); room on the right for the calendar button.
  field: 'pl-[5px] pr-[22px] h-[24px] min-w-0 box-border',
  // The box's width when the screen gives none: room for MM/DD/YYYY and the button.
  fieldWidth: 'w-[112px]',
  calendarButton: 'absolute right-[2px] top-1/2 h-[20px] w-[18px] p-0 -translate-y-1/2 inline-flex items-center justify-center',
  popup: 'absolute top-[calc(100%+2px)] left-0 z-[60] w-[162px] p-[4px] gap-[3px] grid',
  footer: 'gap-[3px] flex items-center justify-between',
  footerButton: 'px-[6px] h-[20px]',
} as const

/** Props of the date picker. The screen owns the value. */
export interface KRDatePickerProps {
  /** The date (`YYYY-MM-DD`), or '' for none. */
  value: string
  onChange: (value: string) => void
  /** True while the box holds a date (also while typing, so a Save can wait); the red shows only after leaving. */
  onValidationChange?: (valid: boolean) => void
  /** The earliest and latest date; keys and the calendar stay inside them, a typed date outside turns red. */
  limits?: DateLimits
  /** Whether the box may be left empty (Clear in the calendar). Default true. */
  allowEmpty?: boolean
  tone?: PickerTone
  disabled?: boolean
  /** Read only (a locked record): the text alone, no keys and no calendar. */
  readOnly?: boolean
  id?: string
  name?: string
  dataKrElement?: string
  /** The box's width (a Tailwind width class); in place of the default 112px, room for MM/DD/YYYY. */
  className?: string
  'aria-label'?: string
}

/**
 * The typed date box with its keys and its condensed calendar. Holds the typed text and whether the calendar is open;
 * gives the screen `YYYY-MM-DD` (or '') when a key, a day, Enter or leaving the box settles a date.
 *
 * @returns The box, the calendar button and, while open, the calendar pop-up (`role="dialog"`).
 */
export default function KRDatePicker({ allowEmpty = true, className, dataKrElement, disabled = false, id, limits = {}, name, onChange, onValidationChange, readOnly = false, tone = 'page', value, 'aria-label': ariaLabel }: KRDatePickerProps) {
  const look = PICKER_TONES[tone]
  const [text, setText] = useState(() => formatDisplayDate(value))
  const [bad, setBad] = useState(false)
  const [open, setOpen] = useState(false)
  const [today, setToday] = useState('')
  const rootRef = useRef<HTMLSpanElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  // The value when the box was entered: Escape puts it back.
  const startRef = useRef(value)
  const popupId = useId()

  // A value set from outside (another control, a reset) shows in the box.
  useEffect(() => {
    setText(formatDisplayDate(value))
    setBad(false)
  }, [value])

  const closeCalendar = useCallback(() => setOpen(false), [])
  usePressOutside(rootRef, open, closeCalendar)

  /** Gives the screen a settled date and shows it. */
  function settle(date: string): void {
    setText(formatDisplayDate(date))
    setBad(false)
    onValidationChange?.(true)
    if (date !== value) onChange(date)
  }

  /** Reads the typed text: a date inside the limits settles; empty clears when allowed; anything else turns red. */
  function commitText(): boolean {
    if (!text.trim()) {
      if (allowEmpty) settle('')
      else setBad(true)
      return allowEmpty
    }
    const date = parseTypedDate(text, firmToday(), limits)
    if (date && withinLimits(date, limits)) {
      settle(date)
      return true
    }
    setBad(true)
    onValidationChange?.(false)
    return false
  }

  function openCalendar(): void {
    setToday(firmToday())
    setOpen(true)
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>): void {
    if (readOnly) return
    if (event.altKey && event.key === 'ArrowDown') {
      event.preventDefault()
      openCalendar()
      return
    }
    const key = readPickerKey(event, 'date')
    if (!key) return
    if (key === 'accept') {
      event.preventDefault()
      commitText()
      setOpen(false)
      return
    }
    if (key === 'cancel') {
      // Marked handled, so a dialog around the picker stays open (as WorkStream's pop-up, web patch 592).
      event.preventDefault()
      if (open) setOpen(false)
      else settle(startRef.current)
      return
    }
    const today = firmToday()
    const parsed = parseTypedDate(text, today, limits)
    const box = { text, selectionStart: event.currentTarget.selectionStart, selectionEnd: event.currentTarget.selectionEnd }
    if (!keyActs(key, event, box, false, Boolean(parsed))) return
    event.preventDefault()
    const next = applyDateKey(key, parsed ?? (value || null), today, limits)
    if (!next) return
    settle(next)
    // The caret at the end, so the next − steps again.
    const input = event.currentTarget
    requestAnimationFrame(() => input.setSelectionRange(input.value.length, input.value.length))
  }

  const fieldLook = bad ? look.fieldBad : look.field

  return (
    <span className={LAYOUT_STYLES.root} ref={rootRef}>
      <input
        aria-controls={open ? popupId : undefined}
        aria-invalid={bad || undefined}
        aria-label={ariaLabel}
        autoComplete="off"
        className={`${LAYOUT_STYLES.field} ${className ?? LAYOUT_STYLES.fieldWidth} ${fieldLook}`}
        data-kr-element={dataKrElement}
        disabled={disabled}
        id={id}
        inputMode="numeric"
        name={name}
        placeholder="MM/DD/YYYY"
        readOnly={readOnly}
        ref={inputRef}
        title={bad ? `Not a date${limits.max || limits.min ? ' in range' : ''}. ${DATE_KEYS_TIP}` : DATE_KEYS_TIP}
        type="text"
        value={text}
        onBlur={() => {
          if (!readOnly && text !== formatDisplayDate(value)) commitText()
        }}
        onChange={(event) => {
          setText(event.target.value)
          setBad(false)
          onValidationChange?.(Boolean(parseTypedDate(event.target.value, firmToday(), limits)) || (allowEmpty && !event.target.value.trim()))
        }}
        onFocus={(event) => {
          startRef.current = value
          event.currentTarget.select()
        }}
        onKeyDown={handleKeyDown}
      />
      {readOnly ? null : (
        <button
          aria-expanded={open}
          aria-haspopup="dialog"
          aria-label="Open calendar"
          className={`${LAYOUT_STYLES.calendarButton} ${look.toggle}`}
          disabled={disabled}
          tabIndex={-1}
          title="Open calendar (Alt + Down)"
          type="button"
          onClick={() => (open ? setOpen(false) : openCalendar())}
          onMouseDown={(event) => event.preventDefault()}
        >
          <KRHomebaseIcon className={STYLES.icon} name="calendar" />
        </button>
      )}
      {open && today ? (
        <div
          aria-label="Choose a date"
          className={`${LAYOUT_STYLES.popup} ${look.popup}`}
          data-kr-element="kr-date-picker-calendar"
          id={popupId}
          role="dialog"
          onKeyDown={(event) => {
            if (event.key !== 'Escape') return
            event.preventDefault()
            setOpen(false)
            inputRef.current?.focus()
          }}
        >
          <KRMonthGrid
            limits={limits}
            today={today}
            tone={tone}
            value={value || null}
            onPick={(date) => {
              settle(date)
              setOpen(false)
              inputRef.current?.focus()
            }}
          />
          {/* Footer: today, and Clear when the box may be empty */}
          <div className={LAYOUT_STYLES.footer}>
            <button
              className={`${LAYOUT_STYLES.footerButton} ${look.button}`}
              disabled={!withinLimits(today, limits)}
              title="Today (T)"
              type="button"
              onClick={() => {
                settle(today)
                setOpen(false)
                inputRef.current?.focus()
              }}
            >
              Today
            </button>
            {allowEmpty ? (
              <button
                className={`${LAYOUT_STYLES.footerButton} ${look.button}`}
                title="No date"
                type="button"
                onClick={() => {
                  settle('')
                  setOpen(false)
                  inputRef.current?.focus()
                }}
              >
                Clear
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
    </span>
  )
}
