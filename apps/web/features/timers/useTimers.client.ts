'use client'
// file: apps/web/features/timers/useTimers.client.ts
/**
 * The signed-in person's timers, kept in this browser (`localStorage`, one entry per person; FB-0018, web patch 613).
 * Each change reads the stored list first, so two open tabs do not overwrite each other, and a change in another tab
 * shows here. `now` moves once a second while a timer runs. Storage that cannot be used (a private window) leaves the
 * timers on this page only.
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import { L } from '@/lib/KRUtilities'
import { isRunning, readTimers, type Timer } from './timers'

const keyFor = (userId: string) => `kr-homebase.timers.${userId}`

function load(userId: string): Timer[] | null {
  try {
    return readTimers(window.localStorage.getItem(keyFor(userId)))
  } catch {
    return null
  }
}

export interface TimersState {
  timers: Timer[]
  now: number
  /** Changes the list; `change` gets the latest list and the time. */
  update: (change: (timers: Timer[], now: number) => Timer[]) => void
}

export function useTimers(userId: string): TimersState {
  const [timers, setTimers] = useState<Timer[]>([])
  const [now, setNow] = useState(0)
  // The list on this page, for a browser that refuses storage.
  const latest = useRef<Timer[]>([])
  latest.current = timers

  // Read after the first draw (the server has no storage), and follow changes made in another tab.
  useEffect(() => {
    setNow(Date.now())
    setTimers(load(userId) ?? [])
    const onStorage = (event: StorageEvent) => {
      if (event.key === keyFor(userId)) {
        setNow(Date.now())
        setTimers(readTimers(event.newValue))
      }
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [userId])

  const running = timers.some(isRunning)
  useEffect(() => {
    if (!running) return
    const tick = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(tick)
  }, [running])

  const update = useCallback(
    (change: (timers: Timer[], now: number) => Timer[]) => {
      const at = Date.now()
      setNow(at)
      // Worked out here, not inside setTimers: React may run an updater twice, which would start two timers.
      const next = change(load(userId) ?? latest.current, at)
      latest.current = next
      try {
        window.localStorage.setItem(keyFor(userId), JSON.stringify(next))
      } catch {
        L('[TIMERS:68] the browser refused storage; the timers stay on this page only')
      }
      setTimers(next)
    },
    [userId],
  )

  return { timers, now, update }
}
