'use client'
// file: apps/web/features/communications/useCommunicationsFeed.client.ts
/**
 * Loads the WorkStream entries the Communications thread shows: one owner's entries (a client, optionally one matter,
 * or a lead) or the firm feed when no owner is given, newest first, 50 at a time, with "load older" paging.
 *
 * New in this repository; it replaces the load effect of the old `CommunicationsPanel.client.tsx`. The old panel made
 * seven requests per load (one per activity type), merged them and sorted oldest first, with no limit. The API now
 * returns every type in one reply, newest first, in pages (the requester's decision D10), so this hook keeps the
 * `nextCursor` and appends older pages. A chosen activity type is sent to the API (`subgroup`), so the filter is
 * correct beyond the first page. A reply that arrives after the person changed the owner or the filter is ignored.
 *
 * Fresh data (web patch 692; the requester, Dec 9, 2026: "I noticed the workstream was not getting updated without a
 * refresh"): when the change feed says a WorkStream entry or a task was saved (`workstream` news for this list's client,
 * or for any client in the firm feed), the first page is read again quietly and merged in (`mergeFreshEntries`): no
 * spinner, the entry open in place with a change (`keepWsid`) untouched, older pages kept. One request per piece of
 * news, at most every 30 seconds, and none while the tab is hidden (the feed does not ask then). The LeadStream
 * (`owner=leadstream`, web patch 724) is read again on `leads` news too: a proposal sent or answered changes its list.
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import { subscribeChanges } from '@/features/changes/changeFeed.client'
import { withTaskChange } from '@/features/tasks/entryTasks'
import { onTaskChanged } from '@/features/tasks/taskChanges'
import { L } from '@/lib/KRUtilities'
import { fetchWorkstream, WorkstreamApiError } from './api.client'
import { mergeFreshEntries } from './freshEntries'
import { subscribeWorkstreamEntries } from './workstreamEntryNews.client'
import type { WorkstreamFilterQuery } from './workstreamFilters'
import { communicationEntryFromActivity, type CommunicationEntry, type CommunicationUser, type WorkstreamCommunicationActivityType } from './communicationTypes'

/** Entries per page (D10). */
export const COMMUNICATIONS_PAGE_SIZE = 50

/** Which entries to load. With neither `clientId` nor `leadId` the firm feed is loaded. */
export interface CommunicationsFeedRequest {
  clientId?: string | null
  leadId?: string | null
  matterId?: string | null
  /** The types to show; empty means every type (Nov 13, 2026: several at once). */
  subgroups?: readonly WorkstreamCommunicationActivityType[]
  /** More filters, as the API takes them (web patch 633). */
  more?: WorkstreamFilterQuery
  currentUser: CommunicationUser
  /** The entry open in place with an unsaved change: a quiet reload leaves it as it is (web patch 692). */
  keepWsid?: string | null
}

export interface CommunicationsFeedState {
  /** Newest first. */
  entries: CommunicationEntry[]
  /** More entries exist on the server (the API's `nextCursor` is set). */
  hasOlder: boolean
  loading: boolean
  loadingOlder: boolean
  /** A plain sentence when the last load failed, else null. */
  error: string | null
  /** Counts finished first-page loads, so the panel can react once per load (it selects the newest entry). */
  loadCount: number
  loadOlder: () => void
  /** Puts newly saved entries at the top. */
  prepend: (entries: readonly CommunicationEntry[]) => void
  /** Puts a changed entry in place, or takes it out (`stillBelongs` false). */
  replace: (entry: CommunicationEntry, stillBelongs: boolean) => void
}

function failureSentence(error: unknown): string {
  return error instanceof WorkstreamApiError ? error.message : 'WorkStream cannot be read right now. Try again in a moment.'
}

/**
 * Loads the first page whenever the owner or the type changes, and the next page on `loadOlder`.
 *
 * @returns The entries, the paging state and the two actions; see `CommunicationsFeedState`.
 */
