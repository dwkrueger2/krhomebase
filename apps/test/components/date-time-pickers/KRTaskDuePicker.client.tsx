'use client'
// file: apps/test/components/date-time-pickers/KRTaskDuePicker.client.tsx
/**
 * Development only (web patch 661; the requester, Dec 6, 2026). The task due date of the family: Tasks' quick choices
 * (`TaskDueCell`: Today, Tomorrow, Next week, No date), whose last item, **Pick a date...**, opens the family's date
 * pop-up (`KRDateTimePopup`, a date alone) in place of the browser's date box. Plan: `docs/16_Date_Time_Picker_Plan.md`.
 *
 * - The quick choices come from Tasks' own rules (`dueChoices`, `shortDue`), with the firm's today (Central Time).
 * - Keys on the button: T today, + and − a day (from the due date, or today), Delete no date; Down or Enter opens the
 *   choices. In the choices: Up and Down move, Escape closes.
 * - In the date pop-up, Escape puts back the due date and returns to the choices' button.
 * - The value is `YYYY-MM-DD` or null (no date), as Tasks sends `dueDate`.
 */

import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { dueChoices, shortDue } from '@/features/tasks/taskGroups'
import { applyDateKey, firmToday, formatDisplayDate, readPickerKey } from './dateTimeRules'
import KRDateTimePopup from './KRDateTimePopup.client'
import { useFirmToday, usePressOutside } from './pickerHooks.client'
import { PICKER_TONES, type PickerTone } from './pickerTones'

/** Padding, spacing, display, and layout utilities. */
const LAYOUT_STYLES = {
  root: 'relative inline-flex',
  button: 'px-[6px] h-[22px] min-w-[72px] inline-flex items-center justify-start',
  popup: 'absolute top-[calc(100%+3px)] left-0 z-[60]',
  choices: 'w-[150px] p-[3px] gap-[1px] grid',
  choice: 'px-[6px] h-[22px] w-full gap-[6px] flex items-center justify-between',
} as const

/** Props of the due date picker. The screen owns the value. */
export interface KRTaskDuePickerProps {
  /** The due date (`YYYY-MM-DD`), or null for no date. */
  value: string | null
  onChange: (value: string | null) => void
  tone?: PickerTone
  disabled?: boolean
  'aria-label'?: string
}

/**
 * The due date button, its quick choices and the date pop-up behind "Pick a date...". Holds which of the two is open.
 *
 * @returns The button and, while open, the choices (`role="menu"`) or the date pop-up (`role="dialog"`).
 */
