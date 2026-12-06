// file: apps/test/components/date-time-pickers/dateTimeRules.ts
/**
 * Development only (web patch 661; the requester, Dec 6, 2026: one family of date and time pickers, "DTP", built as test
 * components beside the pickers in use). The rules every picker of the family shares, pure so they are tested
 * (`dateTimeRules.test.ts`). Plan: `docs/16_Date_Time_Picker_Plan.md`.
 *
 * - **Today is Central Time** (America/Chicago, the Dallas office), whatever the computer's own zone (the requester's
 *   decision 1). Every function that needs "now" takes it as an argument, so tests pass a fixed moment.
 * - **Values.** A date is `YYYY-MM-DD`. A date and time is held as the wall clock in Central Time (`YYYY-MM-DDTHH:MM`)
 *   and given to a screen as an ISO time in UTC (`wallToIso`), as WorkStream sends `activityAt` today.
 * - **Reading typed text** reuses the pickers in use: `parseAccountingDate` (Billing) for dates and
 *   `workDateParseClock` (WorkStream) for times, so every form they read is still read.
 * - **The keys** (`readPickerKey`): T today (now in a time box), M first of the month, H end of the month, Y first of
 *   the year, R end of the year (pressed again on the first or last day, a step further back or on, as QuickBooks
 *   does), + or = a day on, − a day back (an hour in a time box), Alt + and Alt − a minute (time box only; Ctrl + and
 *   Ctrl − stay the browser's zoom), Up and Down as + and −, Enter accepts, Escape cancels.
 */

import { makeValidDate, parseAccountingDate, toNativeDateValue } from '@/features/billing/accountingDate'
import { WORK_DATE_CLOCK_CHOICES, workDateParseClock } from '@/features/communications/workstreamWorkDate'

/** The firm's zone: "today" and every typed time are Central Time (the requester, Dec 6, 2026). */
export const FIRM_TIME_ZONE = 'America/Chicago'

/** Every half hour of the day (`HH:MM` and its words), the time box's list: WorkStream's own list. */
export const HALF_HOUR_CHOICES = WORK_DATE_CLOCK_CHOICES

/** Which kind of box a key was pressed in: a date box, or a time box. */
export type PickerBox = 'date' | 'time'

/** What a key press means in a picker; null when the browser keeps the key. */
export type PickerKey = 'today' | 'monthStart' | 'monthEnd' | 'yearStart' | 'yearEnd' | 'next' | 'previous' | 'nextFine' | 'previousFine' | 'accept' | 'cancel'

/** The earliest and latest date a picker takes (`YYYY-MM-DD`; either may be left out). */
export interface DateLimits {
  min?: string
  max?: string
}

/** The keys, for a box's tip and the gallery. */
export const DATE_KEYS_TIP = 'T today · M first of month · H end of month · Y first of year · R end of year · + or ↑ a day on · − or ↓ a day back · Enter takes it · Esc puts it back'
export const TIME_KEYS_TIP = 'T now · + or ↑ an hour on · − or ↓ an hour back · Alt + / Alt − a minute · Enter takes it · Esc puts it back'

const pad = (value: number): string => String(value).padStart(2, '0')

// ── The clock, in Central Time ──────────────────────────────────────────────────────────────────────────────────────

/** Reads the wall clock of a zone as numbers (24-hour), with the browser's own Intl. */
function zoneParts(at: Date, zone: string): { year: number; month: number; day: number; hour: number; minute: number } {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(at)
  const part = (type: string): number => Number(parts.find((item) => item.type === type)?.value ?? Number.NaN)
  return { year: part('year'), month: part('month'), day: part('day'), hour: part('hour') % 24, minute: part('minute') }
}

/** The wall clock in the firm's zone now (`2026-12-06T14:05`). */
export function firmNowWall(now: Date = new Date(), zone: string = FIRM_TIME_ZONE): string {
  const p = zoneParts(now, zone)
  return `${p.year}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}:${pad(p.minute)}`
}

/** Today in the firm's zone (`2026-12-06`): the day "T" means and the calendar marks. */
export function firmToday(now: Date = new Date(), zone: string = FIRM_TIME_ZONE): string {
  return firmNowWall(now, zone).slice(0, 10)
}

/** An ISO time (UTC) as the firm's wall clock; null when it is not a time. */
export function isoToWall(iso: string | null, zone: string = FIRM_TIME_ZONE): string | null {
  if (!iso) return null
  const at = new Date(iso)
  return Number.isNaN(at.getTime()) ? null : firmNowWall(at, zone)
}

/**
 * The ISO time (UTC) of a wall clock in the firm's zone. The zone's offset is read at a first guess and read again at
 * the answer, so a time on either side of a daylight-saving change comes out right.
 */
