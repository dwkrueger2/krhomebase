// file: apps/api/src/features/leads/queries.ts
/**
 * The only file of the leads area that talks to D1 (`test/databaseAccess.test.ts` checks this). Tables (Schema 9.0):
 *
 * - `lead`: one row per lead; `individual_id` NOT NULL (a lead is always a person); `lcid` UNIQUE; `source`, `status`
 *   and `urgency` CHECK lists; `converted_client_id` once converted.
 * - `individual`, `individual_contact_method`: the person's name and current email and phone (current rows only,
 *   primary first, then the newest; the old route's rule).
 * - `user`, `individual`: the assignee's name. `client`: the converted client's number.
 * - `workstream_activity`, `matter`, `matter_party`: on conversion, the lead's entries (and their tasks, `task`) move to the client's `.0`,
 *   or since API patch 120 to a matter of that client chosen by the caller.
 * - `client`, `client_member` (API patch 120): the account a lead may be converted into, the person's own or one they are a
 *   current member of (no `end_date`).
 *
 * Lists are newest first by `received_at` (index `idx_lead_status_received`), paged with a cursor of `received_at`
 * and `id`. Writes are one batch with the `audit_log` row (resource `leads`). A new LCID is the crud Worker's rule:
 * `L` and the highest number plus one, at least three digits; a clash answers false so the caller tries again.
 */

import { auditStatement, type AuditEntry } from '../../platform/queries.ts'
import type { AccountEntry } from '../workstream/accountEntry.ts'
import { accountEntryStatements } from '../workstream/queries.ts'

export class LeadsUnavailableError extends Error {
  constructor(cause: unknown) {
    super(`LEADS_UNAVAILABLE: ${cause instanceof Error ? cause.message : String(cause)}`)
    this.name = 'LeadsUnavailableError'
  }
}

export interface LeadRow {
  id: string
  lcid: string | null
  individual_id: string
  public_inquiry_id: string | null
  source: string
  status: string
  urgency: string
  summary: string | null
  practice_area: string | null
  assigned_to_user_id: string | null
  received_at: string
  last_action_at: string | null
  converted_client_id: string | null
  created_at: string
  updated_at: string | null
  first_name: string | null
  last_name: string | null
  preferred_name: string | null
  icid: string | null
  email: string | null
  phone: string | null
  assignee_preferred_name: string | null
  assignee_first_name: string | null
  assignee_last_name: string | null
  assignee_email: string | null
  converted_client_number: string | null
  /** The account of its proposal (migration 183). */
  proposal_client_id: string | null
  proposal_client_number: string | null
  proposal_sent_at: string | null
}

export interface LeadInsert {
  id: string
  lcid: string
  individualId: string
  publicInquiryId: string | null
  source: string
  status: string
  urgency: string
  summary: string | null
  practiceArea: string | null
  now: string
}

export interface LeadUpdate {
  id: string
  status: string
  urgency: string
  summary: string | null
  practiceArea: string | null
  assignedToUserId: string | null
  now: string
}

/** A client account a lead's person may be converted into (API patch 120). */
export interface LeadClientRow {
  id: string
  client_number: string
  individual_id: string | null
  display_name: string | null
  status: string | null
}

export interface LeadQueries {
  /** Up to `limit + 1` leads after the cursor, newest first. */
  list(filter: { status?: string; includeConverted: boolean }, cursor: { receivedAt: string; id: string } | null, limit: number): Promise<LeadRow[]>
  /** One lead by id or LCID. */
  lead(idOrLcid: string): Promise<LeadRow | null>
  /** The person's latest lead (newest received), in any status. */
  leadForIndividual(individualId: string): Promise<LeadRow | null>
  leadForPublicInquiry(publicInquiryId: string): Promise<LeadRow | null>
  individualExists(individualId: string): Promise<boolean>
  activeStaffUser(userId: string): Promise<boolean>
  /** The highest number among `L<digits>` codes, or 0. */
  highestLcidNumber(): Promise<number>
  /**
   * Saves a new lead for a person already saved; false when its LCID was taken in between. In the same batch the
   * person's notes get "See Lead <LCID>" at the end (API patch 114), as a person made with their lead does.
   */
  insert(row: LeadInsert, audit: AuditEntry): Promise<boolean>
  /**
   * The statements that save a new lead with its audit row, for a caller that saves them in its own batch (API patch
   * 111: a new person and their lead in one save). A taken LCID fails that batch; `isLcidClash` tells it apart.
   */
  insertStatements(row: LeadInsert, audit: AuditEntry): D1PreparedStatement[]
  update(row: LeadUpdate, audit: AuditEntry): Promise<void>
  /** The client's `.0` matter id. */
  generalMatterId(clientId: string): Promise<string | null>
  /** The account when it is the person's own or one they are a current member of; null otherwise (API patch 120). */
  clientForPerson(clientId: string, individualId: string): Promise<LeadClientRow | null>
  /** The person's own client account (`client.individual_id`), the active one first; null when they have none. */
  ownClient(individualId: string): Promise<LeadClientRow | null>
  /** The matter when it belongs to the client (`matter_party`); null otherwise (API patch 120). */
  matterOfClient(matterId: string, clientId: string): Promise<{ id: string; matter_number: string } | null>
  /**
   * Marks the lead converted (status won), writes `entry` on the client's WorkStream, gives the lead's open tasks the
   * client and matter, and marks an account whose proposal is open as engaged (docs/28). The lead's own entries stay on
   * the lead: they are its LeadStream.
   */
  convert(leadId: string, clientId: string, matterId: string, entries: readonly AccountEntry[], now: string, audit: AuditEntry): Promise<void>
}

