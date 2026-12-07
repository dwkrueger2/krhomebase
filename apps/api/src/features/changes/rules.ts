// file: apps/api/src/features/changes/rules.ts
/**
 * What other people changed, by area (API patch 119; shapes and the reason in `packages/contracts/src/changes.ts`).
 *
 * Every write of the API puts an `audit_log` row in the same batch (`auditStatement`), so the audit rows since the
 * browser's last question say what may be stale. Which resource makes which area stale:
 *
 * | Resource | Areas |
 * |---|---|
 * | `contacts`, `contact-maintenance`, `users` | contacts |
 * | `clients` (account people) | contacts, and that client's billing |
 * | `matters` | contacts (each contact carries its client's matters), and that client's billing (Bill to) |
 * | `leads` | leads, and contacts (a lead may make a person) |
 * | `billing` (time, invoices, payments, trust, documents, pay links) | that client's billing |
 *
 * Writes made outside the API (the crud Worker's sign-in) leave no row here; the contact list's own delta read every
 * five minutes still finds them.
 */

import { CHANGE_AREAS, CHANGES_LIMIT, CHANGES_MAX_REACH_MS, CHANGES_OVERLAP_MS, type ChangeArea, type ChangeItem, type ChangesData } from '@krhomebase/contracts'
import type { ChangeQueries, ChangeRow } from './queries.ts'

/** The areas each audited resource makes stale (the table above). */
export const RESOURCE_AREAS: Readonly<Record<string, readonly ChangeArea[]>> = {
  contacts: ['contacts'],
  'contact-maintenance': ['contacts'],
  users: ['contacts'],
  clients: ['contacts', 'billing'],
  matters: ['contacts', 'billing'],
  leads: ['leads', 'contacts'],
  billing: ['billing'],
}

/** The rows as areas: one item per area and client account (billing only with a client), the latest time kept. */
export function changesFromRows(rows: readonly ChangeRow[]): ChangeItem[] {
  const items = new Map<string, ChangeItem>()
  for (const row of rows) {
    for (const area of RESOURCE_AREAS[row.resource] ?? []) {
      if (!CHANGE_AREAS.includes(area)) continue
      const clientId = area === 'billing' ? row.client_id : null
      if (area === 'billing' && !clientId) continue
      const key = `${area}|${clientId ?? ''}`
      const known = items.get(key)
      if (!known || row.at > known.at) items.set(key, { area, clientId, at: row.at })
    }
  }
  return [...items.values()].sort((left, right) => (left.at < right.at ? 1 : left.at > right.at ? -1 : 0))
}

/**
 * Answers one question. No `since`: only `now`. A `since` that is not a time, or older than the reach, answers `more`
 * (reload what is open) without reading. Otherwise the changes since a little before `since` (the overlap).
 */
export async function readChanges(queries: ChangeQueries, since: string | undefined, now: Date = new Date()): Promise<ChangesData> {
  const nowText = now.toISOString()
  if (!since) return { now: nowText, changes: [], more: false }
  const sinceTime = Date.parse(since)
  if (!Number.isFinite(sinceTime) || now.getTime() - sinceTime > CHANGES_MAX_REACH_MS) return { now: nowText, changes: [], more: true }
  const from = new Date(Math.min(sinceTime, now.getTime()) - CHANGES_OVERLAP_MS).toISOString()
  const rows = await queries.latestSince(from, Object.keys(RESOURCE_AREAS), CHANGES_LIMIT + 1)
  const more = rows.length > CHANGES_LIMIT
  return { now: nowText, changes: changesFromRows(more ? rows.slice(0, CHANGES_LIMIT) : rows), more }
}
