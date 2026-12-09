// file: packages/contracts/src/timers.ts
/**
 * The top bar's timers, saved for each person with their notes (API patch 126, web patch 692; plan
 * `docs/22_Top_Bar_Timer_Plan.md`; the requester, Dec 9, 2026: "make a way to hold timer draft notes and it should be
 * stored for the user ... I don't want it discarded when the user logs out or if there's a server update").
 *
 *   GET /v1/me/timers   the signed-in person's open timers, each with its note
 *   PUT /v1/me/timers   saves the timers that changed and removes the ones discarded (one batch)
 *
 * Before this the timers lived in one browser only (FB-0018, web patch 613). A timer is the person's own scratch work:
 * no one else reads it, and a discarded timer is deleted with its note. The note never becomes a WorkStream entry or a
 * time entry by itself; the person presses Start WorkStream entry or Make time entry.
 *
 * **Auto-pause** (the requester, Dec 9, 2026: "the default auto pause is over 8 hours and anything after 2:30 a.m."):
 * a running timer pauses at the moment its current run reached the person's limit (`afterHours`), or at the first
 * `atClock` (Central Time) after it started, whichever comes first. The rule is `autoPauseOf`, used by the browser
 * when it reads the timers, on every tick and when the change feed says they changed; it works from the saved start
 * time, so it applies even when no page was open. `onSignOut` (off by default) pauses running timers before a
 * sign-out. The preference is `timerAutoPause` (key `timers`, `preferences.ts`).
 *
 * Times are milliseconds since 1970 (the browser's own clock, as the timers always were); `updatedAt` is the server's.
 */

import { z } from 'zod'

/** At most this many open timers per person. */
export const TIMERS_MAX_OPEN = 20
/** The longest note, in characters of HTML. */
export const TIMER_NOTE_MAX_HTML = 20_000
/** The longest time a timer may hold (1,000 hours). */
export const TIMER_MAX_MS = 1000 * 60 * 60 * 1000

export const TIMER_MODES = ['stop-others', 'together'] as const
export const TimerMode = z.enum(TIMER_MODES).describe('stop-others: running this timer pauses the others; together: it runs beside them.')
export type TimerMode = z.infer<typeof TimerMode>

export const TIMER_AUTO_PAUSE_REASONS = ['hours', 'clock', 'sign-out'] as const
export const TimerAutoPauseReason = z.enum(TIMER_AUTO_PAUSE_REASONS).describe('Why KR Homebase paused it: the hours limit, the time of day, or a sign-out.')
export type TimerAutoPauseReason = z.infer<typeof TimerAutoPauseReason>

const epochMs = z.number().int().min(0).max(8_640_000_000_000_000)
const optionalId = z.string().trim().min(1).max(64).nullable()

export const TimerAutoPaused = z
  .object({
    reason: TimerAutoPauseReason,
    at: epochMs.describe('When the timer was paused (milliseconds since 1970).'),
  })
  .strict()
  .describe('Set when KR Homebase paused the timer by itself; cleared when the person runs it again.')
export type TimerAutoPaused = z.infer<typeof TimerAutoPaused>

/** One timer as the browser sends it. */
export const TimerInput = z
  .object({
    id: z.string().regex(/^[A-Za-z0-9-]{8,64}$/).describe('Made by the browser (a UUID), so a timer started before the save keeps its id.'),
    clientId: optionalId.describe('The client the time is for, or null until one is chosen.'),
    matterId: optionalId.describe("The matter, or null (a time entry then uses the client's General Matter)."),
    matterNumber: z.string().trim().min(1).max(24).nullable().describe('The matter number (`107.1`), kept so the top bar can show it without a read.'),
    mode: TimerMode,
    savedMs: z.number().int().min(0).max(TIMER_MAX_MS).describe('Time counted before the current run, in milliseconds.'),
    startedAt: epochMs.nullable().describe('When the current run began, or null while paused.'),
    touchedAt: epochMs.describe('When it last started or paused, for the order of the list.'),
    noteHtml: z.string().max(TIMER_NOTE_MAX_HTML).describe('What the person jotted down while working (rich text; cleaned by the API).'),
    autoPaused: TimerAutoPaused.nullable(),
    workstreamWsid: z.string().trim().min(1).max(16).nullable().describe('The WorkStream entry this note was last turned into, or null.'),
    timeEntryId: optionalId.describe('The time entry this timer was last turned into, or null.'),
  })
  .strict()
export type TimerInput = z.infer<typeof TimerInput>

/** One saved timer. */
export const UserTimer = TimerInput.extend({
  createdAt: z.string().describe('When the server first saved it (ISO); a time entry made from it is dated that day.'),
  updatedAt: z.string().describe('When the server last saved it (ISO).'),
}).describe('One of the signed-in person\'s open timers.')
export type UserTimer = z.infer<typeof UserTimer>

export const TimersData = z.object({
  timers: z.array(UserTimer).describe('The open timers, the one touched last first.'),
})
export type TimersData = z.infer<typeof TimersData>

export const SaveTimersBody = z
  .object({
    timers: z.array(TimerInput).max(TIMERS_MAX_OPEN).describe('The timers that are new or changed; each is saved whole.'),
    removedIds: z.array(z.string().regex(/^[A-Za-z0-9-]{8,64}$/)).max(TIMERS_MAX_OPEN * 2).describe('Timers discarded or finished: deleted with their notes.'),
  })
  .strict()
  .refine((body) => new Set(body.timers.map((timer) => timer.id)).size === body.timers.length, { message: 'Send each timer once.', path: ['timers'] })
  .refine((body) => !body.timers.some((timer) => body.removedIds.includes(timer.id)), { message: 'A timer cannot be saved and removed at once.', path: ['removedIds'] })
  .describe('Timers to save and timers to remove, in one save.')