const LEAD_SELECT = `SELECT l.id, l.lcid, l.individual_id, l.public_inquiry_id, l.source, l.status, l.urgency, l.summary, l.practice_area,
       l.assigned_to_user_id, l.received_at, l.last_action_at, l.converted_client_id, l.created_at, l.updated_at,
       i.first_name, i.last_name, i.preferred_name, i.icid,
       (SELECT m.value FROM individual_contact_method m WHERE m.individual_id = l.individual_id AND m.contact_type = 'email' AND m.valid_to IS NULL
         ORDER BY m.is_primary DESC, COALESCE(m.updated_at, m.created_at) DESC LIMIT 1) AS email,
       (SELECT m.value FROM individual_contact_method m WHERE m.individual_id = l.individual_id AND m.contact_type = 'phone' AND m.valid_to IS NULL
         ORDER BY m.is_primary DESC, COALESCE(m.updated_at, m.created_at) DESC LIMIT 1) AS phone,
       ai.preferred_name AS assignee_preferred_name, ai.first_name AS assignee_first_name, ai.last_name AS assignee_last_name,
       au.email AS assignee_email, c.client_number AS converted_client_number,
       l.proposal_client_id, pc.client_number AS proposal_client_number, pc.proposal_sent_at
  FROM lead l
  LEFT JOIN individual i ON i.id = l.individual_id
  LEFT JOIN user au ON au.id = l.assigned_to_user_id
  LEFT JOIN individual ai ON ai.id = au.individual_id
  LEFT JOIN client c ON c.id = l.converted_client_id
  LEFT JOIN client pc ON pc.id = l.proposal_client_id`

/** True when a failed save was refused because its LCID was taken in between (the caller tries the next one). */
export function isLcidClash(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error)
  return /UNIQUE constraint failed: lead\.lcid/i.test(message)
}

