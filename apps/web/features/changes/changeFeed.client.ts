// file: apps/web/features/changes/changeFeed.client.ts
/**
 * Other people's changes, for every open screen (web patch 676; API patch 119; the requester, Dec 7, 2026: "If other
 * users change the data, then the dataset should be pushing a reload so that open Contacts, Leads, and Billing does not
 * have stale data. The reload should happen behind the scenes and not disrupt the user.").
 *
 *  - **Asking:** every 30 seconds while the tab is shown, and at once when it is shown again or the window gets focus
 *    (at most once in 10 seconds). Nothing while the tab is hidden. One small request (`fetchChanges`).
 *  - **Telling:** each new change (an area and client it has not acted on at that time) goes to the listeners
 *    (`subscribeChanges`); `more` tells them to reload everything open. A listener decides what is open and whether
 *    the person has unsaved work there.
 *  - One feed per page: `startChangeFeed` is called by `ChangeFeedHost`; a second call shares the first.
 *
 * Pure enough to test: the timers and the browser events are given to `startChangeFeed`'s caller only through
 * `window` and `document`.
 */

import type { ChangeArea, ChangeItem } from '@krhomebase/contracts'
import { L } from '@/lib/KRUtilities'
import { fetchChanges } from './api.client'

/** What the listeners are told after one answer. */
export interface ChangeNews {
  /** The new changes (each area and client once). */
  changes: readonly ChangeItem[]
  /** Reload everything that is open (too many changes, or the tab slept too long). */
  everything: boolean
}

export type ChangeListener = (news: ChangeNews) => void

/** How often the feed asks while the tab is shown. */
export const CHANGE_FEED_INTERVAL_MS = 30_000
/** Asking again on focus or on showing the tab waits at least this long after the last question. */
const CHANGE_FEED_MIN_GAP_MS = 10_000

const listeners = new Set<ChangeListener>()
/** The time of the latest change acted on, by area and client. */
const seen = new Map<string, string>()
let since: string | null = null
let asking = false
let lastAskedAt = 0
let running = 0
let stopFeed: (() => void) | null = null

/** Subscribes to other people's changes; returns the unsubscribe. */
export function subscribeChanges(listener: ChangeListener): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** The changes not acted on yet, and marks them seen. */
export function newChanges(changes: readonly ChangeItem[], acted: Map<string, string> = seen): ChangeItem[] {
  const fresh: ChangeItem[] = []
  for (const change of changes) {
    const key = `${change.area}|${change.clientId ?? ''}`
    const before = acted.get(key)
    if (before && before >= change.at) continue
    acted.set(key, change.at)
    fresh.push(change)
  }
  return fresh
}

/** True when the news names this area (any client), or says to reload everything. */
export function newsTouches(news: ChangeNews, area: ChangeArea): boolean {
  return news.everything || news.changes.some((change) => change.area === area)
}

/** Asks once, and tells the listeners what is new. */
export async function askForChanges(): Promise<void> {
  if (asking) return
  asking = true
  lastAskedAt = Date.now()
  try {
    const answer = await fetchChanges(since)
    if (!answer) return
    const first = since === null
    since = answer.now
    if (first) return
    const changes = newChanges(answer.changes)
    if (!changes.length && !answer.more) return
    L(`[CHANGE_FEED:79] changes=${changes.length} more=${answer.more} areas=${[...new Set(changes.map((change) => change.area))].join(',')}`)
    const news: ChangeNews = { changes, everything: answer.more }
    listeners.forEach((listener) => {
      try {
        listener(news)
      } catch (caught) {
        L(`[CHANGE_FEED:85] listener failed error=${caught instanceof Error ? caught.message : String(caught)}`)
      }
    })
  } finally {
    asking = false
  }
}

/** Starts asking (once per page); returns the stop for this caller. */
export function startChangeFeed(): () => void {
  running += 1
  if (!stopFeed) {
    const askIfShown = (): void => {
      if (document.visibilityState === 'visible') void askForChanges()
    }
    const askIfDue = (): void => {
      if (document.visibilityState === 'visible' && Date.now() - lastAskedAt >= CHANGE_FEED_MIN_GAP_MS) void askForChanges()
    }
    const interval = window.setInterval(askIfShown, CHANGE_FEED_INTERVAL_MS)
    window.addEventListener('focus', askIfDue)
    document.addEventListener('visibilitychange', askIfDue)
    askIfShown()
    stopFeed = () => {
      window.clearInterval(interval)
      window.removeEventListener('focus', askIfDue)
      document.removeEventListener('visibilitychange', askIfDue)
    }
  }
  return () => {
    running -= 1
    if (running <= 0 && stopFeed) {
      stopFeed()
      stopFeed = null
      running = 0
    }
  }
}
