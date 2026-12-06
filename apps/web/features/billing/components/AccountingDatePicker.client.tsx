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
// Used by the time entry, the register entry, the invoice editor's Invoice date, Bill from plan and Post Payment's
// posting date.
//
// Since Dec 6, 2026 (date and time picker plan, stage D4; the requester): a thin wrapper around the family's date
// picker, `KRDatePicker` (`components/ui/date-time`). The keys and the calendar are the family's (T and N today, M and
// H the first and end of the month, Y and R the first and end of the year, + and − a day, Alt + Down the condensed
// calendar in place of the browser's, a keys help); Billing's wire stays MM/DD/YYYY: the text the person types is the
// value, as before (so a dialog is dirty while a person types), and a settled date is written as MM/DD/YYYY here.

import KRDatePicker from '@/components/ui/date-time/KRDatePicker.client'
import { firmToday, formatDisplayDate, parseTypedDate } from '@/components/ui/date-time/dateTimeRules'
import { formatAccountingDate, parseAccountingDate, type AccountingDateFormat } from '../accountingDate'

// Older imports read these from the component.
export { formatAccountingDate, parseAccountingDate, type AccountingDateFormat }

export interface AccountingDatePickerProps {
  /** The text in the field: MM/DD/YYYY once settled, or what is being typed. */
  value: string
  onChange: (value: string) => void
  /** True while the text is a date (also while typing, so a Save can wait); the red shows only after leaving. */
  onValidationChange?: (isValid: boolean) => void
  dataKrElement?: string
  id?: string
  name?: string
  /** The dialog's own field look (border, padding, type). */
  className?: string
  disabled?: boolean
  format?: AccountingDateFormat
  /** Read only (a locked invoice): shown as text, no keys and no calendar. */
  readOnly?: boolean
  'aria-label'?: string
}

/**
 * The text Billing holds, as the date the family's picker holds: `YYYY-MM-DD`, or '' while it is not a date.
 *
 * @param text - The field's text (MM/DD/YYYY, or what is being typed).
 * @returns The date it means, read as the picker reads it (Central Time's this year for a missing year).
 */
export function accountingTextToDate(text: string): string {
  return parseTypedDate(text, firmToday()) ?? ''
}

/**
 * The date the family's picker settled, as Billing's text: MM/DD/YYYY, or '' for none.
 *
 * @param date - `YYYY-MM-DD`, or ''.
 * @returns The text Billing sends on the wire.
 */
export function accountingDateToText(date: string): string {
  return formatDisplayDate(date)
}

/** Reusable Billing date input: the family's `KRDatePicker` with Billing's MM/DD/YYYY text. */
export default function AccountingDatePicker({ value, onChange, onValidationChange, dataKrElement, id, name, className, disabled = false, readOnly = false, 'aria-label': ariaLabel }: AccountingDatePickerProps) {
  return (
    <KRDatePicker
      allowEmpty={false}
      aria-label={ariaLabel}
      disabled={disabled}
      fieldClassName={className ?? ''}
      id={id}
      markerElement={dataKrElement}
      name={name}
      readOnly={readOnly}
      text={value}
      value={accountingTextToDate(value)}
      onChange={(date) => onChange(accountingDateToText(date))}
      onTextChange={onChange}
      onValidationChange={onValidationChange}
    />
  )
}
