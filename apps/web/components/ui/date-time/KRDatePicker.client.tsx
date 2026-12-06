'use client'
// file: apps/web/components/ui/date-time/KRDatePicker.client.tsx
/**
 * The date picker of the family, the "Accounting DTP" (the requester, Dec 6, 2026; built in `apps/test` in web patch
 * 661, moved here with plan stage D4): Billing's `AccountingDatePicker` (the requester's favourite for how it works)
 * with the family's keys and a condensed calendar of its own (`KRMonthGrid`) in place of the browser's. Plan:
 * `docs/16_Date_Time_Picker_Plan.md`, stages D2, D4 and D6.
 *
 * Used by Billing's five dates (through `AccountingDatePicker`, which keeps Billing's MM/DD/YYYY text), and in place of
 * the browser's date box (`<input type="date">`): the date of birth and formation date, the matter's opened date, a new
 * task's due date, bar admissions, the pay period's start, employee documents and the billing note test.
 *
 * How it works (rules in `dateTimeRules.ts`):
 * - The box shows MM/DD/YYYY. Typing is never rewritten while it happens; Enter or leaving the box reads it (every form
 *   Billing reads; no words) and writes it as MM/DD/YYYY. A box that cannot be read turns red (`aria-invalid`) and
 *   gives nothing.
 * - Keys: T and N today, M and H the first and end of the month, Y and R the first and end of the year, + (or =) and −
 *   a day, Up and Down as + and −, Alt + Down opens the calendar, Enter takes the text, Escape closes the calendar or
 *   puts back the date the box had when it was entered. − is typed while a date is being typed (`2026-12-04`); see
 *   `keyActs`. Every other key is the browser's: only a key the picker uses is marked handled.
 * - The calendar button (or Alt + Down) opens the condensed month grid with Today, Clear and the keys help
 *   (`KRPickerHelp`). It is drawn into the page's body by default (`layer="portal"`), so a dialog that hides what
 *   overflows it does not cut it off.
 * - The value given to the screen is `YYYY-MM-DD` ('' for none).
 * - **Two looks.** Alone, the family's own box (`tone`). With `fieldClassName`, the screen's own field look, so the box
 *   matches its neighbours on a form (the Billing dialogs, the contact editor); then the box fills its row, as
 *   `AccountingDatePicker` did, and `className` places or sizes the whole picker.
 * - **The typed text** may be owned by the screen (`text` and `onTextChange`): Billing keeps what was typed, as typed,
 *   so its forms are dirty while a person types, as before.
 */

import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import KRHomebaseIcon from '@/components/ui/KRHomebaseIcon.client'
import { applyDateKey, DATE_KEYS_TIP, firmToday, formatDisplayDate, keyActs, parseTypedDate, readPickerKey, withinLimits, type DateLimits } from './dateTimeRules'
import KRMonthGrid from './KRMonthGrid.client'
import KRPickerLayer, { type PickerLayerKind } from './KRPickerLayer.client'
import { KRPickerHelp } from './KRPickerKeys.client'
import { usePressOutside } from './pickerHooks.client'
import { PICKER_TONES, type PickerTone } from './pickerTones'

/** Color, type, border, and general-esthetic utilities. */
const STYLES = {
  icon: 'size-[13px]',
  // With the screen's own look: its border and ring give way to red while the box holds no date (`!`, as
  // `AccountingDatePicker` did).
  fieldBad: 'border-(--kr-theme-danger)! ring-1 ring-(--kr-theme-danger) text-(color:--kr-theme-danger)!',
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
  // The picker's width when the screen gives none: room for MM/DD/YYYY and the button.
  rootWidth: 'w-[112px]',
  // With the screen's look: a row-filling box (as `AccountingDatePicker`'s wrapper).
  rootFill: 'relative flex min-w-0',
  // 24px tall (Density Contract: fields 22px to 26px); room on the right for the calendar button.
  field: 'pl-[5px] pr-[22px] h-[24px] w-full min-w-0 box-border',
  fieldFill: 'min-w-0 flex-1 pr-[24px]',
  calendarButton: 'absolute right-[2px] top-1/2 h-[20px] w-[18px] p-0 -translate-y-1/2 inline-flex items-center justify-center',
  // `relative`: the keys help panel covers the calendar from its corner.
  popup: 'relative w-[162px] p-[4px] gap-[3px] grid',
  footer: 'gap-[3px] flex items-center',
  footerButton: 'px-[6px] h-[20px]',
  spacer: 'flex-1',
} as const

