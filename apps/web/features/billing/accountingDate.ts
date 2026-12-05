// file: apps/web/features/billing/accountingDate.ts
// The rules of the Billing date field (`components/AccountingDatePicker.client.tsx`), pure so they can be tested.
//
// The requester (Dec 4, 2026; web patch 653): every date in a Billing dialog is one picker that works the same way.
//  - Typing is never changed while it happens. Only the shortcut keys act at once; digits, slashes and hyphens go in
//    as typed. Before this patch the field rewrote itself as soon as the typed text could be read as a date
//    (`11/5` became `11/05/2026` and the rest of the year was added after it), "forcing the previous date".
//  - Leaving the field reads what was typed (`parseAccountingDate`) and writes it as MM/DD/YYYY.
//  - QuickBooks keys (`shiftAccountingDate`): T today, M a month back, H a month ahead, Y a year back, R a year ahead.

/** Supported display format for Billing date fields. */
export type AccountingDateFormat = 'MM/DD/YYYY'

/** The shortcut keys, lower case. */
export type AccountingDateKey = 't' | 'm' | 'h' | 'y' | 'r'

/** What the keys do, for the field's tip. */
export const ACCOUNTING_DATE_KEYS_TIP =
  'Keys: T today · M a month back · H a month ahead · Y a year back · R a year ahead. Type 1204, 120426, 12042026, 12/4/2026 or 2026-12-04; it is written as MM/DD/YYYY when you leave the field.'

function padDatePart(value: number): string {
  return String(value).padStart(2, '0')
}

/** Formats a valid local date in the Billing tab's display format. */
export function formatAccountingDate(date: Date, format: AccountingDateFormat = 'MM/DD/YYYY'): string {
  if (format !== 'MM/DD/YYYY') throw new Error(`Unsupported accounting date format: ${format}`)
  return `${padDatePart(date.getMonth() + 1)}/${padDatePart(date.getDate())}/${date.getFullYear()}`
}

/** A real calendar date, or null (Feb 30, month 13, a year outside 1000 to 9999). */
export function makeValidDate(month: number, day: number, year: number): Date | null {
  if (!Number.isInteger(month) || !Number.isInteger(day) || !Number.isInteger(year) || year < 1000 || year > 9999) return null
  const date = new Date(year, month - 1, day)
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day ? date : null
}

/** A two-digit year in the current century. */
function fullYear(twoDigits: number, today: Date): number {
  return Math.floor(today.getFullYear() / 100) * 100 + twoDigits
}

/**
 * Reads a typed date: YYYY-MM-DD, MM/DD/YYYY (also M/D/YYYY, M/D/YY, M/D and hyphens for slashes), MMDD (this year),
 * MMDDYY and MMDDYYYY. Anything else, or a day that does not exist, is null.
 */
export function parseAccountingDate(value: string, today = new Date()): Date | null {
  const raw = value.trim()
  if (!raw) return null
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(raw)
  if (iso) return makeValidDate(Number(iso[2]), Number(iso[3]), Number(iso[1]))
  if (/^\d+$/.test(raw)) {
    const month = Number(raw.slice(0, 2))
    const day = Number(raw.slice(2, 4))
    if (raw.length === 4) return makeValidDate(month, day, today.getFullYear())
    if (raw.length === 6) return makeValidDate(month, day, fullYear(Number(raw.slice(4, 6)), today))
    if (raw.length === 8) return makeValidDate(month, day, Number(raw.slice(4, 8)))
    return null
  }
  const parts = raw.split(/[/-]/).map((part) => part.trim())
  if (parts.some((part) => !/^\d+$/.test(part))) return null
  const [month, day, year] = parts.map(Number)
  if (parts.length === 2) return makeValidDate(month!, day!, today.getFullYear())
  if (parts.length !== 3) return null
  if (parts[2]!.length === 2) return makeValidDate(month!, day!, fullYear(year!, today))
  return parts[2]!.length === 4 ? makeValidDate(month!, day!, year!) : null
}

/** The same day a number of months away; a day the month does not have becomes its last day (Jan 31 + 1 → Feb 28). */
function addMonths(date: Date, months: number): Date {
  const first = new Date(date.getFullYear(), date.getMonth() + months, 1)
  const lastDay = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()
  return new Date(first.getFullYear(), first.getMonth(), Math.min(date.getDate(), lastDay))
}

/** The key's date, from the date in the field (or today when the field holds no date). */
export function shiftAccountingDate(key: AccountingDateKey, anchor: Date | null, today = new Date()): Date {
  const from = anchor ?? today
  if (key === 't') return new Date(today.getFullYear(), today.getMonth(), today.getDate())
  if (key === 'm') return addMonths(from, -1)
  if (key === 'h') return addMonths(from, 1)
  if (key === 'y') return addMonths(from, -12)
  return addMonths(from, 12)
}

/** The shortcut a key press means, or null: a letter key alone (Shift allowed), never with Ctrl, Alt or Meta. */
export function accountingDateKey(event: { key: string; ctrlKey?: boolean; altKey?: boolean; metaKey?: boolean }): AccountingDateKey | null {
  if (event.ctrlKey || event.altKey || event.metaKey) return null
  const key = event.key.toLowerCase()
  return key === 't' || key === 'm' || key === 'h' || key === 'y' || key === 'r' ? key : null
}

/** `YYYY-MM-DD` for the browser's own calendar, or '' when there is no date. */
export function toNativeDateValue(date: Date | null): string {
  return date ? `${date.getFullYear()}-${padDatePart(date.getMonth() + 1)}-${padDatePart(date.getDate())}` : ''
}
