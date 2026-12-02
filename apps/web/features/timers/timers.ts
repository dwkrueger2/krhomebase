// file: apps/web/features/timers/timers.ts
/**
 * Timer rules for the top bar (FB-0018, web patch 613; the requester, Dec 2, 2026: timers are kept in this browser
 * only). Pure functions: each takes the list of timers and gives back a new one. `useTimers.client.ts` keeps the list
 * in the browser's storage.
 *
 * A timer holds ids and the matter's number, never a name: client names are read from the contact list when shown, so
 * none is left in the browser's storage.
 *
 *  - `stop-others` (the default): when this timer runs, every other running timer pauses.
 *  - `together`: this timer runs beside the others.
 */

import { roundMinutesToTenths } from '@/features/billing/timeRounding'

export type TimerMode = 'stop-others' | 'together'

export interface Timer {
  id: string
  clientId: string | null
  matterId: string | null
  /** The matter's number (`107.1`), kept so the list can name it without a read. */
  matterNumber: string | null
  mode: TimerMode
  /** Time counted before the current run, in milliseconds. */
  savedMs: number
  /** When the current run began (milliseconds), or null while paused. */
  startedAt: number | null
  /** When it last started or paused, for the order of the list. */
  touchedAt: number
}

/** What a person chooses when a timer is started or given a client. */
export interface TimerChoice {
  clientId: string | null
  matterId: string | null
  matterNumber: string | null
  mode: TimerMode
}

export const BLANK_CHOICE: TimerChoice = { clientId: null, matterId: null, matterNumber: null, mode: 'stop-others' }

export const isRunning = (timer: Timer): boolean => timer.startedAt !== null

/** Time on the timer, in milliseconds. */
export function elapsedMs(timer: Timer, now: number): number {
  return timer.savedMs + (timer.startedAt === null ? 0 : Math.max(0, now - timer.startedAt))
}

/** "01:02:03". */
export function clockText(ms: number): string {
  const seconds = Math.max(0, Math.floor(ms / 1000))
  const two = (value: number) => String(value).padStart(2, '0')
  return `${two(Math.floor(seconds / 3600))}:${two(Math.floor((seconds % 3600) / 60))}:${two(seconds % 60)}`
}

/** Hours for a time entry: rounded to a tenth as Billing does, and never less than 0.1. */
export function entryHours(ms: number): number {
  return Math.max(0.1, roundMinutesToTenths(ms / 60_000))
}

function paused(timer: Timer, now: number): Timer {
  return isRunning(timer) ? { ...timer, savedMs: elapsedMs(timer, now), startedAt: null, touchedAt: now } : timer
}

/** Pauses every running timer except `keepId`. */
function pauseOthers(timers: readonly Timer[], keepId: string, now: number): Timer[] {
  return timers.map((timer) => (timer.id === keepId ? timer : paused(timer, now)))
}

/** Adds a timer and starts it. */
export function startTimer(timers: readonly Timer[], id: string, choice: TimerChoice, now: number): Timer[] {
  const added: Timer = { id, ...choice, savedMs: 0, startedAt: now, touchedAt: now }
  return [added, ...(choice.mode === 'stop-others' ? pauseOthers(timers, id, now) : timers)]
}

export function pauseTimer(timers: readonly Timer[], id: string, now: number): Timer[] {
  return timers.map((timer) => (timer.id === id ? paused(timer, now) : timer))
}

/** Runs a paused timer again; a `stop-others` timer pauses the others, as when it was started. */
export function resumeTimer(timers: readonly Timer[], id: string, now: number): Timer[] {
  const wanted = timers.find((timer) => timer.id === id)
  if (!wanted || isRunning(wanted)) return [...timers]
  const rest = wanted.mode === 'stop-others' ? pauseOthers(timers, id, now) : timers
  return rest.map((timer) => (timer.id === id ? { ...timer, startedAt: now, touchedAt: now } : timer))
}

/** Gives a timer its client, matter and mode. Its time is kept. */
export function assignTimer(timers: readonly Timer[], id: string, choice: TimerChoice): Timer[] {
  return timers.map((timer) => (timer.id === id ? { ...timer, ...choice } : timer))
}

export function removeTimer(timers: readonly Timer[], id: string): Timer[] {
  return timers.filter((timer) => timer.id !== id)
}

/** The timer the top bar shows: the running one started last, else the one touched last. */
export function currentTimer(timers: readonly Timer[]): Timer | null {
  const latest = [...timers].sort((left, right) => right.touchedAt - left.touchedAt)
  return latest.find(isRunning) ?? latest[0] ?? null
}

/** True when the Time Entry button should blink: a paused timer holds time. */
export function hasPausedTime(timers: readonly Timer[]): boolean {
  return timers.some((timer) => !isRunning(timer) && timer.savedMs > 0)
}

const textOrNull = (value: unknown): string | null => (typeof value === 'string' && value ? value : null)
const whole = (value: unknown): number | null => (typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null)

/** The timers in a stored text. Anything unreadable is left out. */
export function readTimers(stored: string | null): Timer[] {
  if (!stored) return []
  try {
    const rows: unknown = JSON.parse(stored)
    if (!Array.isArray(rows)) return []
    return rows.flatMap((raw: Record<string, unknown>) => {
      if (!raw || typeof raw !== 'object' || typeof raw.id !== 'string') return []
      return [
        {
          id: raw.id,
          clientId: textOrNull(raw.clientId),
          matterId: textOrNull(raw.matterId),
          matterNumber: textOrNull(raw.matterNumber),
          mode: raw.mode === 'together' ? ('together' as const) : ('stop-others' as const),
          savedMs: whole(raw.savedMs) ?? 0,
          startedAt: whole(raw.startedAt),
          touchedAt: whole(raw.touchedAt) ?? 0,
        },
      ]
    })
  } catch {
    return []
  }
}
