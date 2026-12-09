'use client'
// file: apps/web/features/timers/timerStore.client.ts
/**
 * The signed-in person's timers for the whole page (web patch 692; API patch 126; plan
 * `docs/22_Top_Bar_Timer_Plan.md`; the requester, Dec 9, 2026: "Save the timers on the server with their notes" and
 * "You will have to check or load times on load. (Make it part of the refresh package)").
 *
 *  - **One list for the page:** the top bar, User Settings → Timers and the sign-out hook read the same store
 *    (`useTimerStore`, through `useSyncExternalStore`), so a change in one shows in the others at once.
 *  - **Saved on the server, with the notes:** each change marks the timers it touched; they are sent together after a
 *    short wait (`saveSoon`: 0.3 seconds for a start or pause, 1.2 seconds while a note is typed), only the changed
 *    timers and the removed ids. A failed save keeps them marked and tries again after 30 seconds and on the next
 *    change, so nothing is lost while the server or the migration is not there.
 *  - **Read on load and on news:** the server's list is read when the page opens, when the change feed names the
 *    `timers` area (the person's own save on another device or tab; a save this page made itself is skipped), and when
 *    another tab of this browser changes the copy. A timer with a change not yet saved here keeps this page's version.
 *  - **A copy in this browser** (`localStorage`, the key the timers used before web patch 692) holds the timers
 *    without their notes, so the top bar draws at once on the next load and a note never sits in browser storage. The
 *    first read of an empty server list moves the timers kept there before (once; `MOVED_KEY`).
 *  - **Auto-pause:** `checkAutoPause` (called on load, on every reading and once a second by the hook while a timer
 *    runs) pauses each timer that reached the person's limit, at the moment it reached it, and saves that.
 *
 * Writes nothing but the person's own timers. Logs ids and counts only, never a note.
 */

import type { TimerAutoPausePreference, UserTimer } from '@krhomebase/contracts'
import { DEFAULT_TIMER_AUTO_PAUSE, TIMERS_MAX_OPEN } from '@krhomebase/contracts'
import { useSyncExternalStore } from 'react'
import { addBeforeSignOut } from '@/components/shell/forcedLeave'
import { newsTouches, subscribeChanges } from '@/features/changes/changeFeed.client'
import { L } from '@/lib/KRUtilities'
import { fetchTimers, saveTimers, TimersApiError } from './api.client'
import { applyAutoPause, isRunning, pauseForSignOut, readTimers, type Timer, timerFromSaved, timerInput } from './timers'

/** What the screens read. */
export interface TimerStoreState {
  timers: Timer[]
  /** The browser copy was read (the first draw after load). */
  ready: boolean
  /** The server's list was read at least once on this page. */
  loaded: boolean
  /** Changes not saved on the server yet. */
  unsaved: boolean
  /** Why the last read or save failed, in words for the person; null when the last one worked. */
  problem: string | null
}

const EMPTY: TimerStoreState = { timers: [], ready: false, loaded: false, unsaved: false, problem: null }

const cacheKey = (userId: string) => `kr-homebase.timers.${userId}`
/** Set once the timers kept in this browser before web patch 692 were moved to the server. */
const MOVED_KEY = (userId: string) => `kr-homebase.timers-moved.${userId}`
const RETRY_MS = 30_000

let state: TimerStoreState = EMPTY
let userId: string | null = null
let preference: TimerAutoPausePreference = DEFAULT_TIMER_AUTO_PAUSE
const listeners = new Set<() => void>()
/** Timers changed here and not saved yet (by id), and ids removed here and not saved yet. */
const dirty = new Set<string>()
const removed = new Set<string>()
let saveTimer: ReturnType<typeof setTimeout> | null = null
let saving: Promise<void> | null = null
/** The newest server time of a save this page made (ISO), so its own news is skipped. */
let lastSavedAt = ''
let stopWatching: (() => void) | null = null

function set(change: Partial<TimerStoreState>): void {
  state = { ...state, ...change, unsaved: dirty.size > 0 || removed.size > 0 }
  for (const listener of listeners) listener()
}

/** Writes the browser copy, without notes. */
function writeCache(timers: readonly Timer[]): void {
  if (!userId) return
  try {
    window.localStorage.setItem(cacheKey(userId), JSON.stringify(timers.map((timer) => ({ ...timer, noteHtml: '' }))))
  } catch {
    L('[TIMERS_STORE:79] the browser refused storage; the timers stay on this page and the server only')
  }
}

