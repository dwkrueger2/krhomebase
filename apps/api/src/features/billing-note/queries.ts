// file: apps/api/src/features/billing-note/queries.ts
/**
 * The only file of the billing note area that talks to D1 (`test/databaseAccess.test.ts`). Fixed SQL, bound values.
 *
 * - **Settings:** the `lookup` settings row `lk_kr_billing_note_ai` (category `kr_billing_note_ai`, value
 *   `billing_note_ai`, label `Billing Note AI`, sort order 40); `description` holds `{ schema, enabled, pastEntries,
 *   hourlyLimit }` (`packages/contracts/src/billingNote.ts`).
 *   See the lookup table as described in Schema 9.0: docs/Schema_9.0/table_lookup.html (section "How KR Homebase uses this table").
 * - **What is sent to the model** is read here: the client and matter, the client's latest time entries (by anyone,
 *   every matter of the client: through `matter_party`, or numbered `<client number>.<n>` as Billing finds imported
 *   matters), and the client's WorkStream notes since a time.
 * - **The hourly limit** counts the person's own `audit_log` rows of action `BILLING_NOTE_SUGGEST`.
 */

import { auditStatement, type AuditEntry } from '../../platform/queries.ts'

export const BILLING_NOTE_AI_LOOKUP_ID = 'lk_kr_billing_note_ai'
const BILLING_NOTE_AI_CATEGORY = 'kr_billing_note_ai'

/** The audit action each suggestion writes (and the hourly limit counts). */
export const BILLING_NOTE_SUGGEST_ACTION = 'BILLING_NOTE_SUGGEST'
/** The audit action a test on Billing Rates writes (not counted by the hourly limit). */
export const BILLING_NOTE_TEST_ACTION = 'BILLING_NOTE_TEST'

export class BillingNoteUnavailableError extends Error {
  constructor(cause: unknown) {
    super(`BILLING_NOTE_UNAVAILABLE: ${cause instanceof Error ? cause.message : String(cause)}`)
    this.name = 'BillingNoteUnavailableError'
  }
}

export interface BillingNoteClient {
  id: string
  clientNumber: string
  displayName: string
}

export interface BillingNoteMatter {
  id: string
  matterNumber: string
  title: string
}

export interface PastTimeEntry {
  date: string
  matterNumber: string | null
  hours: number
  category: string | null
  description: string
}

export interface PastWorkstreamNote {
  at: string
  type: string
  matterNumber: string | null
  subject: string
  body: string | null
  format: string
}

export interface BillingNoteQueries {
  /** The settings row's JSON, or null when there is none. */
  settingsRow(): Promise<{ description: string | null; updatedAt: string | null } | null>
  /** Saves the settings JSON with its audit row (one batch). */
  saveSettings(json: string, now: string, audit: AuditEntry): Promise<void>
  /** The client account, or null. */
  client(clientId: string): Promise<BillingNoteClient | null>
  /** One of the client's matters (through `matter_party`), or null when it is not the client's. */
  clientMatter(clientId: string, matterId: string): Promise<BillingNoteMatter | null>
  /** The client's latest time entries, newest first. */
  pastTimeEntries(clientId: string, limit: number): Promise<PastTimeEntry[]>
  /** The client's WorkStream entries since a time (null: all), newest first. */
  workstreamNotes(clientId: string, since: string | null, limit: number): Promise<PastWorkstreamNote[]>
  /** How many suggestions the person asked for since a time. */
  suggestionsSince(userId: string, since: string): Promise<number>
  /** Writes one audit row. */
  audit(entry: AuditEntry): Promise<void>
}

const all = async <T,>(statement: D1PreparedStatement): Promise<T[]> => ((await statement.all<T>()).results ?? []) as T[]