/** Props of the date picker. The screen owns the value. */
export interface KRDatePickerProps {
  /** The date (`YYYY-MM-DD`), or '' for none. */
  value: string
  /** A settled date (`YYYY-MM-DD`, or '' when cleared). With `onTextChange`, called on every settle. */
  onChange: (value: string) => void
  /** True while the box holds a date (also while typing, so a Save can wait); the red shows only after leaving. */
  onValidationChange?: (valid: boolean) => void
  /** The typed text, when the screen owns it (Billing); the picker shows it as it is. */
  text?: string
  /** Every keystroke's text, when the screen owns the text. */
  onTextChange?: (text: string) => void
  /** The earliest and latest date; keys and the calendar stay inside them, a typed date outside turns red. */
  limits?: DateLimits
  /** Nothing after today (Central Time): a date of birth. */
  noFuture?: boolean
  /** Whether the box may be left empty (Clear in the calendar). Default true. */
  allowEmpty?: boolean
  tone?: PickerTone
  /** Where the calendar is drawn (`KRPickerLayer`). Default `portal`. */
  layer?: PickerLayerKind
  disabled?: boolean
  /** Read only (a locked record): the text alone, no keys and no calendar. */
  readOnly?: boolean
  id?: string
  name?: string
  /** The box's `data-kr-element`. */
  markerElement?: string
  /** The screen's own look for the box (see the file comment); without it the family's look. */
  fieldClassName?: string
  /** Placement or width of the whole picker (a Tailwind class); alone, in place of the default 112px. */
  className?: string
  /** A sentence put before the keys in the box's tip (a field's problem, from the screen). */
  title?: string
  /** Marked as wrong by the screen (its own check), as well as by the picker. */
  'aria-invalid'?: boolean | 'true'
  'aria-label'?: string
}

/**
 * The typed date box with its keys and its condensed calendar. Holds the typed text (unless the screen owns it) and
 * whether the calendar is open; gives the screen `YYYY-MM-DD` (or '') when a key, a day, Enter or leaving the box
 * settles a date.
 *
 * @returns The box, the calendar button and, while open, the calendar pop-up (`role="dialog"`).
 */
