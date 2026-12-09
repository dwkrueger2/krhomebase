// file: apps/web/features/communications/freshEntries.ts
/**
 * Puts a fresh first page of WorkStream entries into the list a screen already shows (web patch 692; the requester,
 * Dec 9, 2026: "make sure users are getting up to date data ... I noticed the workstream was not getting updated
 * without a refresh"). The change feed (`features/changes`) says another person saved an entry; the screen reads its
 * first page again quietly and calls `mergeFreshEntries`.
 *
 * - An entry on the fresh page replaces the one shown (a new comment count, another note, its tasks), unless it is in
 *   `keep` (open in place with unsaved work), which stays as it is.
 * - An entry the fresh page does not hold any more, but which sat among the entries it covers, was deleted or moved
 *   away: it leaves, unless it is kept.
 * - Older entries (loaded with "Load older entries", below the fresh page) stay.
 * - Nothing changed: the same list comes back, so nothing is drawn again.
 *
 * Pure: no React, no API.
 */

/** Anything with a WSID. */
export interface HasWsid {
  wsid: string
}

/**
 * The list after a quiet read.
 *
 * @param current - The entries shown, newest first.
 * @param fresh - The first page just read, newest first.
 * @param keep - WSIDs not to touch (open in place with a change).
 * @param freshIsAll - The fresh page is the whole list (no older page exists), so anything not on it is gone.
 * @param same - Whether two versions of an entry are the same (by default their JSON).
 */
export function mergeFreshEntries<T extends HasWsid>(
  current: readonly T[],
  fresh: readonly T[],
  keep: ReadonlySet<string> = new Set(),
  freshIsAll = false,
  same: (left: T, right: T) => boolean = (left, right) => JSON.stringify(left) === JSON.stringify(right),
): T[] {
  const shown = new Map(current.map((entry, index) => [entry.wsid, { entry, index }]))
  const freshIds = new Set(fresh.map((entry) => entry.wsid))
  // The fresh page covers the shown entries down to the last one it holds.
  let covered = -1
  for (const entry of fresh) covered = Math.max(covered, shown.get(entry.wsid)?.index ?? -1)
  if (freshIsAll) covered = current.length - 1
  // No overlap at all (more than a page of new entries): the fresh page goes on top of what is shown.
  const top = fresh.map((entry) => {
    const before = shown.get(entry.wsid)?.entry
    return before && (keep.has(entry.wsid) || same(before, entry)) ? before : entry
  })
  const keptGone = current.filter((entry, index) => index <= covered && !freshIds.has(entry.wsid) && keep.has(entry.wsid))
  const older = current.filter((entry, index) => index > covered && !freshIds.has(entry.wsid))
  const next = [...top, ...keptGone, ...older]
  return next.length === current.length && next.every((entry, index) => entry === current[index]) ? (current as T[]) : next
}
