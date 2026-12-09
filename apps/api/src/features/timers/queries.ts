// file: apps/api/src/features/timers/queries.ts
/**
 * The only file of the timers area that talks to D1 (`test/databaseAccess.test.ts` checks this). It reads and writes
 * `user_timer` (one row per open timer of one person; migration
 * `docs/Schema_9.0/migrations/Migration_Patch149_12_09_user_timer.sql`) and maps its snake_case columns to camelCase.
 *
 * A save is one `db.batch`: the upsert of each changed timer and the delete of each removed one, every statement
 * limited to the signed-in person's rows (`user_id`), with one `audit_log` row for the save. The audit row names how
 * many timers were saved and removed, never a note.
 *
 * A missing table (the migration not applied) or an unreachable database throws `TimersUnavailableError`; the routes
 * answer 503 `TIMERS_UNAVAILABLE`.
 */

import type { TimerInput, UserTimer } from '@krhomebase/contracts'
import { auditStatement, type AuditEntry } from '../../platform/queries.ts'

/** Thrown when `user_timer` cannot be read or written. */
export class TimersUnavailableError extends Error {
  constructor(cause: unknown) {
    super(`TIMERS_UNAVAILABLE: ${cause instanceof Error ? cause.message : String(cause)}`)
    this.name = 'TimersUnavailableError'
  }
}

interface TimerRow {
  id: string
  client_id: string | null
  matter_id: string | null
  matter_number: string | null
  run_mode: string
  saved_ms: number
  started_at_ms: number | null
  touched_at_ms: number
  note_html: string
  auto_paused_reason: string | null
  auto_paused_at_ms: number | null
  workstream_wsid: string | null
  time_entry_id: string | null
  created_at: string
  updated_at: string
}

const COLUMNS = `id, client_id, matter_id, matter_number, run_mode, saved_ms, started_at_ms, touched_at_ms, note_html,
  auto_paused_reason, auto_paused_at_ms, workstream_wsid, time_entry_id, created_at, updated_at`

/** A row as the wire shape. */
function timerFromRow(row: TimerRow): UserTimer {
  const reason = row.auto_paused_reason
  return {
    id: row.id,
    clientId: row.client_id,
    matterId: row.matter_id,
    matterNumber: row.matter_number,
    mode: row.run_mode === 'together' ? 'together' : 'stop-others',
    savedMs: Math.max(0, Number(row.saved_ms) || 0),
    startedAt: row.started_at_ms === null ? null : Number(row.started_at_ms),
    touchedAt: Number(row.touched_at_ms) || 0,
    noteHtml: row.note_html ?? '',
    autoPaused: (reason === 'hours' || reason === 'clock' || reason === 'sign-out') && row.auto_paused_at_ms !== null ? { reason, at: Number(row.auto_paused_at_ms) } : null,
    workstreamWsid: row.workstream_wsid,
    timeEntryId: row.time_entry_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export interface TimerQueries {
  /** The person's open timers, the one touched last first. */
  list(userId: string): Promise<UserTimer[]>
  /** The ids of the person's timers (to count them, and to know which are new). */
  ids(userId: string): Promise<string[]>
  /** The ids among `ids` that belong to someone else (a clash of a browser-made id). */
  othersIds(userId: string, ids: readonly string[]): Promise<string[]>
  /** Saves and removes in one batch, with the audit row. */
  save(userId: string, timers: readonly TimerInput[], removedIds: readonly string[], audit: AuditEntry, now: string): Promise<void>
}

/** The queries against one database. */
export function createTimerQueries(db: D1Database): TimerQueries {
  return {
    async list(userId) {
      try {
        const { results } = await db
          .prepare(`SELECT ${COLUMNS} FROM user_timer WHERE user_id = ?1 ORDER BY touched_at_ms DESC, id`)
          .bind(userId)
          .all<TimerRow>()
        return (results ?? []).map(timerFromRow)
      } catch (error) {
        throw new TimersUnavailableError(error)
      }
    },

    async ids(userId) {
      try {
        const { results } = await db.prepare('SELECT id FROM user_timer WHERE user_id = ?1').bind(userId).all<{ id: string }>()
        return (results ?? []).map((row) => row.id)
      } catch (error) {
        throw new TimersUnavailableError(error)
      }
    },

    async othersIds(userId, ids) {
      if (!ids.length) return []
      try {
        const { results } = await db
          .prepare('SELECT id FROM user_timer WHERE user_id <> ?1 AND id IN (SELECT value FROM json_each(?2))')
          .bind(userId, JSON.stringify(ids))
          .all<{ id: string }>()
        return (results ?? []).map((row) => row.id)
      } catch (error) {
        throw new TimersUnavailableError(error)
      }
    },

    async save(userId, timers, removedIds, audit, now) {
      const statements = [
        ...timers.map((timer) =>
          db
            .prepare(
              `INSERT INTO user_timer (id, user_id, client_id, matter_id, matter_number, run_mode, saved_ms, started_at_ms, touched_at_ms,
                 note_html, auto_paused_reason, auto_paused_at_ms, workstream_wsid, time_entry_id, created_at, updated_at)
               VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?15)
               ON CONFLICT (id) DO UPDATE SET client_id = excluded.client_id, matter_id = excluded.matter_id,
                 matter_number = excluded.matter_number, run_mode = excluded.run_mode, saved_ms = excluded.saved_ms,
                 started_at_ms = excluded.started_at_ms, touched_at_ms = excluded.touched_at_ms, note_html = excluded.note_html,
                 auto_paused_reason = excluded.auto_paused_reason, auto_paused_at_ms = excluded.auto_paused_at_ms,
                 workstream_wsid = excluded.workstream_wsid, time_entry_id = excluded.time_entry_id, updated_at = excluded.updated_at
               WHERE user_timer.user_id = excluded.user_id`,
            )
            .bind(
              timer.id,
              userId,
              timer.clientId,
              timer.matterId,
              timer.matterNumber,
              timer.mode,
              timer.savedMs,
              timer.startedAt,
              timer.touchedAt,
              timer.noteHtml,
              timer.autoPaused?.reason ?? null,
              timer.autoPaused?.at ?? null,
              timer.workstreamWsid,
              timer.timeEntryId,
              now,
            ),
        ),
        ...(removedIds.length
          ? [db.prepare('DELETE FROM user_timer WHERE user_id = ?1 AND id IN (SELECT value FROM json_each(?2))').bind(userId, JSON.stringify(removedIds))]
          : []),
        auditStatement(db, audit),
      ]
      try {
        await db.batch(statements)
      } catch (error) {
        throw new TimersUnavailableError(error)
      }
    },
  }
}

/** The queries, or null when the database binding is missing. */
export function timerQueriesFor(env: { krhomebase?: D1Database } | undefined): TimerQueries | null {
  return env?.krhomebase ? createTimerQueries(env.krhomebase) : null
}
