// file: apps/web/components/ui/date-time/dateTimeRules.ts
/**
 * The rules every picker of the date and time picker family shares ("DTP"; the requester, Dec 5 and Dec 6, 2026), pure
 * so they are tested (`dateTimeRules.test.ts`). Plan: `docs/16_Date_Time_Picker_Plan.md`. Built in `apps/test` (web
 * patch 661) and moved here with stages D4 to D6 (Dec 6, 2026), when the family replaced the pickers in use.
 *
 * - **Today is Central Time** (America/Chicago, the Dallas office), whatever the computer's own zone (the requester's
 *   decision 1). Every function that needs "now" takes it as an argument, so tests pass a fixed moment.
 * - **Values.** A date is `YYYY-MM-DD`. A date and time is held as the wall clock in Central Time (`YYYY-MM-DDTHH:MM`)
 *   and given to a screen as an ISO time in UTC (`wallToIso`), as WorkStream sends `activityAt`.
 * - **Reading typed text:** dates in every form Billing's date field read (`parseTypedDate`), times in every form
 *   WorkStream's and Attendance's read (`parseTypedTime`). No words: "yesterday 9am" is not read (the requester, Dec 6,
 *   2026: "It was never the intent to type words").
 * - **The keys** (`readPickerKey`; the requester's decisions of Dec 6, 2026): T today (now in a time box), N now (today
 *   in a date box), M first of the month, H end of the month, Y first of the year, R end of the year (pressed again on
 *   the first or last day, a step further back or on, as QuickBooks does), + or = and Up a day on, − and Down a day back
 *   (an hour in a time box), Ctrl + Up and Ctrl + Down a minute (time box only), Enter accepts, Escape cancels. Ctrl +
 *   and Ctrl − stay the browser's zoom, and Alt is left to the browser (Alt + Down opens a calendar in the components).
 *
 * This file knows no feature: the folder is `components/ui`, which features use and never the other way round.
 */

/** The firm's zone: "today" and every typed time are Central Time (the requester, Dec 6, 2026). */
export const FIRM_TIME_ZONE = 'America/Chicago'

/** Which kind of box a key was pressed in: a date box, or a time box. */
export type PickerBox = 'date' | 'time'

/** What a key press means in a picker; null when the browser keeps the key. */
export type PickerKey = 'today' | 'now' | 'monthStart' | 'monthEnd' | 'yearStart' | 'yearEnd' | 'next' | 'previous' | 'nextFine' | 'previousFine' | 'accept' | 'cancel'

/** The earliest and latest date a picker takes (`YYYY-MM-DD`; either may be left out). */
export interface DateLimits {
  min?: string
  max?: string
}

/** The keys, for a box's tip (the full table is `KRPickerKeyTable`). */
export const DATE_KEYS_TIP = 'T or N today · M first of month · H end of month · Y first of year · R end of year · + or ↑ a day on · − or ↓ a day back · Enter takes it · Esc puts it back'
export const TIME_KEYS_TIP = 'T or N now · + or ↑ an hour on · − or ↓ an hour back · Ctrl ↑ / Ctrl ↓ a minute · Enter takes it · Esc puts it back'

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

/** `YYYY-MM-DD` from numbers when they make a real calendar date (no Feb 30, no month 13, a year 1000 to 9999). */
function realDate(year: number, month: number, day: number): string | null {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day) || year < 1000 || year > 9999) return null
  const at = new Date(Date.UTC(year, month - 1, day))
  return at.getUTCFullYear() === year && at.getUTCMonth() === month - 1 && at.getUTCDate() === day ? `${year}-${pad(month)}-${pad(day)}` : null
}

/** `YYYY-MM-DD` as numbers; null when it is not a real date. */
export function dateParts(date: string): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date)
  if (!match) return null
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])]
  return realDate(year, month, day) ? { year, month, day } : null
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

/** `MM/DD/YYYY` for a box (Billing's form, and what Billing sends), or '' for no date. */
export function formatDisplayDate(date: string): string {
  const p = dateParts(date)
  return p ? `${pad(p.month)}/${pad(p.day)}/${p.year}` : ''
}

/**
 * Reads a typed date: YYYY-MM-DD, MM/DD/YYYY (and M/D/YYYY, M/D/YY, M/D, hyphens for slashes), MMDD, MMDDYY and
 * MMDDYYYY, the forms Billing's date field read (`parseAccountingDate`, web patch 653). A missing year is the firm's
 * this year. A two-digit year is this century, unless that falls after `max`: then it is the century before (a date of
 * birth typed `4/12/61` is 1961). Returns `YYYY-MM-DD`, or null (also for words: the family reads no words).
 */