export function createLeadQueries(db: D1Database): LeadQueries {
  async function run<T>(work: () => Promise<T>): Promise<T> {
    try {
      return await work()
    } catch (error) {
      throw new LeadsUnavailableError(error)
    }
  }

  function leadInsertStatements(row: LeadInsert, audit: AuditEntry): D1PreparedStatement[] {
    return [
      db
        .prepare(
          `INSERT INTO lead (id, lcid, individual_id, public_inquiry_id, source, status, urgency, summary, practice_area, assigned_to_user_id,
             received_at, last_action_at, converted_client_id, created_at, updated_at)
           VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, NULL, ?10, ?10, NULL, ?10, ?10)`,
        )
        .bind(row.id, row.lcid, row.individualId, row.publicInquiryId, row.source, row.status, row.urgency, row.summary, row.practiceArea, row.now),
      auditStatement(db, audit),
    ]
  }

  return {
    list: (filter, cursor, limit) =>
      run(async () => {
        const where: string[] = []
        const values: Array<string | number> = []
        const bind = (value: string | number) => {
          values.push(value)
          return `?${values.length}`
        }
        if (filter.status) where.push(`l.status = ${bind(filter.status)}`)
        if (!filter.includeConverted) where.push('l.converted_client_id IS NULL')
        if (cursor) {
          const at = bind(cursor.receivedAt)
          where.push(`(l.received_at < ${at} OR (l.received_at = ${at} AND l.id < ${bind(cursor.id)}))`)
        }
        const sql = `${LEAD_SELECT}${where.length ? ` WHERE ${where.join(' AND ')}` : ''} ORDER BY l.received_at DESC, l.id DESC LIMIT ${bind(limit + 1)}`
        return (await db.prepare(sql).bind(...values).all<LeadRow>()).results ?? []
      }),

    lead: (idOrLcid) => run(() => db.prepare(`${LEAD_SELECT} WHERE l.id = ?1 OR l.lcid = ?1 LIMIT 1`).bind(idOrLcid).first<LeadRow>()),

    leadForIndividual: (individualId) => run(() => db.prepare(`${LEAD_SELECT} WHERE l.individual_id = ?1 ORDER BY l.received_at DESC LIMIT 1`).bind(individualId).first<LeadRow>()),

    leadForPublicInquiry: (publicInquiryId) => run(() => db.prepare(`${LEAD_SELECT} WHERE l.public_inquiry_id = ?1 LIMIT 1`).bind(publicInquiryId).first<LeadRow>()),

    individualExists: (individualId) => run(async () => Boolean(await db.prepare('SELECT 1 AS found FROM individual WHERE id = ?1 LIMIT 1').bind(individualId).first())),

    activeStaffUser: (userId) =>
      run(async () => Boolean(await db.prepare("SELECT 1 AS found FROM user WHERE id = ?1 AND is_active = 1 AND COALESCE(role, '') NOT IN ('client', 'external_cpa') LIMIT 1").bind(userId).first())),

    highestLcidNumber: () =>
      run(async () => Number((await db.prepare("SELECT MAX(CAST(SUBSTR(lcid, 2) AS INTEGER)) AS max_number FROM lead WHERE lcid GLOB 'L[0-9]*'").first<{ max_number: number | null }>())?.max_number ?? 0)),

    insertStatements: (row, audit) => leadInsertStatements(row, audit),

    async insert(row, audit) {
      try {
        // API patch 114 (the requester, Dec 6, 2026): the person points to the lead, after any notes they have.
        const note = db
          .prepare(
            `UPDATE individual SET notes = CASE WHEN notes IS NULL OR TRIM(notes) = '' THEN ?2 ELSE notes || char(10) || char(10) || ?2 END, updated_at = ?3
             WHERE id = ?1`,
          )
          .bind(row.individualId, `See Lead ${row.lcid}`, row.now)
        await db.batch([...leadInsertStatements(row, audit), note])
        return true
      } catch (error) {
        if (isLcidClash(error)) return false
        throw new LeadsUnavailableError(error)
      }
    },

    async update(row, audit) {
      await run(() =>
        db.batch([
          db
            .prepare('UPDATE lead SET status = ?2, urgency = ?3, summary = ?4, practice_area = ?5, assigned_to_user_id = ?6, last_action_at = ?7, updated_at = ?7 WHERE id = ?1')
            .bind(row.id, row.status, row.urgency, row.summary, row.practiceArea, row.assignedToUserId, row.now),
          auditStatement(db, audit),
        ]),
      )
    },

    generalMatterId: (clientId) =>
      run(async () => {
        const row = await db
          .prepare("SELECT m.id FROM matter m WHERE m.matter_number LIKE '%.0' AND EXISTS (SELECT 1 FROM matter_party mp WHERE mp.matter_id = m.id AND mp.client_id = ?1) ORDER BY m.created_at LIMIT 1")
          .bind(clientId)
          .first<{ id: string }>()
        return row?.id ?? null
      }),

    clientForPerson: (clientId, individualId) =>
      run(() =>
        db
          .prepare(
            `SELECT c.id, c.client_number, c.individual_id, c.display_name, c.status FROM client c
              WHERE c.id = ?1 AND (c.individual_id = ?2 OR EXISTS (SELECT 1 FROM client_member cm WHERE cm.client_id = c.id AND cm.individual_id = ?2 AND cm.end_date IS NULL))
              LIMIT 1`,
          )
          .bind(clientId, individualId)
          .first<LeadClientRow>(),
      ),

    ownClient: (individualId) =>
      run(() =>
        db
          .prepare("SELECT id, client_number, individual_id, display_name, status FROM client WHERE individual_id = ?1 ORDER BY (status = 'active') DESC, created_at LIMIT 1")
          .bind(individualId)
          .first<LeadClientRow>(),
      ),

    matterOfClient: (matterId, clientId) =>
      run(() =>
        db
          .prepare('SELECT m.id, m.matter_number FROM matter m WHERE m.id = ?1 AND EXISTS (SELECT 1 FROM matter_party mp WHERE mp.matter_id = m.id AND mp.client_id = ?2) LIMIT 1')
          .bind(matterId, clientId)
          .first<{ id: string; matter_number: string }>(),
      ),

    async convert(leadId, clientId, matterId, entries, now, audit) {
      await run(() =>
        db.batch([
          // Open tasks follow the person to the account (the entry they were made on stays on the lead); a task already
          // given a client keeps it, and a finished one stays with the lead's history.
          db
            .prepare(
              `UPDATE task SET client_id = ?2, matter_id = ?3, updated_at = ?4 WHERE client_id IS NULL AND status IN ('open', 'in_progress', 'waiting')
                 AND workstream_activity_id IN (SELECT w.id FROM workstream_activity w WHERE w.lead_id = ?1)`,
            )
            .bind(leadId, clientId, matterId, now),
          db.prepare("UPDATE lead SET converted_client_id = ?2, status = 'won', last_action_at = ?3, updated_at = ?3 WHERE id = ?1").bind(leadId, clientId, now),
          db.prepare("UPDATE client SET prospect_status = 'engaged', proposal_declined_at = NULL, updated_at = ?2 WHERE id = ?1 AND prospect_status = 'proposed'").bind(clientId, now),
          ...entries.flatMap((entry) => accountEntryStatements(db, entry)),
          auditStatement(db, audit),
        ]),
      )
    },
  }
}

/** The queries for this request, or null when the `krhomebase` binding is missing. */
export function leadQueriesFor(env: { krhomebase?: D1Database } | undefined): LeadQueries | null {
  return env?.krhomebase ? createLeadQueries(env.krhomebase) : null
}
