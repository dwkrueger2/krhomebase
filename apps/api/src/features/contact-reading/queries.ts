// file: apps/api/src/features/contact-reading/queries.ts
/**
 * The only file of Read with AI that talks to D1 (`test/databaseAccess.test.ts`). Fixed SQL, bound values.
 *
 * - **Settings:** the `lookup` settings row `lk_kr_contact_reading` (category `kr_contact_reading`, value
 *   `contact_reading`, label `Contact Reading AI`, sort order 41); `description` holds `{ schema, enabled, hourlyLimit }`.
 *   See the lookup table as described in Schema 9.0: docs/Schema_9.0/table_lookup.html (section "How KR Homebase uses this table").
 * - **The hourly limit** counts the person's own `audit_log` rows of action `CONTACT_TEXT_READ`.
 */

import { auditStatement, type AuditEntry } from '../../platform/queries.ts'

export const CONTACT_READING_LOOKUP_ID = 'lk_kr_contact_reading'
const CONTACT_READING_CATEGORY = 'kr_contact_reading'

/** The audit action each reading writes (and the hourly limit counts). */
export const CONTACT_TEXT_READ_ACTION = 'CONTACT_TEXT_READ'
/** The audit action a test writes (not counted). */
export const CONTACT_READING_TEST_ACTION = 'CONTACT_READING_TEST'

export class ContactReadingUnavailableError extends Error {
  constructor(cause: unknown) {
    super(`CONTACT_READING_UNAVAILABLE: ${cause instanceof Error ? cause.message : String(cause)}`)
    this.name = 'ContactReadingUnavailableError'
  }
}

export interface ContactReadingQueries {
  /** The settings row's JSON, or null when there is none. */
  settingsRow(): Promise<string | null>
  /** Saves the settings JSON with its audit row (one batch). */
  saveSettings(json: string, now: string, audit: AuditEntry): Promise<void>
  /** How many texts the person had read since a time. */
  readingsSince(userId: string, since: string): Promise<number>
  /** Writes one audit row. */
  audit(entry: AuditEntry): Promise<void>
}

export function createContactReadingQueries(db: D1Database): ContactReadingQueries {
  const guard = async <T,>(work: () => Promise<T>): Promise<T> => {
    try {
      return await work()
    } catch (error) {
      throw new ContactReadingUnavailableError(error)
    }
  }
  return {
    settingsRow: () =>
      guard(async () => {
        // See the lookup table as described in Schema 9.0: docs/Schema_9.0/table_lookup.html (section "How KR Homebase uses this table").
        const found = await db.prepare('SELECT description FROM lookup WHERE id = ?1 AND category = ?2 AND is_active = 1 LIMIT 1').bind(CONTACT_READING_LOOKUP_ID, CONTACT_READING_CATEGORY).first<{ description: string | null }>()
        return found?.description ?? null
      }),

    saveSettings: (json, now, audit) =>
      guard(async () => {
        // See the lookup table as described in Schema 9.0: docs/Schema_9.0/table_lookup.html (section "How KR Homebase uses this table").
        await db.batch([
          db
            .prepare(
              `INSERT INTO lookup (id, category, value, label, description, sort_order, is_active, created_at, updated_at)
               VALUES (?1, ?2, 'contact_reading', 'Contact Reading AI', ?3, 41, 1, ?4, ?4)
               ON CONFLICT (id) DO UPDATE SET description = excluded.description, is_active = 1, updated_at = excluded.updated_at`,
            )
            .bind(CONTACT_READING_LOOKUP_ID, CONTACT_READING_CATEGORY, json, now),
          auditStatement(db, audit),
        ])
      }),

    readingsSince: (userId, since) =>
      guard(async () => {
        const row = await db
          .prepare(
            // API patch 134: a reading whose reply could not be read is marked `failed` and not counted.
            "SELECT COUNT(*) AS total FROM audit_log WHERE actor_user_id = ?1 AND resource = 'contacts' AND action = ?2 AND created_at >= ?3 AND json_extract(COALESCE(new_json, '{}'), '$.failed') IS NULL",
          )
          .bind(userId, CONTACT_TEXT_READ_ACTION, since)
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
export function contactReadingQueriesFor(env: { krhomebase?: D1Database } | undefined): ContactReadingQueries | null {
  return env?.krhomebase ? createContactReadingQueries(env.krhomebase) : null
}
