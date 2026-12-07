'use client'
// file: apps/web/features/changes/ChangeFeedHost.client.tsx
/**
 * Keeps open screens current when other people save (web patch 676; API patch 119; the requester, Dec 7, 2026: "the
 * dataset should be pushing a reload so that open Contacts, Leads, and Billing does not have stale data. The reload
 * should happen behind the scenes and not disrupt the user."). Draws nothing. Placed once by `app/page.tsx` (overlays,
 * staff only), inside the data store.
 *
 *  - Starts the feed (`startChangeFeed`: a small question every 30 seconds while the tab is shown).
 *  - **Contacts:** a change reads the contact list's changes quietly (`refreshQuiet`); the list, the open contact,
 *    the search and the billing client list follow. An open editor keeps its draft (it holds its own copy).
 *  - **Billing:** each changed client open on screen is read again quietly (`reloadBillingQuietly`). While the person
 *    has unsaved work anywhere (`hasUnsavedWork`, the record behind "Leave without saving?"), the reload waits and is
 *    tried every 5 seconds, so no dialog is redrawn under them.
 *  - **Leads:** `LeadsPanel` listens itself (it holds its own list).
 */

import { useEffect } from 'react'
import { hasUnsavedWork } from '@/components/ui/unsavedChanges.client'
import { reloadBillingQuietly } from '@/features/billing/api.client'
import { useOptionalDataStore } from '@/features/contacts/DataStoreProvider.client'
import { startChangeFeed, subscribeChanges } from './changeFeed.client'

/** How often a waiting billing reload looks again for unsaved work. */
const WAITING_CHECK_MS = 5000

/** See the file comment. */
export default function ChangeFeedHost() {
  const store = useOptionalDataStore()
  const refreshQuiet = store?.refreshQuiet

  useEffect(() => {
    // Billing clients waiting for the person's unsaved work to be saved or left ('all' after `more`).
    let waiting: Set<string> | 'all' = new Set<string>()
    let timer: number | null = null

    const flush = (): void => {
      timer = null
      if (waiting !== 'all' && !waiting.size) return
      if (hasUnsavedWork()) {
        timer = window.setTimeout(flush, WAITING_CHECK_MS)
        return
      }
      const ids = waiting === 'all' ? 'all' : [...waiting]
      waiting = new Set<string>()
      void reloadBillingQuietly(ids)
    }

    const unsubscribe = subscribeChanges((news) => {
      if (news.everything || news.changes.some((change) => change.area === 'contacts')) void refreshQuiet?.()
      if (news.everything) waiting = 'all'
      else if (waiting !== 'all') for (const change of news.changes) if (change.area === 'billing' && change.clientId) waiting.add(change.clientId)
      if (timer === null) flush()
    })
    const stop = startChangeFeed()
    return () => {
      unsubscribe()
      stop()
      if (timer !== null) window.clearTimeout(timer)
    }
  }, [refreshQuiet])

  return null
}
