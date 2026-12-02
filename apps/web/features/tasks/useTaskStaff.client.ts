'use client'
// file: apps/web/features/tasks/useTaskStaff.client.ts
/**
 * The active staff for a task's people and supervisor (web patch 629): read once, when they are first wanted. A failed
 * read is tried again the next time.
 */

import type { WorkstreamAssignee } from '@krhomebase/contracts'
import { useCallback, useRef, useState } from 'react'
import { fetchWorkstreamAssignees } from '@/features/communications/api.client'
import { L } from '@/lib/KRUtilities'

const NONE: readonly WorkstreamAssignee[] = []

/**
 * @param initial - The staff when the caller has them already (tests).
 * @returns The staff (empty until read), `want` to read them, and whether the read failed.
 */
export function useTaskStaff(initial?: readonly WorkstreamAssignee[]): { staff: readonly WorkstreamAssignee[]; failed: boolean; want: () => void } {
  const [staff, setStaff] = useState<readonly WorkstreamAssignee[]>(initial ?? NONE)
  const [failed, setFailed] = useState(false)
  const asked = useRef(Boolean(initial))
  const want = useCallback((): void => {
    if (asked.current) return
    asked.current = true
    setFailed(false)
    fetchWorkstreamAssignees()
      .then((data) => setStaff(data.users))
      .catch((caught: unknown) => {
        L(`[TASK_STAFF:30] staff failed error=${caught instanceof Error ? caught.message.slice(0, 80) : 'unknown'}`)
        asked.current = false
        setFailed(true)
      })
  }, [])
  return { staff, failed, want }
}