function readCache(): Timer[] {
  if (!userId) return []
  try {
    return readTimers(window.localStorage.getItem(cacheKey(userId)))
  } catch {
    return []
  }
}

/** The server's list, with this page's unsaved changes kept on top. */
function merged(saved: readonly UserTimer[]): Timer[] {
  const local = new Map(state.timers.map((timer) => [timer.id, timer]))
  const fromServer = saved.filter((timer) => !removed.has(timer.id)).map((timer) => (dirty.has(timer.id) && local.has(timer.id) ? local.get(timer.id)! : timerFromSaved(timer)))
  const serverIds = new Set(saved.map((timer) => timer.id))
  const newHere = [...dirty].filter((id) => !serverIds.has(id) && local.has(id)).map((id) => local.get(id)!)
  return [...newHere, ...fromServer]
}

/** Applies the server's list (a read or a save's reply). */
function takeServer(saved: readonly UserTimer[]): void {
  const timers = merged(saved)
  writeCache(timers)
  set({ timers, loaded: true, problem: null })
  checkAutoPause(Date.now())
}

/** Reads the server's list now. */
export async function reloadTimers(reason: string): Promise<void> {
  if (!userId) return
  try {
    const saved = await fetchTimers()
    const moved = (() => {
      try {
        return window.localStorage.getItem(MOVED_KEY(userId!)) === '1'
      } catch {
        return true
      }
    })()
    // The first read of an empty list moves the timers this browser kept before web patch 692 (once).
    if (!saved.length && !moved && state.timers.length && !state.loaded) {
      L(`[TIMERS_STORE:119] moving ${state.timers.length} browser timers to the server`)
      for (const timer of state.timers) dirty.add(timer.id)
      try {
        window.localStorage.setItem(MOVED_KEY(userId), '1')
      } catch {
        // A browser without storage has nothing to move again.
      }
      set({ loaded: true, problem: null })
      saveSoon(0)
      return
    }
    try {
      window.localStorage.setItem(MOVED_KEY(userId), '1')
    } catch {
      // Nothing to remember in a browser without storage.
    }
    L(`[TIMERS_STORE:135] read reason=${reason} count=${saved.length}`)
    takeServer(saved)
  } catch (error) {
    set({ problem: error instanceof TimersApiError ? error.message : 'Your timers could not be read.' })
  }
}

/** Sends the marked timers soon (once for many changes). */
function saveSoon(delayMs: number): void {
  if (saveTimer) clearTimeout(saveTimer)
  saveTimer = setTimeout(() => {
    saveTimer = null
    void flushTimers()
  }, delayMs)
}

/**
 * Sends every marked timer now and waits for the answer (the sign-out hook waits for it).
 */
export async function flushTimers(): Promise<void> {
  if (saveTimer) {
    clearTimeout(saveTimer)
    saveTimer = null
  }
  if (saving) {
    await saving
    if (!dirty.size && !removed.size) return
  }
  if (!dirty.size && !removed.size) return
  const byId = new Map(state.timers.map((timer) => [timer.id, timer]))
  const sending = [...dirty].filter((id) => byId.has(id))
  const removing = [...removed]
  const body = { timers: sending.map((id) => timerInput(byId.get(id)!)), removedIds: removing }
  const sent = new Set(sending)
  dirty.clear()
  removed.clear()
  saving = (async () => {
    try {
      const saved = await saveTimers(body)
      for (const timer of saved) if (timer.updatedAt > lastSavedAt) lastSavedAt = timer.updatedAt
      L(`[TIMERS_STORE:174] saved count=${sending.length} removed=${removing.length}`)
      takeServer(saved)
    } catch (error) {
      // Mark them again, unless a newer change already did; a removal stays wanted.
      for (const id of sent) if (state.timers.some((timer) => timer.id === id)) dirty.add(id)
      for (const id of removing) if (!state.timers.some((timer) => timer.id === id)) removed.add(id)
      const retry = !(error instanceof TimersApiError) || error.status === 0 || error.status >= 423
      set({ problem: error instanceof TimersApiError ? error.message : 'Your timers could not be saved.' })
      if (retry) saveSoon(RETRY_MS)
      else {
        // A refusal (the limit, an id clash) is not tried again: the server's list is read so the screen shows it.
        dirty.clear()
        removed.clear()
        void reloadTimers('refused')
      }
    } finally {
      saving = null
    }
  })()
  await saving
}

