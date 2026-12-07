// file: apps/api/src/features/client-accounts/queries.ts
/**
 * The only file of the client-accounts area that talks to D1 (API patch 116; contracts `clientAccounts.ts`).
 *
 * Tables:
 * - `client`: the account (number, type, owner, name). A person's account becomes a joint account by setting
 *   `client_type = 'group'` and `individual_id` NULL (the table's CHECK), guarded by the expected starting values.
 * - `client_member`: the account's people. A member left out of a save is ended (`end_date`), never deleted; a person
 *   added again gets a new row. Every write sets `updated_at`, so the contacts delta sees the change.
 * - `individual`, `entity`, `individual_contact_method`, `entity_contact_method`: names, codes, primary emails and the
 *   date of death of the people shown.
 * Every statement is fixed SQL with bound values; writes are returned as statements and run as one batch with the
 * `audit_log` row (resource `clients`).
 */

import { auditStatement, type AuditEntry } from '../../platform/queries.ts'

/** The account row. */
export interface AccountRow {
  id: string
  client_number: string
  client_type: 'individual' | 'entity' | 'group'
  individual_id: string | null
  entity_id: string | null
  display_name: string
  status: string
  updated_at: string | null
  owner_name: string | null
}

/** One open member with what the screen shows. */
export interface MemberRow {
  id: string
  individual_id: string | null
  entity_id: string | null
  member_role: string
  is_primary: number
  receives_bills: number
  signs_engagement: number
  start_date: string | null
  name: string | null
  code: string | null
  email: string | null
  date_of_death: string | null
}

/** A person or business a save names: whether it exists and whether it has died. */
export interface PartyRow {
  kind: 'individual' | 'entity'
  id: string
  date_of_death: string | null
}

export interface NewMember {
  id: string
  clientId: string
  individualId: string | null
  entityId: string | null
  role: string
  isPrimary: 0 | 1
  receivesBills: 0 | 1
  signsEngagement: 0 | 1
  startDate: string
  now: string
}

export interface ClientAccountQueries {
  account(clientId: string): Promise<AccountRow | null>
  members(clientId: string): Promise<MemberRow[]>
  parties(individualIds: string[], entityIds: string[]): Promise<PartyRow[]>
  run(statements: D1PreparedStatement[]): Promise<void>
  insertMember(row: NewMember): D1PreparedStatement
  updateMember(id: string, row: { role: string; isPrimary: 0 | 1; receivesBills: 0 | 1; signsEngagement: 0 | 1; now: string }): D1PreparedStatement
  endMember(id: string, endDate: string, now: string): D1PreparedStatement
  /** A person's account becomes a joint account, only while it is still that person's (`changes` 0 otherwise). */
  makeGroup(clientId: string, individualId: string, displayName: string, now: string): D1PreparedStatement
  /** A new name, and the change time (always set, so a member-only save still moves `updatedAt`). */
  touchAccount(clientId: string, displayName: string, now: string): D1PreparedStatement
  audit(entry: AuditEntry): D1PreparedStatement
}

const ACCOUNT_SELECT = `SELECT c.id, c.client_number, c.client_type, c.individual_id, c.entity_id, c.display_name, c.status, c.updated_at,
         COALESCE(TRIM(COALESCE(i.preferred_name, i.first_name || ' ' || i.last_name)), e.legal_name) AS owner_name
    FROM client c
    LEFT JOIN individual i ON i.id = c.individual_id
    LEFT JOIN entity e ON e.id = c.entity_id
   WHERE c.id = ?1`

const MEMBER_SELECT = `SELECT cm.id, cm.individual_id, cm.entity_id, cm.member_role, cm.is_primary, cm.receives_bills, cm.signs_engagement, cm.start_date,
         COALESCE(TRIM(COALESCE(i.preferred_name, i.first_name || ' ' || i.last_name)), e.legal_name) AS name,
         COALESCE(i.icid, e.ecid) AS code,
         COALESCE(
           (SELECT icm.value FROM individual_contact_method icm WHERE icm.individual_id = cm.individual_id AND icm.contact_type = 'email' AND icm.valid_to IS NULL ORDER BY icm.is_primary DESC, icm.created_at LIMIT 1),
           (SELECT ecm.value FROM entity_contact_method ecm WHERE ecm.entity_id = cm.entity_id AND ecm.contact_type = 'email' AND ecm.valid_to IS NULL ORDER BY ecm.is_primary DESC, ecm.created_at LIMIT 1)
         ) AS email,
         i.date_of_death
    FROM client_member cm
    LEFT JOIN individual i ON i.id = cm.individual_id
    LEFT JOIN entity e ON e.id = cm.entity_id
   WHERE cm.client_id = ?1 AND cm.end_date IS NULL
   ORDER BY cm.is_primary DESC, cm.created_at, cm.id`

export function createClientAccountQueries(db: D1Database): ClientAccountQueries {
  return {
    async account(clientId) {
      return (await db.prepare(ACCOUNT_SELECT).bind(clientId).first<AccountRow>()) ?? null
    },
    async members(clientId) {
      return (await db.prepare(MEMBER_SELECT).bind(clientId).all<MemberRow>()).results ?? []
    },
    async parties(individualIds, entityIds) {
      const result = await db
        .prepare(
          `SELECT 'individual' AS kind, id, date_of_death FROM individual WHERE id IN (SELECT value FROM json_each(?1))
           UNION ALL SELECT 'entity', id, NULL FROM entity WHERE id IN (SELECT value FROM json_each(?2))`,
        )
        .bind(JSON.stringify(individualIds), JSON.stringify(entityIds))
        .all<PartyRow>()
      return result.results ?? []
    },
    async run(statements) {
      await db.batch(statements)
    },
    insertMember(row) {
      return db
        .prepare(
          `INSERT INTO client_member (id, client_id, individual_id, entity_id, member_role, is_primary, receives_bills, signs_engagement, start_date, end_date, source_system, notes, created_at, updated_at)
           VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, NULL, 'krhomebase', NULL, ?10, ?10)`,
        )
        .bind(row.id, row.clientId, row.individualId, row.entityId, row.role, row.isPrimary, row.receivesBills, row.signsEngagement, row.startDate, row.now)
    },
    updateMember(id, row) {
      return db
        .prepare('UPDATE client_member SET member_role = ?2, is_primary = ?3, receives_bills = ?4, signs_engagement = ?5, updated_at = ?6 WHERE id = ?1 AND end_date IS NULL')
        .bind(id, row.role, row.isPrimary, row.receivesBills, row.signsEngagement, row.now)
    },
    endMember(id, endDate, now) {
      return db.prepare('UPDATE client_member SET end_date = ?2, updated_at = ?3 WHERE id = ?1 AND end_date IS NULL').bind(id, endDate, now)
    },
    makeGroup(clientId, individualId, displayName, now) {
      return db
        .prepare("UPDATE client SET client_type = 'group', individual_id = NULL, display_name = ?3, updated_at = ?4 WHERE id = ?1 AND client_type = 'individual' AND individual_id = ?2")
        .bind(clientId, individualId, displayName, now)
    },
    touchAccount(clientId, displayName, now) {
      return db.prepare('UPDATE client SET display_name = ?2, updated_at = ?3 WHERE id = ?1').bind(clientId, displayName, now)
    },
    audit(entry) {
      return auditStatement(db, entry)
    },
  }
}

/** The queries for this request, or null when the `krhomebase` binding is missing. */
export function clientAccountQueriesFor(env: { krhomebase?: D1Database } | undefined): ClientAccountQueries | null {
  return env?.krhomebase ? createClientAccountQueries(env.krhomebase) : null
}