export function parseTypedDate(text: string, today: string, limits: DateLimits = {}): string | null {
  const t = dateParts(today)
  const raw = text.trim()
  if (!t || !raw) return null
  const century = Math.floor(t.year / 100) * 100
  let twoDigitYear = false
  let date: string | null = null
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(raw)
  if (iso) date = realDate(Number(iso[1]), Number(iso[2]), Number(iso[3]))
  else if (/^\d+$/.test(raw)) {
    const month = Number(raw.slice(0, 2))
    const day = Number(raw.slice(2, 4))
    if (raw.length === 4) date = realDate(t.year, month, day)
    else if (raw.length === 6) {
      twoDigitYear = true
      date = realDate(century + Number(raw.slice(4, 6)), month, day)
    } else if (raw.length === 8) date = realDate(Number(raw.slice(4, 8)), month, day)
  } else {
    const parts = raw.split(/[/-]/).map((part) => part.trim())
    if (parts.some((part) => !/^\d+$/.test(part))) return null
    const [month, day, year] = parts.map(Number) as [number, number, number?]
    if (parts.length === 2) date = realDate(t.year, month, day)
    else if (parts.length === 3 && parts[2]!.length === 2) {
      twoDigitYear = true
      date = realDate(century + year!, month, day)
    } else if (parts.length === 3 && parts[2]!.length === 4) date = realDate(year!, month, day)
  }
  if (date && twoDigitYear && limits.max && date > limits.max) {
    const p = dateParts(date)!
    date = realDate(p.year - 100, p.month, p.day)
  }
  return date
}

// ── Times ───────────────────────────────────────────────────────────────────────────────────────────────────────────

/** `h:mm AM` for `HH:MM`. */
export function clockLabel(clock: string): string {
  const [hours, minutes] = clock.split(':').map(Number)
  return `${(hours ?? 0) % 12 || 12}:${pad(minutes ?? 0)} ${(hours ?? 0) < 12 ? 'AM' : 'PM'}`
}

/** Every half hour of the day (`HH:MM` and its words): the time box's list (WorkStream's list, web patch 596). */
export const HALF_HOUR_CHOICES: ReadonlyArray<{ value: string; label: string }> = Array.from({ length: 48 }, (_, index) => {
  const value = `${pad(Math.floor(index / 2))}:${index % 2 ? '30' : '00'}`
  return { value, label: clockLabel(value) }
})

/**
 * Reads a typed time of day: what WorkStream read (`4:02 PM`, `4pm`, `16:02`, `9a`, web patch 596), and Attendance's
 * run-together form (`830p`, `1630`). Returns `HH:MM` (24 hours), or null.
 */
