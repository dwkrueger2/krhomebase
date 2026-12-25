// file: apps/web/features/contacts/recentActivity.ts
/**
 * Clients & Contacts, Recent activity (web patch 724, docs/30; the requester, Dec 24, 2026): one line per contact, newest
 * first, saying what happened, who recorded it and when. A line is the newest of
 *
 *  - the client account's newest WorkStream entry (the API answers one per account: `latest`), and
 *  - the day the contact was added, or last edited.
 *
 * The contact list does not say who added or edited a contact, so those lines name nobody, and "Mine" leaves them out.
 * Practice accounts are left out, as in the firm feed (docs/19).
 */

import type { WorkstreamActivity } from '@krhomebase/contracts'
import { activityTypesLabel, activityTypesOf } from '@/features/communications/workstreamLedgerRows'
import type { KRContactRecord } from './types'

/** Whose work the list shows. */
export type RecentWhose = 'everyone' | 'mine'

/** The windows offered, in days; the first shown is 30. */
export const RECENT_DAY_CHOICES = [7, 30, 90] as const
export type RecentDays = (typeof RECENT_DAY_CHOICES)[number]

/** One line. Null `contact`: the account has no contact in the browser's list (yet). */
export interface RecentContactRow {
  id: string
  contact: KRContactRecord | null
  displayName: string
  clientId: string | null
  clientNumber: string | null
  /** ISO time. */
  at: string
  /** "Phone call · Task", "Contact added" or "Contact edited". */
  kind: string
  /** The entry's subject; empty for an added or edited contact. */
  what: string
  wsid: string | null
  /** Who recorded the entry; empty when it is not known. */
  who: string
  [key: string]: unknown
}

/** An edit within this long of the adding is part of adding the contact. */
const SAME_SAVE_MS = 120_000

/** A saved time as ISO: the database's own form ("2026-12-01 15:04:05", UTC) or ISO already. Null when it is no time. */
function isoTime(value: string | null | undefined): string | null {
  if (!value) return null
  const time = Date.parse(value.includes('T') ? value : `${value.replace(' ', 'T')}Z`)
  return Number.isNaN(time) ? null : new Date(time).toISOString()
}

/** The first moment of the window: midnight, `days` days ago, where the person is. */
export function recentSince(days: RecentDays, now: Date = new Date()): string {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() - days).toISOString()
}

/** The line for a contact added or edited since `since`; null when neither. */
function contactLine(contact: KRContactRecord, since: string): RecentContactRow | null {
  const added = isoTime(contact.createdAt)
  const edited = isoTime(contact.updatedAt)
  const isEdit = Boolean(edited && (!added || Date.parse(edited) - Date.parse(added) > SAME_SAVE_MS))
  const at = isEdit ? edited : added
  if (!at || at < since) return null
  return { id: contact.id, contact, displayName: contact.displayName, clientId: contact.clientId ?? null, clientNumber: contact.clientNumber ?? null, at, kind: isEdit ? 'Contact edited' : 'Contact added', what: '', wsid: null, who: '' }
}

/**
 * Joins the accounts' newest entries and the contacts' own changes into one line per contact.
 *
 * @param contacts - The browser's contact list.
 * @param activities - The newest entry of each client account in the window.
 * @param options - The window's first moment, and whose work is shown.
 * @returns The lines, newest first.
 */
export function recentContactRows(contacts: readonly KRContactRecord[], activities: readonly WorkstreamActivity[], { since, whose }: { since: string; whose: RecentWhose }): RecentContactRow[] {
  const byAccount = new Map<string, KRContactRecord>()
  for (const contact of contacts) if (contact.clientId && !byAccount.has(contact.clientId)) byAccount.set(contact.clientId, contact)
  const rows = new Map<string, RecentContactRow>()
  if (whose === 'everyone') {
    for (const contact of contacts) {
      const line = contact.clientIsPractice ? null : contactLine(contact, since)
      if (line) rows.set(line.id, line)
    }
  }
  for (const activity of activities) {
    if (!activity.clientId) continue
    const contact = byAccount.get(activity.clientId) ?? null
    const id = contact?.id ?? `account:${activity.clientId}`
    const at = isoTime(activity.activityAt) ?? activity.activityAt
    const known = rows.get(id)
    if (known && known.at > at) continue
    rows.set(id, {
      id,
      contact,
      displayName: contact?.displayName ?? activity.clientDisplayName ?? 'Client account',
      clientId: activity.clientId,
      clientNumber: activity.clientNumber ?? contact?.clientNumber ?? null,
      at,
      kind: activityTypesLabel(activityTypesOf(activity)),
      what: activity.title,
      wsid: activity.wsid,
      who: activity.performedByLabel ?? '',
    })
  }
  return [...rows.values()].sort((left, right) => right.at.localeCompare(left.at))
}