export default function KRDatePicker(props: KRDatePickerProps) {
  const { allowEmpty = true, className, disabled = false, fieldClassName, id, layer = 'portal', markerElement, name, noFuture = false, onChange, onTextChange, onValidationChange, readOnly = false, tone = 'page', value } = props
  const look = PICKER_TONES[tone]
  const owned = props.text !== undefined
  const [ownText, setOwnText] = useState(() => formatDisplayDate(value))
  const text = owned ? (props.text ?? '') : ownText
  const [bad, setBad] = useState(false)
  const [open, setOpen] = useState<'button' | 'keys' | null>(null)
  const [today, setToday] = useState('')
  const rootRef = useRef<HTMLSpanElement>(null)
  const layerRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  // The value when the box was entered: Escape puts it back.
  const startRef = useRef(value)
  const popupId = useId()

  /** The limits, with today as the latest when nothing after today is allowed (read when used). */
  function currentLimits(): DateLimits {
    if (!noFuture) return props.limits ?? {}
    const max = firmToday()
    const given = props.limits?.max
    return { ...props.limits, max: given && given < max ? given : max }
  }
  const limits = currentLimits()

  // A value set from outside (another control, a reset) shows in the box; a box whose text already means that value
  // (a date being typed) is left as it is.
  useEffect(() => {
    if (owned) return
    setOwnText((current) => ((parseTypedDate(current, firmToday(), currentLimits()) ?? '') === value ? current : formatDisplayDate(value)))
    setBad(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a new value from outside writes the box
  }, [value, owned])

  const closeCalendar = useCallback(() => setOpen(null), [])
  usePressOutside([rootRef, layerRef], open !== null, closeCalendar)

  /** Gives the screen a settled date and shows it. */
  function settle(date: string): void {
    setBad(false)
    onValidationChange?.(true)
    if (owned) {
      onChange(date)
      return
    }
    setOwnText(formatDisplayDate(date))
    if (date !== value) onChange(date)
  }

  /** Reads the typed text: a date inside the limits settles; empty clears when allowed; anything else turns red. */
  function commitText(): boolean {
    if (!text.trim()) {
      if (allowEmpty) settle('')
      else {
        setBad(true)
        onValidationChange?.(false)
      }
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

  function openCalendar(how: 'button' | 'keys'): void {
    setToday(firmToday())
    setOpen(how)
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>): void {
    if (readOnly) return
    if (event.altKey && !event.ctrlKey && !event.metaKey && event.key === 'ArrowDown') {
      event.preventDefault()
      openCalendar('keys')
      return
    }
    const key = readPickerKey(event, 'date')
    if (!key) return
    if (key === 'accept') {
      setOpen(null)
      // Enter on a box that already shows its date is left to the form around it (a Save on Enter still works).
      if (!bad && text === formatDisplayDate(value)) return
      event.preventDefault()
      commitText()
      return
    }
    if (key === 'cancel') {
      // Marked handled, so a dialog around the picker stays open (as WorkStream's pop-up, web patch 592).
      event.preventDefault()
      if (open) setOpen(null)
      else settle(startRef.current)
      return
    }
    const now = firmToday()
    const parsed = parseTypedDate(text, now, limits)
    const box = { text, selectionStart: event.currentTarget.selectionStart, selectionEnd: event.currentTarget.selectionEnd }
    if (!keyActs(key, event, box, Boolean(parsed))) return
    event.preventDefault()
    const next = applyDateKey(key, parsed ?? (value || null), now, limits)
    if (!next) return
    settle(next)
    // The caret at the end, so the next − steps again.
    const input = event.currentTarget
    requestAnimationFrame(() => input.setSelectionRange(input.value.length, input.value.length))
  }

  /** A day, Today or Clear from the calendar: settle it, close, and give the keyboard back to the box. */
  function chooseFromCalendar(date: string): void {
    settle(date)
    setOpen(null)
    inputRef.current?.focus()
  }

  const rootClass = fieldClassName ? `${LAYOUT_STYLES.rootFill} ${className ?? ''}` : `${LAYOUT_STYLES.root} ${className ?? LAYOUT_STYLES.rootWidth}`
  const fieldClass = fieldClassName ? `${fieldClassName} ${LAYOUT_STYLES.fieldFill} ${bad ? STYLES.fieldBad : ''}` : `${LAYOUT_STYLES.field} ${bad ? look.fieldBad : look.field}`
  const tip = `${props.title ? `${props.title} ` : ''}${bad ? `Not a date${limits.max || limits.min ? ' in range' : ''}. ` : ''}${DATE_KEYS_TIP}`

  return (
    <span className={rootClass} ref={rootRef}>
      <input
        aria-controls={open ? popupId : undefined}
        aria-invalid={bad || props['aria-invalid'] ? true : undefined}
        aria-label={props['aria-label']}
        autoComplete="off"
        className={fieldClass}
        data-kr-element={markerElement}
        disabled={disabled}
        id={id}
        inputMode="numeric"
        name={name}
        placeholder="MM/DD/YYYY"
        readOnly={readOnly}
        ref={inputRef}
        title={tip}
        type="text"
        value={text}
        onBlur={() => {
          if (!readOnly && (bad || text !== formatDisplayDate(value))) commitText()
        }}
        onChange={(event) => {
          const next = event.target.value
          if (owned) onTextChange?.(next)
          else setOwnText(next)
          setBad(false)
          onValidationChange?.(Boolean(parseTypedDate(next, firmToday(), limits)) || (allowEmpty && !next.trim()))
        }}
        onFocus={(event) => {
          startRef.current = value
          event.currentTarget.select()
        }}
        onKeyDown={handleKeyDown}
      />
      {readOnly ? null : (
        <button
          aria-expanded={open !== null}
          aria-haspopup="dialog"
          aria-label="Open calendar"
          className={`${LAYOUT_STYLES.calendarButton} ${look.toggle}`}
          disabled={disabled}
          tabIndex={-1}
          title="Open calendar (Alt + Down)"
          type="button"
          onClick={() => (open ? setOpen(null) : openCalendar('button'))}
          onMouseDown={(event) => event.preventDefault()}
        >
          <KRHomebaseIcon className={STYLES.icon} name="calendar" />
        </button>
      )}
      {open && today ? (
        <KRPickerLayer anchorRef={rootRef} layer={layer} layerRef={layerRef}>
          <div
            aria-label="Choose a date"
            className={`${LAYOUT_STYLES.popup} ${look.popup}`}
            data-kr-element="kr-date-picker-calendar"
            id={popupId}
            role="dialog"
            onKeyDown={(event) => {
              if (event.key !== 'Escape' || event.defaultPrevented) return
              event.preventDefault()
              setOpen(null)
              inputRef.current?.focus()
            }}
          >
            <KRMonthGrid autoFocus={open === 'keys'} limits={limits} today={today} tone={tone} value={value || null} onPick={chooseFromCalendar} />
            {/* Footer: today, Clear when the box may be empty, and the keys help */}
            <div className={LAYOUT_STYLES.footer}>
              <button className={`${LAYOUT_STYLES.footerButton} ${look.button}`} disabled={!withinLimits(today, limits)} title="Today (T or N)" type="button" onClick={() => chooseFromCalendar(today)}>
                Today
              </button>
              {allowEmpty ? (
                <button className={`${LAYOUT_STYLES.footerButton} ${look.button}`} title="No date" type="button" onClick={() => chooseFromCalendar('')}>
                  Clear
                </button>
              ) : null}
              <span className={LAYOUT_STYLES.spacer} />
              <KRPickerHelp kind="date" tone={tone} />
            </div>
          </div>
        </KRPickerLayer>
      ) : null}
    </span>
  )
}