export function createBillingNoteQueries(db: D1Database): BillingNoteQueries {
  const guard = async <T,>(work: () => Promise<T>): Promise<T> => {
    try {
      return await work()
    } catch (error) {
      throw new BillingNoteUnavailableError(error)
    }
  }
  return {
    settingsRow: () =>
      guard(async () => {
        // See the lookup table as described in Schema 9.0: docs/Schema_9.0/table_lookup.html (section "How KR Homebase uses this table").
        const found = await db
          .prepare('SELECT description, updated_at, created_at FROM lookup WHERE id = ?1 AND category = ?2 AND is_active = 1 LIMIT 1')
          .bind(BILLING_NOTE_AI_LOOKUP_ID, BILLING_NOTE_AI_CATEGORY)
          .first<{ description: string | null; updated_at: string | null; created_at: string | null }>()
        return found ? { description: found.description, updatedAt: found.updated_at ?? found.created_at ?? null } : null
      }),

    saveSettings: (json, now, audit) =>
      guard(async () => {
        // See the lookup table as described in Schema 9.0: docs/Schema_9.0/table_lookup.html (section "How KR Homebase uses this table").
        await db.batch([
          db
            .prepare(
              `INSERT INTO lookup (id, category, value, label, description, sort_order, is_active, created_at, updated_at)
               VALUES (?1, ?2, 'billing_note_ai', 'Billing Note AI', ?3, 40, 1, ?4, ?4)
               ON CONFLICT (id) DO UPDATE SET description = excluded.description, is_active = 1, updated_at = excluded.updated_at`,
            )
            .bind(BILLING_NOTE_AI_LOOKUP_ID, BILLING_NOTE_AI_CATEGORY, json, now),
          auditStatement(db, audit),
        ])
      }),

    client: (clientId) =>
      guard(async () => {
        const row = await db.prepare('SELECT id, client_number, display_name FROM client WHERE id = ?1').bind(clientId).first<{ id: string; client_number: string; display_name: string }>()
        return row ? { id: row.id, clientNumber: row.client_number, displayName: row.display_name } : null
      }),

    clientMatter: (clientId, matterId) =>
      guard(async () => {
        const row = await db
          .prepare('SELECT m.id, m.matter_number, m.title FROM matter m WHERE m.id = ?1 AND EXISTS (SELECT 1 FROM matter_party p WHERE p.matter_id = m.id AND p.client_id = ?2)')
          .bind(matterId, clientId)
          .first<{ id: string; matter_number: string; title: string }>()
        return row ? { id: row.id, matterNumber: row.matter_number, title: row.title } : null
      }),

    pastTimeEntries: (clientId, limit) =>
      guard(async () => {
        if (limit <= 0) return []
        const rows = await all<{ entry_date: string; matter_number: string | null; hours: number; activity_code: string | null; description: string }>(
          db
            .prepare(
              `SELECT t.entry_date, m.matter_number, t.hours, t.activity_code, t.description
               FROM time_entry t LEFT JOIN matter m ON m.id = t.matter_id
               WHERE t.matter_id IN (
                 SELECT matter_id FROM matter_party WHERE client_id = ?1
                 UNION SELECT m2.id FROM matter m2 JOIN client c ON c.id = ?1 WHERE m2.matter_number LIKE c.client_number || '.%'
               )
               ORDER BY t.entry_date DESC, t.created_at DESC, t.id DESC
               LIMIT ?2`,
            )
            .bind(clientId, limit),
        )
        return rows.map((row) => ({ date: row.entry_date, matterNumber: row.matter_number, hours: Number(row.hours) || 0, category: row.activity_code, description: row.description }))
      }),

    workstreamNotes: (clientId, since, limit) =>
      guard(async () => {
        const rows = await all<{ activity_at: string; subgroup: string; matter_number: string | null; subject: string; note_body: string | null; note_format: string }>(
          db
            .prepare(
              `SELECT w.activity_at, w.subgroup, m.matter_number, w.subject, w.note_body, w.note_format
               FROM workstream_activity w LEFT JOIN matter m ON m.id = w.matter_id
               WHERE w.client_id = ?1 AND (?2 IS NULL OR w.activity_at >= ?2)
               ORDER BY w.activity_at DESC, w.created_at DESC, w.id DESC
               LIMIT ?3`,
            )
            .bind(clientId, since, limit),
        )
        return rows.map((row) => ({ at: row.activity_at, type: row.subgroup, matterNumber: row.matter_number, subject: row.subject, body: row.note_body, format: row.note_format }))
      }),

    suggestionsSince: (userId, since) =>
      guard(async () => {
        const row = await db
          .prepare(
            // API patch 134: a suggestion whose reply could not be read is marked `failed` and not counted.
            "SELECT COUNT(*) AS total FROM audit_log WHERE actor_user_id = ?1 AND resource = 'workstream' AND action = ?2 AND created_at >= ?3 AND json_extract(COALESCE(new_json, '{}'), '$.failed') IS NULL",
          )
          .bind(userId, BILLING_NOTE_SUGGEST_ACTION, since)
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
export function billingNoteQueriesFor(env: { krhomebase?: D1Database } | undefined): BillingNoteQueries | null {
  return env?.krhomebase ? createBillingNoteQueries(env.krhomebase) : null
}
