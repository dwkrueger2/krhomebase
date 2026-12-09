// file: packages/contracts/src/changes.ts
/**
 * What other people changed (API patch 119, web patch 676; the requester, Dec 7, 2026: "If other users change the
 * data, then the dataset should be pushing a reload so that open Contacts, Leads, and Billing does not have stale data.
 * The reload should happen behind the scenes and not disrupt the user.").
 *
 * Cloudflare Workers here have no push to the browser, so the browser asks, about twice a minute while its tab is
 * shown, `GET /v1/changes?since=<the last answer's now>`. The answer is read from `audit_log` (every write of the API is
 * audited in the same batch as the change), so it costs one indexed query and names only areas and client accounts,
 * never what changed. The browser then reloads only what is open, quietly, and never a form with unsaved work.
 */

import { z } from 'zod'

/**
 * The parts of KR Homebase a change can make stale. `timers` (API patch 126) is the asking person's own timers, saved
 * on another device or tab; nobody is told of another person's. `workstream` (with the entry's client when it has one),
 * `tasks` and `users` (API patch 126; the requester, Dec 9, 2026: "I noticed the workstream was not getting updated
 * without a refresh") let an open WorkStream, Tasks list or Users page read itself again quietly.
 *
 * A browser drops an area it does not know before reading the answer (`knownChanges`), so a new area never breaks an
 * older page from here on.
 */
export const CHANGE_AREAS = ['contacts', 'leads', 'billing', 'timers', 'workstream', 'tasks', 'users'] as const
export type ChangeArea = (typeof CHANGE_AREAS)[number]

/** How far back one question may reach; older, the answer says `more` and the browser reloads everything open. */
export const CHANGES_MAX_REACH_MS = 60 * 60 * 1000

/** Changes a little older than `since` are answered again (a save in flight when the last answer was made). */
export const CHANGES_OVERLAP_MS = 10_000

/** At most this many changes in one answer; more, and `more` is true. */
export const CHANGES_LIMIT = 200

export const ChangesQuery = z.object({
  since: z.string().trim().max(40).optional().describe("The `now` of the last answer. Left out (the first question): no changes, only `now`."),
})
export type ChangesQuery = z.infer<typeof ChangesQuery>

export const ChangeItem = z.object({
  area: z.enum(CHANGE_AREAS).describe('What is stale: the contact list, the leads, one client\'s billing, the asking person\'s own timers, the WorkStream (one client\'s, or entries without a client), the tasks, or the users.'),
  clientId: z.string().nullable().describe('The client account the change was about, when the write named one (billing always does; WorkStream when the entry has a client).'),
  at: z.string().describe('The time of the latest such change (ISO). The browser ignores one it has already acted on.'),
})
export type ChangeItem = z.infer<typeof ChangeItem>

export const ChangesData = z.object({
  now: z.string().describe('Send this as `since` next time.'),
  changes: z.array(ChangeItem).describe('Newest first; one item per area and client account.'),
  more: z.boolean().describe('Too many changes, or `since` too old: reload everything that is open.'),
})
export type ChangesData = z.infer<typeof ChangesData>

/**
 * An answer's changes with every area this browser does not know taken out, so an API that adds an area never makes an
 * older page refuse the whole answer. Anything that is not a change list is returned as it is (the schema then refuses).
 */
export function knownChanges(answer: unknown): unknown {
  if (!answer || typeof answer !== 'object') return answer
  const data = (answer as { data?: unknown }).data
  if (!data || typeof data !== 'object' || !Array.isArray((data as { changes?: unknown }).changes)) return answer
  const known = new Set<string>(CHANGE_AREAS)
  const changes = ((data as { changes: unknown[] }).changes).filter((change) => known.has(String((change as { area?: unknown } | null)?.area)))
  return { ...answer, data: { ...data, changes } }
}
