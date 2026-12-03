'use client'
// file: apps/web/features/tasks/components/TaskPrefetch.client.tsx
/**
 * Reads the open tasks once, when the page has nothing else to do, so the Tasks screen shows at once the first time it is
 * opened (web patch 631, the requester, Dec 2, 2026). Draws nothing. A failure is left for the screen to say.
 */

import { useEffect } from 'react'
import { prefetchOpenTasks } from '../useTaskList.client'

/** How long after the page is drawn. */
const WAIT_MS = 2500

export default function TaskPrefetch() {
  useEffect(() => {
    const timer = window.setTimeout(() => void prefetchOpenTasks(), WAIT_MS)
    return () => window.clearTimeout(timer)
  }, [])
  return null
}
