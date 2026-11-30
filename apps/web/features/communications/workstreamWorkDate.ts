// file: apps/web/features/communications/workstreamWorkDate.ts
/**
 * The date of the work (web patch 594, the requester, Nov 25, 2026; item C1 of the WorkStream usability review): an
 * entry may say when the work was done (yesterday's phone call written up today). The API already takes it as
 * `activityAt` on create and change (`packages/contracts/src/workstream.ts`); left out on create, the API uses the
 * time of the save. These helpers turn that ISO time into the value of a `datetime-local` field and back, in this
 * computer's time zone, and give the chip's words. A work date is never later than the end of today.
 */

import { communicationDateLabel } from './communicationTypes'

const pad = (value: number): string => String(value).padStart(2, '0')

/** A date as a `datetime-local` value (`2026-11-24T15:00`), in this computer's time zone. */
function localInputValue(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

/** The latest a work date may be: the end of today, as a `datetime-local` value. */
export function workDateMax(now: Date = new Date()): string {
  return `${localInputValue(now).slice(0, 10)}T23:59`
}

/** The field's value for a saved or chosen time; null (Now) shows the current time. */
export function workDateInputValue(iso: string | null, now: Date = new Date()): string {
  const parsed = iso ? new Date(iso) : now
  return localInputValue(Number.isNaN(parsed.getTime()) ? now : parsed)
}

/** The ISO time for a field's value; null when it is empty, not a date, or after the end of today. */
export function workDateFromInput(value: string, now: Date = new Date()): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value) || value > workDateMax(now)) return null
  const parsed = new Date(value)
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString()
}

/** Yesterday at this time, as an ISO time (the quick pick for "the work was done yesterday"). */
export function workDateYesterday(now: Date = new Date()): string {
  const yesterday = new Date(now)
  yesterday.setDate(yesterday.getDate() - 1)
  yesterday.setSeconds(0, 0)
  return yesterday.toISOString()
}

/** The chip's words: "Now" while no time is chosen, else the date as the rows show it ("Nov 24, 2026, 3:00 PM"). */
export function workDateLabel(iso: string | null): string {
  return iso ? communicationDateLabel(iso) : 'Now'
}

// ── Web patch 595 (the requester, Nov 25, 2026): the compact picker ─────────────────────────────────────────────────
// The chip shows the date alone (no "When:"), and pressing it opens a small calendar with a typing line, the time,
// and Now and Yesterday, instead of a row that pushed the note down.

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** A local date and time as `h:mm AM`. */
function clockText(date: Date): string {
  const hours = date.getHours()
  return `${hours % 12 || 12}:${pad(date.getMinutes())} ${hours < 12 ? 'AM' : 'PM'}`
}

/** The end of today, local: no work date may be later. */
function endOfToday(now: Date): Date {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999)
}

/** The chip's short words: "Now", "Nov 24, 1:23 PM", or with the year when it is not this year ("Dec 30, 2025, 9:00 AM"). */
export function workDateShortLabel(iso: string | null, now: Date = new Date()): string {
  if (!iso) return 'Now'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return 'Now'
  const year = date.getFullYear() === now.getFullYear() ? '' : `, ${date.getFullYear()}`
  return `${MONTHS[date.getMonth()]} ${date.getDate()}${year}, ${clockText(date)}`
}

/** The typing line's text for a time (`11/24/2026 1:23 PM`); null (Now) shows the current time. */
export function workDateTypedValue(iso: string | null, now: Date = new Date()): string {
  const date = iso ? new Date(iso) : now
  const shown = Number.isNaN(date.getTime()) ? now : date
  return `${shown.getMonth() + 1}/${shown.getDate()}/${shown.getFullYear()} ${clockText(shown)}`
}

/**
 * Reads a typed date (the typing line): `11/24/2026 1:23 PM`, `11/24 3pm`, `11/24/26`, `2026-11-24 15:00`, `today`,
 * `yesterday 9am`. A date with no time keeps `keepTimeOf`'s time of day (the current choice), else noon. Missing year:
 * this year. Returns the ISO time, or null when it cannot be read or is after the end of today.
 */
