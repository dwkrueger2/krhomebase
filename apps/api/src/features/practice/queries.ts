// file: apps/api/src/features/practice/queries.ts
/**
 * The only file of the practice area that talks to D1 (plan `docs/19_Practice_Accounts_Plan.md`; migration 155 first).
 *
 * Tables:
 * - `client`: `is_practice` and `practice_owner_user_id` (migration 155; at most one practice account per user, the
 *   partial UNIQUE index `ux_client_practice_owner`). A new practice account is an ordinary person's account with its
 *   General Matter, made with contact-edits' statements, then marked.
 * - `user`, `individual`: whose practice account it is, and their first name (the practice middle name).
 * - `time_entry`, `invoice`, `payment`, `ledger_entry`, `matter_party`: whether an account has billing history (the
 *   mark never changes then; docs/19, 4.8).
 * Every statement is fixed SQL with bound values; writes are returned as statements and run as one batch with the
 * `audit_log` row (resource `clients`).
 */

import { auditStatement, type AuditEntry } from '../../platform/queries.ts'

/** The account as the mark route reads it. */
export interface PracticeClientRow {
  id: string
  client_number: string
  display_name: string
  is_practice: number | null
  practice_owner_user_id: string | null
}

/** A user a practice account may belong to. */
export interface PracticeUserRow {
  id: string
  email: string
  is_active: number
  first_name: string | null
  preferred_name: string | null
}

/** How much billing history an account has (each a count). */
export interface PracticeHistoryRow {
  time_entries: number
  invoices: number
  payments: number
  ledger_entries: number
}

export interface PracticeQueries {
  client(clientId: string): Promise<PracticeClientRow | null>
  /** The practice account a user owns, or null. */
  ownedBy(userId: string): Promise<PracticeClientRow | null>
  user(userId: string): Promise<PracticeUserRow | null>
  history(clientId: string): Promise<PracticeHistoryRow>
  /** The first names of every practice person (so a new one gets a reindeer name not yet used). */
  practiceFirstNames(): Promise<string[]>
  /** Every client number, practice or not (a new practice number must be free). */
  allClientNumbers(): Promise<string[]>
  /** Sets the mark and the owner. */
  setPractice(clientId: string, isPractice: boolean, ownerUserId: string | null, now: string): D1PreparedStatement
  audit(entry: AuditEntry): D1PreparedStatement
  run(statements: D1PreparedStatement[]): Promise<void>
}

/** The practice area's queries, or null without the database binding. */
export function practiceQueriesFor(env: { krhomebase?: D1Database } | undefined): PracticeQueries | null {
  const db = env?.krhomebase
  if (!db) return null
  const clientSelect = 'SELECT id, client_number, display_name, is_practice, practice_owner_user_id FROM client'
  return {
    client: (clientId) => db.prepare(`${clientSelect} WHERE id = ?1`).bind(clientId).first<PracticeClientRow>(),
    ownedBy: (userId) => db.prepare(`${clientSelect} WHERE practice_owner_user_id = ?1 AND is_practice = 1 LIMIT 1`).bind(userId).first<PracticeClientRow>(),
    user: (userId) =>
      db
        .prepare(
          `SELECT u.id, u.email, u.is_active, i.first_name, i.preferred_name
             FROM user u LEFT JOIN individual i ON i.id = u.individual_id
            WHERE u.id = ?1`,
        )
        .bind(userId)
        .first<PracticeUserRow>(),
    async history(clientId) {
      const row = await db
        .prepare(
          `SELECT
             (SELECT COUNT(*) FROM time_entry WHERE matter_id IN (SELECT matter_id FROM matter_party WHERE client_id = ?1)) AS time_entries,
             (SELECT COUNT(*) FROM invoice WHERE billed_to_client_id = ?1 OR matter_id IN (SELECT matter_id FROM matter_party WHERE client_id = ?1)) AS invoices,
             (SELECT COUNT(*) FROM payment WHERE client_id = ?1) AS payments,
             (SELECT COUNT(*) FROM ledger_entry WHERE client_id = ?1) AS ledger_entries`,
        )
        .bind(clientId)
        .first<PracticeHistoryRow>()
      return row ?? { time_entries: 0, invoices: 0, payments: 0, ledger_entries: 0 }
    },
    async practiceFirstNames() {
      const result = await db
        .prepare('SELECT i.first_name FROM client c JOIN individual i ON i.id = c.individual_id WHERE c.is_practice = 1 LIMIT 1000')
        .all<{ first_name: string | null }>()
      return (result.results ?? []).map((row) => row.first_name ?? '').filter(Boolean)
    },
    async allClientNumbers() {
      const result = await db.prepare('SELECT client_number FROM client LIMIT 100000').all<{ client_number: string }>()
      return (result.results ?? []).map((row) => row.client_number)
    },
    setPractice: (clientId, isPractice, ownerUserId, now) =>
      db.prepare('UPDATE client SET is_practice = ?2, practice_owner_user_id = ?3, updated_at = ?4 WHERE id = ?1').bind(clientId, isPractice ? 1 : 0, ownerUserId, now),
    audit: (entry) => auditStatement(db, entry),
    async run(statements) {
      await db.batch(statements)
    },
  }
}
