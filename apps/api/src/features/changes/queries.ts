// file: apps/api/src/features/changes/queries.ts
/**
 * The only file of the changes area that talks to D1 (API patch 119): the latest `audit_log` row of each resource and
 * client account since a time, and the asking person's own changes of the resources only they are told about (their
 * timers, API patch 126). Reads only; uses the index `idx_audit_created_at`. Only the resource names that
 * `rules.ts` maps to an area are read, and only rows that succeeded.
 */

/** One resource and client account, with the time of its latest change. */
export interface ChangeRow {
  resource: string
  client_id: string | null
  at: string
}

export interface ChangeQueries {
  /** The latest change of each resource and client since `since` (ISO), newest first, at most `limit` rows. */
  latestSince(since: string, resources: readonly string[], limit: number, own?: { userId: string; resources: readonly string[] } | null): Promise<ChangeRow[]>
}

/** The queries against one database. */
export function createChangeQueries(db: D1Database): ChangeQueries {
  return {
    async latestSince(since, resources, limit, own) {
      const { results } = await db
        .prepare(
          `SELECT resource, client_id, MAX(created_at) AS at
             FROM audit_log
            WHERE created_at >= ?1 AND success = 1
              AND (resource IN (SELECT value FROM json_each(?2))
                OR (actor_user_id = ?4 AND resource IN (SELECT value FROM json_each(?5))))
            GROUP BY resource, client_id
            ORDER BY at DESC
            LIMIT ?3`,
        )
        .bind(since, JSON.stringify(resources), limit, own?.userId ?? '', JSON.stringify(own?.resources ?? []))
        .all<ChangeRow>()
      return results ?? []
    },
  }
}

/** The queries, or null when the database binding is missing. */
export function changeQueriesFor(env: { krhomebase?: D1Database } | undefined): ChangeQueries | null {
  return env?.krhomebase ? createChangeQueries(env.krhomebase) : null
}
