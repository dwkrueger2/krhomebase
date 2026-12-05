'use client'
// file: apps/web/features/billing/components/AccountingDatePicker.client.tsx
// Ported from the old app (hb-components/KR-Billing/AccountingDatePicker.client.tsx) with Billing (plan stages 2 to 4).
//
// The one date field of the Billing dialogs (the requester, Dec 4, 2026; web patch 653). The rules are in
// `../accountingDate.ts`:
//  - Typing is passed through as typed; nothing is rewritten while the person types. The old field rewrote the text as
//    soon as it could be read as a date, so the rest of a typed year was added after a finished date and a deleted
//    year came back ("kept overriding the user ... and forcing the previous date").
//  - Leaving the field reads it and writes MM/DD/YYYY; a date it cannot read turns the field red (`aria-invalid`) until
//    it holds a date again.
//  - T today, M a month back, H a month ahead, Y a year back, R a year ahead (QuickBooks keys). With Ctrl, Alt or Meta
//    the browser keeps the key. The old field went to the start and end of the month and year instead.
//  - The calendar button opens the browser's own date picker.
// Used by the time entry, the register entry, the invoice editor's Invoice date and Bill from plan.

import { useRef, useState, type KeyboardEvent } from 'react'
import KRHomebaseIcon from '@/components/ui/KRHomebaseIcon.client'
import {
  ACCOUNTING_DATE_KEYS_TIP,
  accountingDateKey,
  formatAccountingDate,
  makeValidDate,
  parseAccountingDate,
  shiftAccountingDate,
  toNativeDateValue,
  type AccountingDateFormat,
} from '../accountingDate'

// Older imports read these from the component.
export { formatAccountingDate, parseAccountingDate, type AccountingDateFormat }

export interface AccountingDatePickerProps {
  value: string
  onChange: (value: string) => void
  /** True while the text is a date (also while typing, so a Save can wait); the red shows only after leaving. */
  onValidationChange?: (isValid: boolean) => void
  dataKrElement?: string
  id?: string
  name?: string
  className?: string
  disabled?: boolean
  format?: AccountingDateFormat
  /** Read only (a locked invoice): shown as text, no keys and no calendar. */
  readOnly?: boolean
  'aria-label'?: string
}

const STYLES = {
  // `!`: the field's own border and ring give way to red while it holds no date.
  invalid: 'border-(--kr-theme-danger)! ring-1 ring-(--kr-theme-danger) text-(--kr-theme-danger)',
  calendarButton:
    'rounded px-[2px] text-[var(--kr-theme-text-muted,_#526172)] hover:bg-[var(--kr-theme-muted-surface,_#eef3f7)] disabled:opacity-50',
  calendarIcon: 'size-[14px]',
  nativePicker: 'pointer-events-none h-px w-px opacity-0',
} as const

const LAYOUT_STYLES = {
  wrapper: 'relative flex min-w-0',
  field: 'min-w-0 flex-1 pr-7',
  calendarButton: 'absolute right-1 top-1/2 -translate-y-1/2',
  nativePicker: 'absolute',
} as const

/** Reusable Billing date input with QuickBooks keys and the browser's calendar. */
export default function AccountingDatePicker({ value, onChange, onValidationChange, dataKrElement, id, name, className, disabled = false, format = 'MM/DD/YYYY', readOnly = false, 'aria-label': ariaLabel }: AccountingDatePickerProps) {
  const nativePickerRef = useRef<HTMLInputElement>(null)
  // Set when the person leaves the field: from then on the field is red while it holds no date.
  const [checked, setChecked] = useState(false)
  const invalid = checked && !parseAccountingDate(value)

  function commitDate(date: Date): void {
    onChange(formatAccountingDate(date, format)); onValidationChange?.(true)
  }

  /** Typing: the text as typed. Only whether it is a date is reported. */
  function handleTextChange(nextValue: string): void {
    onChange(nextValue); onValidationChange?.(Boolean(parseAccountingDate(nextValue)))
  }

  /** Leaving: a date is written as MM/DD/YYYY; anything else stays as typed and turns red. */
  function handleBlur(): void {
    setChecked(true)
    const parsed = parseAccountingDate(value)
    if (parsed) commitDate(parsed)
    else onValidationChange?.(false)
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>): void {
    if (readOnly) return
    const key = accountingDateKey(event)
    if (!key) return
    event.preventDefault()
    commitDate(shiftAccountingDate(key, parseAccountingDate(value)))
  }

  function handleNativePickerChange(nextValue: string): void {
    const [year, month, day] = nextValue.split('-').map(Number)
    const parsed = makeValidDate(month ?? Number.NaN, day ?? Number.NaN, year ?? Number.NaN)
    if (parsed) commitDate(parsed)
  }

  return (
    <span className={LAYOUT_STYLES.wrapper}>
      <input
        aria-invalid={invalid || undefined}
        aria-label={ariaLabel}
        autoComplete="off"
        className={`${className ?? ''} ${LAYOUT_STYLES.field} ${invalid ? STYLES.invalid : ''}`}
        data-kr-element={dataKrElement}
        disabled={disabled}
        id={id}
        name={name}
        placeholder={format}
        readOnly={readOnly}
        title={invalid ? `Not a date. ${ACCOUNTING_DATE_KEYS_TIP}` : ACCOUNTING_DATE_KEYS_TIP}
        type="text"
        value={value}
        onBlur={handleBlur}
        onChange={(event) => handleTextChange(event.target.value)}
        onKeyDown={handleKeyDown}
      />
      {readOnly ? null : (
        <button
          aria-label="Open calendar"
          className={`${LAYOUT_STYLES.calendarButton} ${STYLES.calendarButton}`}
          disabled={disabled}
          tabIndex={-1}
          title="Open calendar"
          type="button"
          onClick={() => (nativePickerRef.current as (HTMLInputElement & { showPicker?: () => void }) | null)?.showPicker?.()}
        >
          <KRHomebaseIcon className={STYLES.calendarIcon} name="calendar" />
        </button>
      )}
      <input aria-hidden="true" className={`${LAYOUT_STYLES.nativePicker} ${STYLES.nativePicker}`} ref={nativePickerRef} tabIndex={-1} type="date" value={toNativeDateValue(parseAccountingDate(value))} onChange={(event) => handleNativePickerChange(event.target.value)} />
    </span>
  )
}