export function workDateParseTyped(text: string, keepTimeOf: string | null, now: Date = new Date()): string | null {
  const value = text.trim().toLowerCase().replace(/\s+/g, ' ')
  if (!value) return null
  let year: number
  let month: number
  let day: number
  let rest: string
  const word = /^(today|yesterday)\b ?(.*)$/.exec(value)
  const slashed = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{2}|\d{4}))?\b ?(.*)$/.exec(value)
  const dashed = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:t| |$) ?(.*)$/.exec(value)
  if (word) {
    const base = new Date(now)
    if (word[1] === 'yesterday') base.setDate(base.getDate() - 1)
    ;[year, month, day, rest] = [base.getFullYear(), base.getMonth(), base.getDate(), word[2] ?? '']
  } else if (slashed) {
    const typedYear = slashed[3] ? Number(slashed[3]) : now.getFullYear()
    ;[year, month, day, rest] = [typedYear < 100 ? 2000 + typedYear : typedYear, Number(slashed[1]) - 1, Number(slashed[2]), slashed[4] ?? '']
  } else if (dashed) {
    ;[year, month, day, rest] = [Number(dashed[1]), Number(dashed[2]) - 1, Number(dashed[3]), dashed[4] ?? '']
  } else {
    return null
  }
  let hours: number
  let minutes: number
  const clock = /^(\d{1,2})(?::(\d{2}))? ?(am|pm|a|p)?$/.exec(rest.trim())
  if (!rest.trim()) {
    const kept = keepTimeOf ? new Date(keepTimeOf) : null
    ;[hours, minutes] = kept && !Number.isNaN(kept.getTime()) ? [kept.getHours(), kept.getMinutes()] : [12, 0]
  } else if (clock) {
    hours = Number(clock[1])
    minutes = clock[2] ? Number(clock[2]) : 0
    const meridiem = clock[3]?.[0]
    if (meridiem && (hours < 1 || hours > 12)) return null
    if (meridiem === 'p' && hours < 12) hours += 12
    if (meridiem === 'a' && hours === 12) hours = 0
    if (hours > 23 || minutes > 59) return null
  } else {
    return null
  }
  const date = new Date(year, month, day, hours, minutes)
  // A day the month does not have (2/30) rolls over in Date; refuse it instead.
  if (date.getFullYear() !== year || date.getMonth() !== month || date.getDate() !== day) return null
  return date.getTime() > endOfToday(now).getTime() ? null : date.toISOString()
}

/** One day of the calendar: its local date, whether it is in the month shown, today, or after today (not allowed). */
export interface WorkDateDay {
  year: number
  month: number
  day: number
  inMonth: boolean
  today: boolean
  future: boolean
}

/** The calendar's days for a month (Sunday first): whole weeks, five or six rows. */
export function workDateMonthDays(year: number, month: number, now: Date = new Date()): WorkDateDay[] {
  const first = new Date(year, month, 1)
  const start = new Date(year, month, 1 - first.getDay())
  const last = new Date(year, month + 1, 0)
  const cells = Math.ceil((first.getDay() + last.getDate()) / 7) * 7
  const todayKey = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}`
  const end = endOfToday(now).getTime()
  return Array.from({ length: cells }, (_, index) => {
    const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + index)
    return {
      year: date.getFullYear(),
      month: date.getMonth(),
      day: date.getDate(),
      inMonth: date.getMonth() === month,
      today: `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}` === todayKey,
      future: date.getTime() > end,
    }
  })
}

/** The month's name and year for the calendar's heading ("November 2026"). */
export function workDateMonthHeading(year: number, month: number): string {
  return new Date(year, month, 1).toLocaleString('en-US', { month: 'long', year: 'numeric' })
}

/** A chosen day, keeping the time of day of the current choice (or now's): ISO, or null after the end of today. */
export function workDateOnDay(iso: string | null, year: number, month: number, day: number, now: Date = new Date()): string | null {
  const base = iso ? new Date(iso) : now
  const date = new Date(year, month, day, base.getHours(), base.getMinutes())
  return date.getTime() > endOfToday(now).getTime() ? null : date.toISOString()
}

/** The time field's value (`15:00`) for a choice; null shows now's. */
export function workDateClockValue(iso: string | null, now: Date = new Date()): string {
  const date = iso ? new Date(iso) : now
  const shown = Number.isNaN(date.getTime()) ? now : date
  return `${pad(shown.getHours())}:${pad(shown.getMinutes())}`
}

/**
 * Reads a typed time of day (web patch 596): `4:02 PM`, `4pm`, `16:02`, `9a`. Returns `HH:MM` (24 hours) for
 * `workDateAtClock`, or null when it cannot be read.
 */
export function workDateParseClock(text: string): string | null {
  const clock = /^(\d{1,2})(?::(\d{2}))? ?(am|pm|a|p)?$/.exec(text.trim().toLowerCase())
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

/** The time field's words for a choice (`4:02 PM`); null shows now's (web patch 596). */
export function workDateClockLabel(iso: string | null, now: Date = new Date()): string {
  const date = iso ? new Date(iso) : now
  return clockText(Number.isNaN(date.getTime()) ? now : date)
}

/** The quick list of times under the time field: every half hour of the day, as `HH:MM` and its words (web patch 596). */
export const WORK_DATE_CLOCK_CHOICES: ReadonlyArray<{ value: string; label: string }> = Array.from({ length: 48 }, (_, index) => {
  const hours = Math.floor(index / 2)
  const minutes = index % 2 ? 30 : 0
  return { value: `${pad(hours)}:${pad(minutes)}`, label: clockText(new Date(2000, 0, 1, hours, minutes)) }
})

/** A new time of day (`HH:MM`) on the current choice's day (or today): ISO, or null when malformed or after today. */
export function workDateAtClock(iso: string | null, clock: string, now: Date = new Date()): string | null {
  const match = /^(\d{2}):(\d{2})$/.exec(clock)
  if (!match) return null
  const base = iso ? new Date(iso) : now
  const date = new Date(base.getFullYear(), base.getMonth(), base.getDate(), Number(match[1]), Number(match[2]))
  return date.getTime() > endOfToday(now).getTime() ? null : date.toISOString()
}
