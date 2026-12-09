// file: apps/web/features/timers/timers.ts
/**
 * Timer rules for the top bar (FB-0018, web patch 613; saved with their notes for each person since web patch 692,
 * API patch 126, plan `docs/22_Top_Bar_Timer_Plan.md`). Pure functions: each takes the list of timers and gives back a
 * new one. `timerStore.client.ts` keeps the list, saves it through the API and keeps a copy without notes in the
 * browser for the first draw.
 *
 * A timer holds ids and the matter's number, never a name: client names are read from the contact list when shown.
 * Its note is the person's own scratch text (rich text), saved on the server only.
 *
 *  - `stop-others` (the default): when this timer runs, every other running timer pauses.
 *  - `together`: this timer runs beside the others.
 *  - **Auto-pause** (the requester, Dec 9, 2026): a running timer pauses by itself at the person's limit
 *    (`applyAutoPause`, with contracts `autoPauseOf`); it records why, and the top bar says so until it runs again.
 */

import { autoPauseOf, pausedAt, TIMER_MAX_MS, type TimerAutoPaused, type TimerAutoPausePreference, type TimerInput, type UserTimer } from '@krhomebase/contracts'
import { roundMinutesToTenths } from '@/features/billing/timeRounding'

export type TimerMode = 'stop-others' | 'together'

/** One timer: the saved shape, and when it was first made (milliseconds; a time entry is dated that day). */
export interface Timer extends TimerInput {
  createdAt: number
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
  const added: Timer = { id, ...choice, savedMs: 0, startedAt: now, touchedAt: now, noteHtml: '', autoPaused: null, workstreamWsid: null, timeEntryId: null, createdAt: now }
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
  return rest.map((timer) => (timer.id === id ? { ...timer, startedAt: now, touchedAt: now, autoPaused: null } : timer))
}

/** Gives a timer its client, matter and mode. Its time is kept. */
export function assignTimer(timers: readonly Timer[], id: string, choice: TimerChoice): Timer[] {
  return timers.map((timer) => (timer.id === id ? { ...timer, ...choice } : timer))
}

export function removeTimer(timers: readonly Timer[], id: string): Timer[] {
  return timers.filter((timer) => timer.id !== id)
}

/** Changes one timer's note. */
export function setTimerNote(timers: readonly Timer[], id: string, noteHtml: string): Timer[] {
  return timers.map((timer) => (timer.id === id ? { ...timer, noteHtml } : timer))
}

/**
 * Sets the time on a timer (Adjust, or a typed time), never below 0 or above 1,000 hours. A running timer keeps
 * running from the new value: its current run starts again now.
 */
export function setTimerElapsed(timers: readonly Timer[], id: string, ms: number, now: number): Timer[] {
  const value = Math.min(TIMER_MAX_MS, Math.max(0, Math.round(ms)))
  return timers.map((timer) => (timer.id !== id ? timer : { ...timer, savedMs: value, startedAt: isRunning(timer) ? now : null, touchedAt: now }))
}

/** Adds (or with a negative number takes away) time. */
export function adjustTimer(timers: readonly Timer[], id: string, deltaMs: number, now: number): Timer[] {
  const timer = timers.find((row) => row.id === id)
  return timer ? setTimerElapsed(timers, id, elapsedMs(timer, now) + deltaMs, now) : [...timers]
}

/** Back to 00:00:00; the note, client and matter stay. A running timer keeps running from 0. */
export function resetTimer(timers: readonly Timer[], id: string, now: number): Timer[] {
  return setTimerElapsed(timers, id, 0, now)
}

/** Records the WorkStream entry or time entry made from a timer (kept when the person keeps the timer). */
export function linkTimer(timers: readonly Timer[], id: string, link: Partial<Pick<Timer, 'workstreamWsid' | 'timeEntryId'>>): Timer[] {
  return timers.map((timer) => (timer.id === id ? { ...timer, ...link } : timer))
}

/**
 * Pauses each running timer that reached the person's limit, at the moment it reached it.
 *
 * @returns The new list and the timers paused now (empty: nothing changed, and `timers` is the same list).
 */
export function applyAutoPause(timers: Timer[], preference: TimerAutoPausePreference, now: number): { timers: Timer[]; paused: Timer[] } {
  const paused: Timer[] = []
  const next = timers.map((timer) => {
    const limit = autoPauseOf(timer, preference, now)
    if (!limit) return timer
    const stopped = pausedAt(timer, limit)
    paused.push(stopped)
    return stopped
  })
  return paused.length ? { timers: next, paused } : { timers, paused }
}

/** Pauses every running timer now, marking it paused for a sign-out. */
export function pauseForSignOut(timers: readonly Timer[], now: number): Timer[] {
  return timers.map((timer) => (isRunning(timer) ? pausedAt(timer, { reason: 'sign-out', at: now } satisfies TimerAutoPaused) : timer))
}

/** The timer a saved one is, in the browser's shape. */
export function timerFromSaved(saved: UserTimer): Timer {
  const { createdAt, updatedAt: _updatedAt, ...rest } = saved
  return { ...rest, createdAt: Date.parse(createdAt) || saved.touchedAt }
}

/** What the API is sent for a timer (no `createdAt`: the server keeps its own). */
export function timerInput(timer: Timer): TimerInput {
  const { createdAt: _createdAt, ...input } = timer
  return input
}

/** The words of a note, for a time entry's description: one line per paragraph, chips as their words. */
export function noteWords(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6])>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n')
}

/** True when the note holds words, a chip or a link. */
export const hasNote = (timer: Pick<Timer, 'noteHtml'>): boolean => Boolean(noteWords(timer.noteHtml) || /<(a|img)\b/i.test(timer.noteHtml))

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

/** A stored auto-pause, or null. */
function readAutoPaused(value: unknown): TimerAutoPaused | null {
  if (!value || typeof value !== 'object') return null
  const { reason, at } = value as { reason?: unknown; at?: unknown }
  return (reason === 'hours' || reason === 'clock' || reason === 'sign-out') && whole(at) !== null ? { reason, at: at as number } : null
}

/** The timers in a stored text (the browser's copy, and the list kept before web patch 692). Anything unreadable is left out. */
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
          noteHtml: typeof raw.noteHtml === 'string' ? raw.noteHtml : '',
          autoPaused: readAutoPaused(raw.autoPaused),
          workstreamWsid: textOrNull(raw.workstreamWsid),
          timeEntryId: textOrNull(raw.timeEntryId),
          createdAt: whole(raw.createdAt) ?? whole(raw.touchedAt) ?? 0,
        },
      ]
    })
  } catch {
    return []
  }
}