export default function KRTaskDuePicker({ disabled = false, onChange, tone = 'page', value, 'aria-label': ariaLabel }: KRTaskDuePickerProps) {
  const look = PICKER_TONES[tone]
  const today = useFirmToday()
  const [open, setOpen] = useState<'choices' | 'date' | null>(null)
  const [openToday, setOpenToday] = useState('')
  const openedWith = useRef<string | null>(null)
  const rootRef = useRef<HTMLSpanElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const menuId = useId()

  const close = useCallback((refocus: boolean) => {
    setOpen(null)
    if (refocus) buttonRef.current?.focus()
  }, [])
  const closeOutside = useCallback(() => close(false), [close])
  usePressOutside(rootRef, open !== null, closeOutside)

  // The choices take the focus when they open (the chosen one, else the first).
  useEffect(() => {
    if (open !== 'choices') return
    const menu = menuRef.current
    ;(menu?.querySelector<HTMLElement>('[aria-checked="true"]') ?? menu?.querySelector<HTMLElement>('[role="menuitemradio"]'))?.focus()
  }, [open])

  function choose(date: string | null): void {
    if (date !== value) onChange(date)
    close(true)
  }

  function openChoices(): void {
    openedWith.current = value
    setOpenToday(firmToday())
    setOpen('choices')
  }

  /** Keys on the button: T, + and −, Delete; Down or Enter opens the choices. */
  function handleButtonKeyDown(event: KeyboardEvent<HTMLButtonElement>): void {
    if (event.key === 'ArrowDown' || event.key === 'Enter') {
      event.preventDefault()
      openChoices()
      return
    }
    if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault()
      if (value !== null) onChange(null)
      return
    }
    const key = readPickerKey(event, 'date')
    if (key !== 'today' && key !== 'next' && key !== 'previous') return
    event.preventDefault()
    const next = applyDateKey(key, value, firmToday())
    if (next && next !== value) onChange(next)
  }

  /** Up and Down move through the choices; Escape closes them. */
  function handleMenuKeyDown(event: KeyboardEvent<HTMLDivElement>): void {
    if (event.key === 'Escape') {
      event.preventDefault()
      close(true)
      return
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
    event.preventDefault()
    const items = Array.from(menuRef.current?.querySelectorAll<HTMLElement>('[role^="menuitem"]') ?? [])
    const at = items.indexOf(event.target as HTMLElement)
    items[(at + (event.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length]?.focus()
  }

  const words = value ? (today ? shortDue(value, today) : formatDisplayDate(value)) : 'No date'
  const choices = openToday ? dueChoices(openToday) : []

  return (
    <span className={LAYOUT_STYLES.root} ref={rootRef}>
      <button
        aria-controls={open ? menuId : undefined}
        aria-expanded={open !== null}
        aria-haspopup="menu"
        aria-label={`${ariaLabel ?? 'Due date'}: ${words}`}
        className={`${LAYOUT_STYLES.button} ${value ? look.chipChosen : look.chip}`}
        data-kr-element="kr-task-due-picker"
        disabled={disabled}
        ref={buttonRef}
        title="Due date: press to change. T today · + and − a day · Delete no date"
        type="button"
        onClick={() => (open ? close(false) : openChoices())}
        onKeyDown={handleButtonKeyDown}
      >
        {words}
      </button>
      {open === 'choices' ? (
        <div aria-label="Due date" className={`${LAYOUT_STYLES.popup} ${LAYOUT_STYLES.choices} ${look.popup}`} data-kr-element="kr-task-due-choices" id={menuId} ref={menuRef} role="menu" onKeyDown={handleMenuKeyDown}>
          {/* Quick choices: Today, Tomorrow, Next week, then No date */}
          {choices.map((choice) => (
            <button aria-checked={choice.date === value} className={`${LAYOUT_STYLES.choice} ${choice.date === value ? look.optionChosen : look.option}`} key={choice.label} role="menuitemradio" type="button" onClick={() => choose(choice.date)}>
              <span>{choice.label}</span>
              <span>{shortDue(choice.date, openToday)}</span>
            </button>
          ))}
          <button aria-checked={value === null} className={`${LAYOUT_STYLES.choice} ${value === null ? look.optionChosen : look.option}`} role="menuitemradio" type="button" onClick={() => choose(null)}>
            No date
          </button>
          {/* The last item: the family's date pop-up */}
          <button className={`${LAYOUT_STYLES.choice} ${look.option}`} role="menuitem" type="button" onClick={() => setOpen('date')}>
            <span>Pick a date...</span>
            <span>{value && !choices.some((choice) => choice.date === value) ? shortDue(value, openToday) : ''}</span>
          </button>
        </div>
      ) : null}
      {open === 'date' ? (
        <div className={LAYOUT_STYLES.popup}>
          <KRDateTimePopup
            aria-label="Pick a due date"
            id={menuId}
            today={openToday}
            tone={tone}
            value={value}
            withTime={false}
            onCancel={() => {
              if (openedWith.current !== value) onChange(openedWith.current)
              close(true)
            }}
            onChange={(date) => {
              if (date !== value) onChange(date)
            }}
            onDone={() => close(true)}
          />
        </div>
      ) : null}
    </span>
  )
}
