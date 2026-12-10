// file: apps/web/features/communications/workstreamEntryNews.client.ts
/**
 * A WorkStream entry changed somewhere else on this page (web patch 697, docs/21 stage B): a billing entry was made,
 * changed or deleted from it, so its WIP button changes. The screens that list entries (the Workstream feed, a
 * client's WorkStream tab) put the fresh copy in place; the 30-second change feed would show it too, later.
 *
 * In memory, this page only. Nothing is sent.
 */

import type { WorkstreamActivity } from '@krhomebase/contracts'
import { L } from '@/lib/KRUtilities'
import { fetchWorkstreamEntry } from './api.client'

type Listener = (activity: WorkstreamActivity) => void

const listeners = new Set<Listener>()

/** Tells every listening screen that this entry is now as given. */
export function announceWorkstreamEntry(activity: WorkstreamActivity): void {
  for (const listener of listeners) listener(activity)
}

/** Listens for changed entries; the answer stops listening. */
export function subscribeWorkstreamEntries(listener: Listener): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Reads an entry again and announces it (after a billing entry was saved from it). A failure is only logged. */
export async function refreshWorkstreamEntry(wsid: string): Promise<void> {
  try {
    const { activity } = await fetchWorkstreamEntry(wsid)
    announceWorkstreamEntry(activity)
  } catch (caught) {
    L(`[WORKSTREAM_ENTRY_NEWS:36] entry not read again wsid=${wsid} error=${caught instanceof Error ? caught.message : 'unknown'}`)
  }
}