export function parseTypedTime(text: string): string | null {
  const value = text.trim().toLowerCase()
  const runTogether = /^(\d{1,2})(\d{2}) ?(am|pm|a|p)?$/.exec(value)
  const clock = /^(\d{1,2})(?::(\d{2}))? ?(am|pm|a|p)?$/.exec(runTogether ? `${runTogether[1]}:${runTogether[2]}${runTogether[3] ?? ''}` : value)
  if (!clock) return null
  let hours = Number(clock[1])
  const minutes = clock[2] ? Number(clock[2]) : 0
  const meridiem = clock[3]?.[0]
  if (meridiem && (hours < 1 || hours > 12)) return null
  if (meridiem === 'p' && hours < 12) hours += 12
  if (meridiem === 'a' && hours === 12) hours = 0
  if (hours > 23 || minutes > 59) return null
  return `${pad(hours)}:${pad(minutes)}`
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
 * Reads the typing line: a date (any form `parseTypedDate` reads), then, when `withTime`, an optional time
 * (`parseTypedTime`). A date with no time keeps `keepClock`. No words (the requester, Dec 6, 2026). Returns the date and
 * the clock, or null when it cannot be read or is outside the limits.
 */
export function parseTypedLine(text: string, today: string, keepClock: string | null, limits: DateLimits = {}, withTime = true): { date: string; clock: string | null } | null {
  const value = text.trim().replace(/\s+/g, ' ')
  if (!value) return null
  const [first, ...others] = value.split(' ')
  const date = parseTypedDate(first ?? '', today, limits)
  const rest = others.join(' ').trim()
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
  shiftKey?: boolean
}

const PLUS_KEYS = new Set(['+', '=', 'ArrowUp'])
const MINUS_KEYS = new Set(['-', '_', '−', 'ArrowDown'])
const PLUS_CODES = new Set(['NumpadAdd'])
const MINUS_CODES = new Set(['NumpadSubtract'])

/**
 * What a key press means in a box, or null when the browser keeps it. Only a key this returns is ever marked handled
 * (`preventDefault`), so everything else works as the browser has it: typing, Tab and Shift + Tab, Home and End, Left
 * and Right, Shift + an arrow (selecting), Ctrl + A, C, V, X and Z, Ctrl + and Ctrl − (the browser's zoom), and every
 * Alt and Meta key (the browser's menu; Alt + Down opens a calendar in `KRDatePicker`, before this is asked).
 *
 * - The letters act alone (Shift allowed). In a time box only T and N act: A, P and M are typed there for am and pm.
 * - + is also = (the same key without Shift) and the number pad's +; − is also _ and the number pad's −.
 * - Up and Down are + and −; with Ctrl, in a time box, a minute (the requester, Dec 6, 2026). Elsewhere Ctrl + Up and
 *   Ctrl + Down are the browser's.
 */
export function readPickerKey(press: PickerKeyPress, box: PickerBox): PickerKey | null {
  if (press.metaKey || press.altKey) return null
  const arrow = press.key === 'ArrowUp' || press.key === 'ArrowDown'
  if (press.ctrlKey) {
    if (box !== 'time' || !arrow || press.shiftKey) return null
    return press.key === 'ArrowUp' ? 'nextFine' : 'previousFine'
  }
  if (arrow && press.shiftKey) return null
  if (press.key === 'Enter') return 'accept'
  if (press.key === 'Escape') return 'cancel'
  if (PLUS_KEYS.has(press.key) || PLUS_CODES.has(press.code ?? '')) return 'next'
  if (MINUS_KEYS.has(press.key) || MINUS_CODES.has(press.code ?? '')) return 'previous'
  const letter = press.key.length === 1 ? press.key.toLowerCase() : ''
  if (letter === 't') return 'today'
  if (letter === 'n') return 'now'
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
 * Whether a key acts in a box that also takes typed text, or is typed. The letters are always keys (no words are read),
 * with two exceptions for typed text:
 * - − is part of a typed date (`2026-12-04`): it acts only while the text is empty or all selected, or holds a whole
 *   date (`parses`) with the caret at its end.
 * - In a line that takes a time (`takesTime`, the WorkStream typing line), M right after an A or a P is typed, for
 *   `3pm` and `9am`.
 */
export function keyActs(key: PickerKey, press: PickerKeyPress, box: BoxSelection, parses: boolean, takesTime = false): boolean {
  const { selectionEnd, selectionStart, text } = box
  const empty = text.length === 0
  const allSelected = selectionStart === 0 && selectionEnd === text.length
  const caretAtEnd = selectionStart === text.length && selectionEnd === text.length
  if (key === 'monthStart' && takesTime && !allSelected && /[ap]\s*$/i.test(text.slice(0, selectionStart ?? text.length))) return false
  if (key === 'previous' && !press.key.startsWith('Arrow')) return empty || allSelected || (parses && caretAtEnd)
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
 * A date key's new date, from the date in the box (or today when it holds none), held inside the limits. T and N are
 * both today in a date box. Returns null for a key that does not change a date (Enter, Escape, the minute keys).
 */
export function applyDateKey(key: PickerKey, current: string | null, today: string, limits: DateLimits = {}): string | null {
  const from = current && dateParts(current) ? current : today
  let next: string | null = null
  if (key === 'today' || key === 'now') next = today
  else if (key === 'next') next = current ? addDays(from, 1) : today
  else if (key === 'previous') next = current ? addDays(from, -1) : today
  else if (key === 'monthStart' || key === 'monthEnd' || key === 'yearStart' || key === 'yearEnd') next = edge(from, key)
  return next ? clampDate(next, limits) : null
}

/**
 * A time key's new wall clock, from the one chosen (or now when none is): T and N now, + and − (Up and Down) an hour,
 * Ctrl + Up and Ctrl + Down a minute. The date rolls over at midnight; the answer is held inside the limits (the latest
 * moment of `max`, the earliest of `min`). Returns null for a key that does not change a time.
 */
export function applyTimeKey(key: PickerKey, current: string | null, nowWall: string, limits: DateLimits = {}): string | null {
  const from = current ?? nowWall
  const steps: Partial<Record<PickerKey, number>> = { next: 60, previous: -60, nextFine: 1, previousFine: -1 }
  const next = key === 'today' || key === 'now' ? nowWall : steps[key] !== undefined ? addMinutes(from, steps[key]!) : null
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

/** The quick due dates a picker offers when its screen names none: Today and Tomorrow. */
export function defaultQuickDates(today: string): Array<{ label: string; date: string }> {
  return [
    { label: 'Today', date: today },
    { label: 'Tomorrow', date: addDays(today, 1) },
  ]
}