export function useCommunicationsFeed(request: CommunicationsFeedRequest): CommunicationsFeedState {
  const { clientId = null, currentUser, leadId = null, matterId = null } = request
  const subgroups = (request.subgroups ?? []).join(',') || null
  const [entries, setEntries] = useState<CommunicationEntry[]>([])
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadingOlder, setLoadingOlder] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [loadCount, setLoadCount] = useState(0)
  const moreKey = JSON.stringify(request.more ?? {})
  const moreRef = useRef(request.more)
  moreRef.current = request.more
  const requestKey = [clientId, leadId, matterId, subgroups, moreKey].join('|')
  const activeKeyRef = useRef(requestKey)
  const userRef = useRef(currentUser)
  userRef.current = currentUser
  const keepRef = useRef(request.keepWsid ?? null)
  keepRef.current = request.keepWsid ?? null
  const quietRef = useRef({ loading: true, hasOlder: false })

  useEffect(() => {
    activeKeyRef.current = requestKey
    let cancelled = false
    setLoading(true)
    setLoadingOlder(false)
    setError(null)
    setEntries([])
    setNextCursor(null)
    L(`[COMMUNICATIONS_FEED:69] load start owner=${clientId ? 'client' : leadId ? 'lead' : 'feed'} subgroups=${subgroups ?? 'all'}`)
    fetchWorkstream({ clientId, leadId, matterId, subgroups, ...moreRef.current, limit: COMMUNICATIONS_PAGE_SIZE })
      .then((data) => {
        if (cancelled) return
        setEntries(data.activities.map((activity) => communicationEntryFromActivity(activity, userRef.current)))
        setNextCursor(data.nextCursor)
        L(`[COMMUNICATIONS_FEED:75] load done count=${data.activities.length} more=${data.nextCursor ? 'yes' : 'no'}`)
      })
      .catch((caught: unknown) => {
        if (cancelled) return
        setError(failureSentence(caught))
        L(`[COMMUNICATIONS_FEED:80] load failed code=${caught instanceof WorkstreamApiError ? caught.code : 'unknown'}`)
      })
      .finally(() => {
        if (cancelled) return
        setLoading(false)
        setLoadCount((count) => count + 1)
      })
    return () => { cancelled = true }
  }, [clientId, leadId, matterId, requestKey, subgroups])

  const loadOlder = useCallback(() => {
    if (!nextCursor || loadingOlder) return
    const keyAtStart = activeKeyRef.current
    setLoadingOlder(true)
    fetchWorkstream({ clientId, leadId, matterId, subgroups, ...moreRef.current, limit: COMMUNICATIONS_PAGE_SIZE, cursor: nextCursor })
      .then((data) => {
        if (activeKeyRef.current !== keyAtStart) return
        setEntries((current) => {
          const known = new Set(current.map((entry) => entry.wsid))
          return [...current, ...data.activities.filter((activity) => !known.has(activity.wsid)).map((activity) => communicationEntryFromActivity(activity, userRef.current))]
        })
        setNextCursor(data.nextCursor)
      })
      .catch((caught: unknown) => {
        if (activeKeyRef.current !== keyAtStart) return
        setError(failureSentence(caught))
        L(`[COMMUNICATIONS_FEED:104] older page failed code=${caught instanceof WorkstreamApiError ? caught.code : 'unknown'}`)
      })
      .finally(() => {
        if (activeKeyRef.current === keyAtStart) setLoadingOlder(false)
      })
  }, [clientId, leadId, loadingOlder, matterId, nextCursor, subgroups])

  quietRef.current = { loading: loading || loadingOlder, hasOlder: Boolean(nextCursor) }

  // Web patch 692: another person's WorkStream entry or task, read again quietly (see the file comment).
  useEffect(
    () =>
      subscribeChanges((news) => {
        const touches = news.everything || news.changes.some((change) => change.area === 'workstream' && (!clientId || !change.clientId || change.clientId === clientId)) || (moreRef.current?.owner === 'leadstream' && news.changes.some((change) => change.area === 'leads'))
        if (!touches || quietRef.current.loading) return
        const keyAtStart = activeKeyRef.current
        fetchWorkstream({ clientId, leadId, matterId, subgroups, ...moreRef.current, limit: COMMUNICATIONS_PAGE_SIZE })
          .then((data) => {
            if (activeKeyRef.current !== keyAtStart) return
            const fresh = data.activities.map((activity) => communicationEntryFromActivity(activity, userRef.current))
            const keep = new Set(keepRef.current ? [keepRef.current] : [])
            setEntries((current) => mergeFreshEntries(current, fresh, keep, !data.nextCursor && !quietRef.current.hasOlder, (left, right) => JSON.stringify(left.activity) === JSON.stringify(right.activity)))
            L(`[COMMUNICATIONS_FEED:quiet] reloaded count=${data.activities.length}`)
          })
          .catch((caught: unknown) => L(`[COMMUNICATIONS_FEED:quiet] quiet reload failed code=${caught instanceof WorkstreamApiError ? caught.code : 'unknown'}`))
      }),
    [clientId, leadId, matterId, subgroups],
  )

  const prepend = useCallback((added: readonly CommunicationEntry[]) => {
    setEntries((current) => {
      const addedIds = new Set(added.map((entry) => entry.wsid))
      return [...added, ...current.filter((entry) => !addedIds.has(entry.wsid))]
    })
  }, [])

  /** Puts a changed entry in place (a reassignment, D16), or removes it when it no longer belongs to this list. */
  const replace = useCallback((entry: CommunicationEntry, stillBelongs: boolean) => {
    setEntries((current) => (stillBelongs ? current.map((row) => (row.wsid === entry.wsid ? entry : row)) : current.filter((row) => row.wsid !== entry.wsid)))
  }, [])

  // A task saved anywhere in this window shows under its entry (web patch 630).
  useEffect(
    () =>
      onTaskChanged((task) =>
        setEntries((current) =>
          current.map((entry) => {
            const changed = entry.activity ? withTaskChange(entry.activity, task) : undefined
            return changed && changed !== entry.activity ? communicationEntryFromActivity(changed, currentUser) : entry
          }),
        ),
      ),
    [currentUser],
  )

  // An entry read again on this page (web patch 697: a billing entry saved from it) is put in place; nothing is added.
  useEffect(
    () =>
      subscribeWorkstreamEntries((activity) =>
        setEntries((current) => (current.some((entry) => entry.wsid === activity.wsid) ? current.map((entry) => (entry.wsid === activity.wsid ? communicationEntryFromActivity(activity, currentUser) : entry)) : current)),
      ),
    [currentUser],
  )

  return { entries, hasOlder: Boolean(nextCursor), loading, loadingOlder, error, loadCount, loadOlder, prepend, replace }
}
