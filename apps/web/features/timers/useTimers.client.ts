'use client'
// file: apps/web/features/timers/useTimers.client.ts
/**
 * The signed-in person's timers for one screen (FB-0018, web patch 613; saved on the server with their notes since
 * web patch 692, `timerStore.client.ts`). Starts the page's store for the person, hands it their auto-pause choice
 * (the preference `timerAutoPause`), and moves `now` once a second while a timer runs, checking the auto-pause limit
 * each time.
 */

import { useEffect, useState } from 'react'
import { usePreferences } from '@/features/preferences/PreferencesProvider.client'
import { isRunning, type Timer } from './timers'
import { checkAutoPause, setTimerAutoPause, startTimerStore, type TimerSaveSpeed, type TimerStoreState, updateTimers, useTimerStore } from './timerStore.client'

export interface TimersState extends TimerStoreState {
  now: number
  /** Changes the list; `change` gets the latest list and the time. `typing` waits longer before saving. */
  update: (change: (timers: Timer[], now: number) => Timer[], speed?: TimerSaveSpeed) => void
}

const update = (change: (timers: Timer[], now: number) => Timer[], speed?: TimerSaveSpeed): void => {
  updateTimers(change, speed)
}

export function useTimers(userId: string): TimersState {
  const store = useTimerStore()
  const autoPause = usePreferences().data.preferences.timerAutoPause
  const [now, setNow] = useState(0)

  useEffect(() => {
    // No id (a screen that only shows the timers, such as User Settings): the top bar has started the store.
    if (!userId) return
    startTimerStore(userId)
    setNow(Date.now())
  }, [userId])

  useEffect(() => {
    setTimerAutoPause(autoPause)
  }, [autoPause])

  // A change (here, in another tab or from the server) shows its time at once, not on the next tick.
  useEffect(() => setNow(Date.now()), [store.timers])

  const running = store.timers.some(isRunning)
  useEffect(() => {
    if (!running) return
    const tick = window.setInterval(() => {
      const at = Date.now()
      setNow(at)
      checkAutoPause(at)
    }, 1000)
    return () => window.clearInterval(tick)
  }, [running])

  return { ...store, now: now || store.timers.reduce((latest, timer) => Math.max(latest, timer.touchedAt), 0), update }
}
