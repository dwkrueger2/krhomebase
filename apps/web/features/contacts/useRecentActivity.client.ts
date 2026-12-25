'use client'
// file: apps/web/features/contacts/useRecentActivity.client.ts
/**
 * The client accounts' newest WorkStream entries for Clients & Contacts, Recent activity (web patch 724, API patch 155):
 * one per account, read page after page, and read again quietly when another person changes an entry.
 */

import { useEffect, useRef, useState } from 'react'
import type { WorkstreamActivity } from '@krhomebase/contracts'
import { newsTouches, subscribeChanges } from '@/features/changes/changeFeed.client'
import { fetchWorkstream, WorkstreamApiError } from '@/features/communications/api.client'
import { L } from '@/lib/KRUtilities'

const PAGE_SIZE = 100
/** Pages read for one list: a thousand accounts, more than are ever active at once. */
const MAX_PAGES = 10

async function fetchLatest(since: string, enteredByUserId: string | null): Promise<WorkstreamActivity[]> {
  const found: WorkstreamActivity[] = []
  let cursor: string | null = null
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const data: Awaited<ReturnType<typeof fetchWorkstream>> = await fetchWorkstream({ owner: 'client', latest: 'true', from: since, enteredByUserId, cursor, limit: PAGE_SIZE })
    found.push(...data.activities)
    cursor = data.nextCursor
    if (!cursor) break
  }
  return found
}

export interface RecentActivityState {
  activities: WorkstreamActivity[]
  loading: boolean
  error: string
}

/**
 * @param since - The window's first moment (ISO).
 * @param enteredByUserId - Only entries this user recorded; null for everyone's.
 */
export function useRecentActivity(since: string, enteredByUserId: string | null): RecentActivityState {
  const [state, setState] = useState<RecentActivityState>({ activities: [], loading: true, error: '' })
  // Counts the reads, so an answer that arrives after a newer question is dropped.
  const readRef = useRef(0)

  useEffect(() => {
    const read = (quiet: boolean): void => {
      const mine = ++readRef.current
      if (!quiet) setState((current) => ({ ...current, loading: true, error: '' }))
      fetchLatest(since, enteredByUserId)
        .then((activities) => {
          if (readRef.current === mine) setState({ activities, loading: false, error: '' })
        })
        .catch((caught: unknown) => {
          L(`[CONTACTS_RECENT:58] read failed quiet=${quiet} code=${caught instanceof WorkstreamApiError ? caught.code : 'unknown'}`)
          if (readRef.current !== mine) return
          const error = caught instanceof WorkstreamApiError ? caught.message : 'WorkStream activity could not be read.'
          // A quiet read that fails keeps what is shown; a first or changed question must not show the older answer.
          setState((current) => (quiet ? { ...current, loading: false } : { activities: [], loading: false, error }))
        })
    }
    read(false)
    const stop = subscribeChanges((news) => {
      if (newsTouches(news, 'workstream')) read(true)
    })
    return () => {
      readRef.current += 1
      stop()
    }
  }, [enteredByUserId, since])

  return state
}