/** How soon a change is sent. */
export type TimerSaveSpeed = 'now' | 'typing'

/**
 * Changes the list; `change` gets the latest list and the time. Every timer whose value changed, and every id that
 * went away, is sent with the next save.
 */
export function updateTimers(change: (timers: Timer[], now: number) => Timer[], speed: TimerSaveSpeed = 'now'): Timer[] {
  const before = state.timers
  const next = change(before, Date.now())
  const old = new Map(before.map((timer) => [timer.id, timer]))
  for (const timer of next) {
    const was = old.get(timer.id)
    if (was !== timer && JSON.stringify(was) !== JSON.stringify(timer)) dirty.add(timer.id)
    removed.delete(timer.id)
  }
  const nextIds = new Set(next.map((timer) => timer.id))
  for (const timer of before) {
    if (!nextIds.has(timer.id)) {
      dirty.delete(timer.id)
      removed.add(timer.id)
    }
  }
  writeCache(next)
  set({ timers: next })
  if (dirty.size || removed.size) saveSoon(speed === 'typing' ? 1200 : 300)
  return next
}

/** Pauses each running timer that reached the person's limit. */
export function checkAutoPause(now: number): void {
  if (!state.timers.some(isRunning)) return
  const { paused } = applyAutoPause(state.timers, preference, now)
  if (!paused.length) return
  L(`[TIMERS_STORE:224] auto-paused count=${paused.length} reason=${paused.map((timer) => timer.autoPaused?.reason).join(',')}`)
  updateTimers((list) => applyAutoPause(list, preference, now).timers)
}

/** The person's auto-pause choice (from their preferences); checked again at once. */
export function setTimerAutoPause(choice: TimerAutoPausePreference): void {
  preference = choice
  if (state.ready) checkAutoPause(Date.now())
}

/** Before a sign-out: pauses running timers when the person asked for it, and sends what is not saved. */
export async function beforeSignOut(): Promise<void> {
  if (preference.onSignOut && state.timers.some(isRunning)) updateTimers((list, now) => pauseForSignOut(list, now))
  await flushTimers()
}

/** True when one more timer may be started. */
export const canStartTimer = (timers: readonly Timer[]): boolean => timers.length < TIMERS_MAX_OPEN

/**
 * Starts the store for the signed-in person (once per page; a second call for the same person does nothing): reads
 * the browser copy, then the server's list, and follows the change feed and the other tabs of this browser.
 */
export function startTimerStore(forUser: string): void {
  if (userId === forUser) return
  stopWatching?.()
  userId = forUser
  dirty.clear()
  removed.clear()
  lastSavedAt = ''
  state = { ...EMPTY, timers: readCache(), ready: true }
  for (const listener of listeners) listener()
  checkAutoPauseLocal()
  void reloadTimers('load')
  const offFeed = subscribeChanges((news) => {
    if (!newsTouches(news, 'timers')) return
    const theirs = news.everything || news.changes.some((item) => item.area === 'timers' && item.at > lastSavedAt)
    if (theirs) void reloadTimers('change-feed')
  })
  let storageWait: ReturnType<typeof setTimeout> | null = null
  const onStorage = (event: StorageEvent) => {
    if (event.key !== cacheKey(forUser)) return
    if (storageWait) clearTimeout(storageWait)
    // Another tab saved; read the server once its save has had time to land.
    storageWait = setTimeout(() => void reloadTimers('other-tab'), 1500)
  }
  window.addEventListener('storage', onStorage)
  const offSignOut = addBeforeSignOut(beforeSignOut)
  stopWatching = () => {
    offFeed()
    offSignOut()
    window.removeEventListener('storage', onStorage)
  }
}

/** Auto-pause on the browser copy before the server answers (the copy may be days old). */
function checkAutoPauseLocal(): void {
  const { timers, paused } = applyAutoPause(state.timers, preference, Date.now())
  if (paused.length) set({ timers })
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** The page's timers (empty and not ready on the server's draw). */
export function useTimerStore(): TimerStoreState {
  return useSyncExternalStore(subscribe, () => state, () => EMPTY)
}

/** For the tests: forgets everything. */
export function resetTimerStoreForTests(): void {
  stopWatching?.()
  stopWatching = null
  userId = null
  state = EMPTY
  dirty.clear()
  removed.clear()
  lastSavedAt = ''
  preference = DEFAULT_TIMER_AUTO_PAUSE
  if (saveTimer) clearTimeout(saveTimer)
  saveTimer = null
}
