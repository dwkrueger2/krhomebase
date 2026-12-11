// file: apps/api/src/features/note-cleanup/queries.ts
/**
 * The only file of Tidy with AI that talks to D1 (`test/databaseAccess.test.ts`). Fixed SQL, bound values. The pattern
 * is Read with AI's (`features/contact-reading/queries.ts`).
 *
 * - **Settings:** the `lookup` settings row `lk_kr_note_cleanup` (category `kr_note_cleanup`, value `note_cleanup`,
 *   label `Note Cleanup AI`, sort order 42); `description` holds `{ schema, enabled, hourlyLimit }`.
 *   See the lookup table as described in Schema 9.0: docs/Schema_9.0/table_lookup.html (section "How KR Homebase uses this table").
 * - **The hourly limit** counts the person's own `audit_log` rows of action `NOTE_CLEANUP`, except those marked
 *   `failed` (API patch 134: a reply that could not be used does not count).
 */

import { auditStatement, type AuditEntry } from '../../platform/queries.ts'

export const NOTE_CLEANUP_LOOKUP_ID = 'lk_kr_note_cleanup'
const NOTE_CLEANUP_CATEGORY = 'kr_note_cleanup'

/** The audit action each tidy writes (and the hourly limit counts, leaving out failed ones: API patch 134). */
export const NOTE_CLEANUP_ACTION = 'NOTE_CLEANUP'
/** The audit action of the super admin's Tidy test (API patch 134; resource `firm_details`, not counted). */
export const NOTE_CLEANUP_TEST_ACTION = 'NOTE_CLEANUP_TEST'

export class NoteCleanupUnavailableError extends Error {
  constructor(cause: unknown) {
    super(`NOTE_CLEANUP_UNAVAILABLE: ${cause instanceof Error ? cause.message : String(cause)}`)
    this.name = 'NoteCleanupUnavailableError'
  }
}

export interface NoteCleanupQueries {
  /** The settings row's JSON, or null when there is none. */
  settingsRow(): Promise<string | null>
  /** Saves the settings JSON with its audit row (one batch). */
  saveSettings(json: string, now: string, audit: AuditEntry): Promise<void>
  /** How many notes the person had tidied since a time (failed tidies left out). */
  cleanupsSince(userId: string, since: string): Promise<number>
  /** Writes one audit row. */
  audit(entry: AuditEntry): Promise<void>
}

export function createNoteCleanupQueries(db: D1Database): NoteCleanupQueries {
  const guard = async <T,>(work: () => Promise<T>): Promise<T> => {
    try {
      return await work()
    } catch (error) {
      throw new NoteCleanupUnavailableError(error)
    }
  }
  return {
    settingsRow: () =>
      guard(async () => {
        // See the lookup table as described in Schema 9.0: docs/Schema_9.0/table_lookup.html (section "How KR Homebase uses this table").
        const found = await db.prepare('SELECT description FROM lookup WHERE id = ?1 AND category = ?2 AND is_active = 1 LIMIT 1').bind(NOTE_CLEANUP_LOOKUP_ID, NOTE_CLEANUP_CATEGORY).first<{ description: string | null }>()
        return found?.description ?? null
      }),

    saveSettings: (json, now, audit) =>
      guard(async () => {
        // See the lookup table as described in Schema 9.0: docs/Schema_9.0/table_lookup.html (section "How KR Homebase uses this table").
        await db.batch([
          db
            .prepare(
              `INSERT INTO lookup (id, category, value, label, description, sort_order, is_active, created_at, updated_at)
               VALUES (?1, ?2, 'note_cleanup', 'Note Cleanup AI', ?3, 42, 1, ?4, ?4)
               ON CONFLICT (id) DO UPDATE SET description = excluded.description, is_active = 1, updated_at = excluded.updated_at`,
            )
            .bind(NOTE_CLEANUP_LOOKUP_ID, NOTE_CLEANUP_CATEGORY, json, now),
          auditStatement(db, audit),
        ])
      }),

    cleanupsSince: (userId, since) =>
      guard(async () => {
        const row = await db
          .prepare(
            "SELECT COUNT(*) AS total FROM audit_log WHERE actor_user_id = ?1 AND resource = 'workstream' AND action = ?2 AND created_at >= ?3 AND json_extract(COALESCE(new_json, '{}'), '$.failed') IS NULL",
          )
          .bind(userId, NOTE_CLEANUP_ACTION, since)
          .first<{ total: number }>()
        return Number(row?.total ?? 0)
      }),

    audit: (entry) =>
      guard(async () => {
        await auditStatement(db, entry).run()
      }),
  }
}

/** The queries for this request, or null when the `krhomebase` binding is missing. */
export function noteCleanupQueriesFor(env: { krhomebase?: D1Database } | undefined): NoteCleanupQueries | null {
  return env?.krhomebase ? createNoteCleanupQueries(env.krhomebase) : null
}