export function wallToIso(wall: string, zone: string = FIRM_TIME_ZONE): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(wall)
  if (!match) return null
  const asUtc = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), Number(match[4]), Number(match[5]))
  const offsetAt = (instant: number): number => {
    const p = zoneParts(new Date(instant), zone)
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - instant
  }
  let instant = asUtc - offsetAt(asUtc)
  instant = asUtc - offsetAt(instant)
  return new Date(instant).toISOString()
}

// ── Dates as YYYY-MM-DD ─────────────────────────────────────────────────────────────────────────────────────────────

/** `YYYY-MM-DD` as numbers; null when it is not a real date. */
export function dateParts(date: string): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date)
  if (!match) return null
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])]
  return makeValidDate(month, day, year) ? { year, month, day } : null
}

/** A date from numbers, rolled over like a calendar (month 13 is next January, day 0 the last of the month before). */
export function isoDate(year: number, month: number, day: number): string {
  const at = new Date(Date.UTC(year, month - 1, day))
  return `${at.getUTCFullYear()}-${pad(at.getUTCMonth() + 1)}-${pad(at.getUTCDate())}`
}

/** A date some days on (or back, with a negative number). */
export function addDays(date: string, days: number): string {
  const p = dateParts(date)
  return p ? isoDate(p.year, p.month, p.day + days) : date
}

/** A date held inside the limits (the nearest limit when it is outside). */
export function clampDate(date: string, limits: DateLimits = {}): string {
  if (limits.min && date < limits.min) return limits.min
  if (limits.max && date > limits.max) return limits.max
  return date
}

/** True when the date is inside the limits. */
export function withinLimits(date: string, limits: DateLimits = {}): boolean {
  return clampDate(date, limits) === date
}

/** `MM/DD/YYYY` for a box (Billing's form), or '' for no date. */
export function formatDisplayDate(date: string): string {
  const p = dateParts(date)
  return p ? `${pad(p.month)}/${pad(p.day)}/${p.year}` : ''
}

/**
 * Reads a typed date: YYYY-MM-DD, MM/DD/YYYY (and M/D/YYYY, M/D/YY, M/D, hyphens for slashes), MMDD, MMDDYY and
 * MMDDYYYY, through Billing's own reader (`parseAccountingDate`). A missing year is the firm's this year. A two-digit
 * year is this century, unless that falls after `max`: then it is the century before (a date of birth typed `4/12/61`
 * is 1961). Returns `YYYY-MM-DD`, or null.
 */
export function parseTypedDate(text: string, today: string, limits: DateLimits = {}): string | null {
  const t = dateParts(today)
  if (!t) return null
  const parsed = parseAccountingDate(text, new Date(t.year, t.month - 1, t.day))
  if (!parsed) return null
  let date = toNativeDateValue(parsed)
  const twoDigitYear = /^\d{1,2}[/-]\d{1,2}[/-]\d{2}$/.test(text.trim()) || /^\d{6}$/.test(text.trim())
  if (twoDigitYear && limits.max && date > limits.max) {
    const p = dateParts(date)
    if (p) date = toNativeDateValue(makeValidDate(p.month, p.day, p.year - 100))
  }
  return date || null
}

// ── Times ───────────────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * Reads a typed time of day: what WorkStream reads (`4:02 PM`, `4pm`, `16:02`, `9a`), and Attendance's run-together
 * form (`830p`, `1630`). Returns `HH:MM` (24 hours), or null.
 */
export function parseTypedTime(text: string): string | null {
  const value = text.trim().toLowerCase()
  const runTogether = /^(\d{1,2})(\d{2}) ?(am|pm|a|p)?$/.exec(value)
  return workDateParseClock(runTogether ? `${runTogether[1]}:${runTogether[2]}${runTogether[3] ?? ''}` : value)
}

/** `h:mm AM` for `HH:MM`. */
export function clockLabel(clock: string): string {
  const [hours, minutes] = clock.split(':').map(Number)
  return `${(hours ?? 0) % 12 || 12}:${pad(minutes ?? 0)} ${(hours ?? 0) < 12 ? 'AM' : 'PM'}`
}

/** A wall clock some minutes on (or back); the date rolls over at midnight. */
export function addMinutes(wall: string, minutes: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(wall)
  if (!match) return wall
  const at = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), Number(match[4]), Number(match[5]) + minutes))
  return `${at.getUTCFullYear()}-${pad(at.getUTCMonth() + 1)}-${pad(at.getUTCDate())}T${pad(at.getUTCHours())}:${pad(at.getUTCMinutes())}`
}