export type SaveTimersBody = z.infer<typeof SaveTimersBody>

/** The hours a run may last before it pauses; 0 is off. */
export const TIMER_AUTO_PAUSE_HOURS = [0, 4, 6, 8, 10, 12] as const

export const TimerAutoPausePreference = z
  .object({
    afterHours: z
      .number()
      .int()
      .refine((hours) => (TIMER_AUTO_PAUSE_HOURS as readonly number[]).includes(hours), { message: 'Choose 4, 6, 8, 10 or 12 hours, or Off.' })
      .describe('A run longer than this many hours pauses at the limit; 0 is off.'),
    atClock: z
      .string()
      .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
      .nullable()
      .describe('A running timer pauses at this time of day (24-hour HH:MM, Central Time); null is off.'),
    onSignOut: z.boolean().describe('Running timers pause before the person signs out (also the idle sign-out and maintenance).'),
  })
  .strict()
  .describe('When a running timer pauses by itself.')
export type TimerAutoPausePreference = z.infer<typeof TimerAutoPausePreference>

/** The requester's defaults (Dec 9, 2026): over 8 hours, at 2:30 a.m., and not on sign-out. */
export const DEFAULT_TIMER_AUTO_PAUSE: TimerAutoPausePreference = { afterHours: 8, atClock: '02:30', onSignOut: false }

/** The time zone of the clock limit (the firm's, as the date pickers use). */
export const TIMER_TIME_ZONE = 'America/Chicago'

const partsFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: TIMER_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
})

/** The Central Time date and time of an instant. */
function centralParts(ms: number): { year: number; month: number; day: number; hour: number; minute: number; second: number } {
  const read: Record<string, number> = {}
  for (const part of partsFormat.formatToParts(new Date(ms))) if (part.type !== 'literal') read[part.type] = Number(part.value)
  return { year: read.year ?? 1970, month: read.month ?? 1, day: read.day ?? 1, hour: (read.hour ?? 0) % 24, minute: read.minute ?? 0, second: read.second ?? 0 }
}

/** How far Central Time is ahead of UTC at an instant, in milliseconds (negative). */
function centralOffset(ms: number): number {
  const at = Math.floor(ms / 1000) * 1000
  const parts = centralParts(at)
  return Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second) - at
}

/** The instant of a Central Time wall time. A time the spring change skips (2:30 a.m. that night) reads an hour later. */
export function centralInstant(year: number, month: number, day: number, hour: number, minute: number): number {
  const wall = Date.UTC(year, month - 1, day, hour, minute)
  let at = wall - centralOffset(wall)
  const second = centralOffset(at)
  if (wall - second !== at) at = wall - second
  return at
}

/**
 * The first moment after `from` that Central Time reads `clock`.
 *
 * @param from - Milliseconds since 1970.
 * @param clock - `HH:MM`, 24-hour.
 */
export function nextClockAfter(from: number, clock: string): number {
  const [hour, minute] = clock.split(':').map(Number) as [number, number]
  const day = centralParts(from)
  const same = centralInstant(day.year, day.month, day.day, hour, minute)
  if (same > from) return same
  const next = new Date(Date.UTC(day.year, day.month - 1, day.day + 1))
  return centralInstant(next.getUTCFullYear(), next.getUTCMonth() + 1, next.getUTCDate(), hour, minute)
}

/** The parts of a timer the auto-pause rule reads. */
export type AutoPauseTimer = Pick<TimerInput, 'savedMs' | 'startedAt'>

/**
 * When and why a running timer pauses by itself, if it has by `now`: the hours limit counts the current run only (a
 * timer resumed after a pause starts a new run), the clock limit is the first `atClock` after the run started. The
 * earlier of the two wins.
 *
 * @returns The moment and the reason, or null (paused, or no limit reached yet).
 */
export function autoPauseOf(timer: AutoPauseTimer, preference: TimerAutoPausePreference, now: number): TimerAutoPaused | null {
  if (timer.startedAt === null) return null
  const limits: TimerAutoPaused[] = []
  if (preference.afterHours > 0) limits.push({ reason: 'hours', at: timer.startedAt + preference.afterHours * 3_600_000 })
  if (preference.atClock) limits.push({ reason: 'clock', at: nextClockAfter(timer.startedAt, preference.atClock) })
  const first = limits.filter((limit) => limit.at <= now).sort((left, right) => left.at - right.at)[0]
  return first ?? null
}

/**
 * A timer paused at a moment: its time up to that moment is kept, and why.
 *
 * @param timer - A running timer.
 * @param paused - When and why.
 */
export function pausedAt<T extends AutoPauseTimer & { touchedAt: number; autoPaused: TimerAutoPaused | null }>(timer: T, paused: TimerAutoPaused): T {
  if (timer.startedAt === null) return timer
  const ran = Math.max(0, paused.at - timer.startedAt)
  return { ...timer, savedMs: Math.min(TIMER_MAX_MS, timer.savedMs + ran), startedAt: null, touchedAt: paused.at, autoPaused: paused }
}

/** "8-hour limit" or "2:30 a.m. limit" or "sign-out", for the notice. */
export function autoPauseWords(paused: TimerAutoPaused, preference: TimerAutoPausePreference): string {
  if (paused.reason === 'sign-out') return 'sign-out'
  if (paused.reason === 'hours') return `${preference.afterHours}-hour limit`
  const [hour, minute] = (preference.atClock ?? '00:00').split(':').map(Number) as [number, number]
  const twelve = hour % 12 === 0 ? 12 : hour % 12
  return `${twelve}:${String(minute).padStart(2, '0')} ${hour < 12 ? 'a.m.' : 'p.m.'} limit`
}