/** A wall clock's words for a chip: "Dec 6, 2:05 PM", with the year when it is not the firm's this year. */
export function wallLabel(wall: string, today: string): string {
  const p = dateParts(wall.slice(0, 10))
  if (!p) return ''
  const month = new Date(Date.UTC(p.year, p.month - 1, 1)).toLocaleString('en-US', { month: 'short', timeZone: 'UTC' })
  const year = today.slice(0, 4) === String(p.year) ? '' : `, ${p.year}`
  return `${month} ${p.day}${year}, ${clockLabel(wall.slice(11, 16))}`
}

/** A date's words for a chip: "Dec 6", with the year when it is not the firm's this year. */
export function dateLabel(date: string, today: string): string {
  const p = dateParts(date)
  if (!p) return ''
  const month = new Date(Date.UTC(p.year, p.month - 1, 1)).toLocaleString('en-US', { month: 'short', timeZone: 'UTC' })
  return `${month} ${p.day}${today.slice(0, 4) === String(p.year) ? '' : `, ${p.year}`}`
}

/** The typing line's text: `12/6/2026 2:05 PM`, or the date alone. */
export function typedLineText(date: string, clock: string | null): string {
  const p = dateParts(date)
  if (!p) return ''
  return `${p.month}/${p.day}/${p.year}${clock ? ` ${clockLabel(clock)}` : ''}`
}

/**
 * Reads the typing line: a date (any form `parseTypedDate` reads, or `today`, `yesterday`, `tomorrow`), then, when
 * `withTime`, an optional time (`parseTypedTime`). A date with no time keeps `keepClock`. Returns the date and the
 * clock, or null when it cannot be read or is outside the limits.
 */
export function parseTypedLine(text: string, today: string, keepClock: string | null, limits: DateLimits = {}, withTime = true): { date: string; clock: string | null } | null {
  const value = text.trim().toLowerCase().replace(/\s+/g, ' ')
  if (!value) return null
  const word = /^(today|yesterday|tomorrow)\b ?(.*)$/.exec(value)
  const [first, ...others] = value.split(' ')
  const date = word ? addDays(today, word[1] === 'yesterday' ? -1 : word[1] === 'tomorrow' ? 1 : 0) : parseTypedDate(first ?? '', today, limits)
  const rest = (word ? word[2] ?? '' : others.join(' ')).trim()
  if (!date || !withinLimits(date, limits)) return null
  if (!withTime) return rest ? null : { date, clock: null }
  if (!rest) return { date, clock: keepClock ?? '12:00' }
  const clock = parseTypedTime(rest)
  return clock ? { date, clock } : null
}

// ── The keys ────────────────────────────────────────────────────────────────────────────────────────────────────────

/** The parts of a key press the rules read (a React or DOM keyboard event fits). */
export interface PickerKeyPress {
  key: string
  code?: string
  altKey?: boolean
  ctrlKey?: boolean
  metaKey?: boolean
}

const PLUS_KEYS = new Set(['+', '=', 'ArrowUp'])
const MINUS_KEYS = new Set(['-', '_', '−', 'ArrowDown'])
const PLUS_CODES = new Set(['NumpadAdd', 'Equal'])
const MINUS_CODES = new Set(['NumpadSubtract', 'Minus'])

/**
 * What a key press means in a box, or null when the browser keeps it (typing, Tab, Ctrl and Meta shortcuts, and Ctrl +
 * and Ctrl −, the browser's zoom).
 *
 * - The letters act alone (Shift allowed). In a time box only T acts: A, P and M are typed there for am and pm.
 * - + is also = (the same key without Shift) and the number pad's +; − is also _ and the number pad's −. The key's
 *   `code` is read as well, so Alt + on a Mac (which types ≠) is still read.
 * - Alt with + or − (or an arrow) steps a minute in a time box. In a date box Alt is left to the browser.
 */
export function readPickerKey(press: PickerKeyPress, box: PickerBox): PickerKey | null {
  if (press.ctrlKey || press.metaKey) return null
  const plus = PLUS_KEYS.has(press.key) || PLUS_CODES.has(press.code ?? '')
  const minus = MINUS_KEYS.has(press.key) || MINUS_CODES.has(press.code ?? '')
  if (press.altKey) {
    if (box !== 'time') return null
    return plus ? 'nextFine' : minus ? 'previousFine' : null
  }
  if (press.key === 'Enter') return 'accept'
  if (press.key === 'Escape') return 'cancel'
  if (plus) return 'next'
  if (minus) return 'previous'
  const letter = press.key.length === 1 ? press.key.toLowerCase() : ''
  if (letter === 't') return 'today'
  if (box === 'time') return null
  if (letter === 'm') return 'monthStart'
  if (letter === 'h') return 'monthEnd'
  if (letter === 'y') return 'yearStart'
  if (letter === 'r') return 'yearEnd'
  return null
}

/** Where the caret is in the box, to tell a key from typing. */
export interface BoxSelection {
  text: string
  selectionStart: number | null
  selectionEnd: number | null
}

/**
 * Whether a key acts in a box that also takes typed text, or is typed:
 * - A box that reads words (the typing line: `yesterday 9am`) acts on a letter only while its text is empty or all
 *   selected (as it is when the box is entered), so words can be typed.
 * - − is part of a typed date (`2026-12-04`): it acts only while the text is empty or all selected, or holds a whole
 *   date (`parses`) with the caret at its end.
 * - Every other key always acts.
 */
export function keyActs(key: PickerKey, press: PickerKeyPress, box: BoxSelection, readsWords: boolean, parses: boolean): boolean {
  const { selectionEnd, selectionStart, text } = box
  const empty = text.length === 0
  const allSelected = selectionStart === 0 && selectionEnd === text.length
  const caretAtEnd = selectionStart === text.length && selectionEnd === text.length
  const isLetter = press.key.length === 1 && /[a-z]/i.test(press.key)
  if (isLetter && readsWords) return empty || allSelected
  if (key === 'previous' && !press.key.startsWith('Arrow') && !press.altKey) return empty || allSelected || (parses && caretAtEnd)
  return true
}

/** The first or last day of a date's month or year; on that day already, the one before (or after). */
function edge(date: string, key: 'monthStart' | 'monthEnd' | 'yearStart' | 'yearEnd'): string {
  const p = dateParts(date)
  if (!p) return date
  if (key === 'monthStart') return p.day === 1 ? isoDate(p.year, p.month - 1, 1) : isoDate(p.year, p.month, 1)
  if (key === 'monthEnd') {
    const last = isoDate(p.year, p.month + 1, 0)
    return last === date ? isoDate(p.year, p.month + 2, 0) : last
  }
  if (key === 'yearStart') return p.month === 1 && p.day === 1 ? isoDate(p.year - 1, 1, 1) : isoDate(p.year, 1, 1)
  return p.month === 12 && p.day === 31 ? isoDate(p.year + 1, 12, 31) : isoDate(p.year, 12, 31)
}

/**
 * A date key's new date, from the date in the box (or today when it holds none), held inside the limits. Returns null
 * for a key that does not change a date (Enter, Escape, the minute keys).
 */
export function applyDateKey(key: PickerKey, current: string | null, today: string, limits: DateLimits = {}): string | null {
  const from = current && dateParts(current) ? current : today
  let next: string | null = null
  if (key === 'today') next = today
  else if (key === 'next') next = current ? addDays(from, 1) : today
  else if (key === 'previous') next = current ? addDays(from, -1) : today
  else if (key === 'monthStart' || key === 'monthEnd' || key === 'yearStart' || key === 'yearEnd') next = edge(from, key)
  return next ? clampDate(next, limits) : null
}

/**
 * A time key's new wall clock, from the one chosen (or now when none is): T now, + and − an hour, Alt + and Alt − a
 * minute. The date rolls over at midnight; the answer is held inside the limits (the latest moment of `max`, the
 * earliest of `min`). Returns null for a key that does not change a time.
 */
export function applyTimeKey(key: PickerKey, current: string | null, nowWall: string, limits: DateLimits = {}): string | null {
  const from = current ?? nowWall
  const steps: Partial<Record<PickerKey, number>> = { next: 60, previous: -60, nextFine: 1, previousFine: -1 }
  const next = key === 'today' ? nowWall : steps[key] !== undefined ? addMinutes(from, steps[key]!) : null
  if (!next) return null
  if (limits.max && next.slice(0, 10) > limits.max) return `${limits.max}T23:59`
  if (limits.min && next.slice(0, 10) < limits.min) return `${limits.min}T00:00`
  return next
}

// ── The month grid ──────────────────────────────────────────────────────────────────────────────────────────────────

/** One day of a month grid. */
export interface GridDay {
  date: string
  day: number
  inMonth: boolean
  today: boolean
  /** Outside the limits: drawn faint and not chosen. */
  disabled: boolean
}

/** A month's days for the grid, Sunday first: whole weeks, five or six rows (`month` is 1 to 12). */
export function monthGrid(year: number, month: number, today: string, limits: DateLimits = {}): GridDay[] {
  const firstWeekday = new Date(Date.UTC(year, month - 1, 1)).getUTCDay()
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate()
  const cells = Math.ceil((firstWeekday + daysInMonth) / 7) * 7
  return Array.from({ length: cells }, (_, index) => {
    const date = isoDate(year, month, 1 - firstWeekday + index)
    return { date, day: Number(date.slice(8, 10)), inMonth: Number(date.slice(5, 7)) === month, today: date === today, disabled: !withinLimits(date, limits) }
  })
}

/** The month's name for a grid heading ("December"). */
export function monthName(month: number): string {
  return new Date(Date.UTC(2000, month - 1, 1)).toLocaleString('en-US', { month: 'long', timeZone: 'UTC' })
}
