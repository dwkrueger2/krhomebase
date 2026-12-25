// file: apps/api/src/features/workstream/queries.ts
/**
 * The only file of the WorkStream area that talks to D1 (`test/databaseAccess.test.ts` checks this). Tables
 * (Schema 9.0):
 *
 * - `workstream_activity`: the entries. Exactly one of `client_id` and `lead_id`; `wsid` UNIQUE (seven letters and
 *   digits); `subgroup` one of the seven activity types (the main one); `visibility` always `internal`; `task_id` the
 *   entry's first task (FB-0017; no foreign key, so the entry can still be deleted; written by the Tasks area).
 * - `task` (migration 098): an entry's tasks (`workstream_activity_id`). This area moves them with the entry and renames
 *   the only task that has the entry's title; everything else of a task is the Tasks area's.
 * - `workstream_activity_type` (migration 002, FB-0016): the entry's other activity types, one row each
 *   (`activity_id`, `subgroup`), removed with the entry. A type filter matches the main type or any of these.
 * - `task_assignee`: read only, the current assignees of an entry's task (`assigneeUserIds`).
 * - `workstream_activity_comment`: the comments (replies) on an entry (API patch 63): read oldest first, added with
 *   their audit row; since API patch 64 changed (`updated_at`) or deleted by their writer, each with its audit row and
 *   guarded by the writer's id in the statement itself; removed with the entry (ON DELETE CASCADE). Each entry carries its count
 *   (`comment_count`, read through the index `idx_workstream_activity_comment_history`).
 * - `client`, `lead`, `matter`, `matter_party`: the owner checks and the labels on each entry. A matter belongs to a
 *   client through its primary-client `matter_party` row; the `.0` matter is the client's General Matters.
 * - `user`, `individual`, `employee`: the assignee list and the "recorded by" name.
 * - `individual_contact_method`, `entity_contact_method`, `client_member`, `individual`, `entity`: email recipients.
 *
 * Lists are newest first: `activity_at DESC, created_at DESC, id DESC` (the schema's ledger indexes), paged with a
 * cursor made of those three values, one row more than asked so the caller knows whether another page exists (D10;
 * the old route had no order and stopped at 100).
 *
 * Writes are one batch with the `audit_log` row. The audit row carries the owner and the subject, never the note
 * text (the old crud Worker copied every note into the audit log), and leaves `matter_id` empty so it never blocks a
 * matter delete. A new `wsid` that clashes answers false and the caller tries another.
 */

import type { WorkstreamEntryLink } from '@krhomebase/contracts'
import { auditStatement, type AuditEntry } from '../../platform/queries.ts'
import type { AccountEntry } from './accountEntry.ts'

export class WorkstreamUnavailableError extends Error {
  constructor(cause: unknown) {
    super(`WORKSTREAM_UNAVAILABLE: ${cause instanceof Error ? cause.message : String(cause)}`)
    this.name = 'WorkstreamUnavailableError'
  }
}

/** One entry with its labels. */
export interface ActivityRow {
  id: string
  wsid: string
  subgroup: string
  client_id: string | null
  client_number: string | null
  client_display_name: string | null
  /** The client is a practice account (migration 155; docs/19). */
  client_is_practice?: number | null
  lead_id: string | null
  lcid: string | null
  matter_id: string | null
  matter_number: string | null
  matter_title: string | null
  activity_at: string
  subject: string
  note_body: string | null
  note_format: string
  next_steps_json: string | null
  document_record_id: string | null
  document_url: string | null
  document_label: string | null
  task_id: string | null
  assignee_user_id: string | null
  assignee_contact_id: string | null
  assignee_label: string | null
  /** JSON array of the other activity types (`workstream_activity_type`). */
  extra_subgroups_json: string | null
  /** JSON array of the task's current assignee user ids, oldest assignment first; null without a task. */
  task_assignee_ids_json: string | null
  performed_by_user_id: string | null
  performer_preferred_name: string | null
  performer_first_name: string | null
  performer_last_name: string | null
  performer_email: string | null
  created_at: string
  updated_at: string | null
  /** How many comments the entry has (API patch 63). */
  comment_count: number | null
  /**
   * The time entries made from the entry (docs/21 stage B, migration 154), a JSON array of
   * `{ id, bcid, hours, amount, billingStatus, invoiceId }`, oldest first; null or `[]` when none.
   */
  time_entries_json?: string | null
  /** The AI connector key that made the entry (docs/24, migration 159), or null. */
  ai_key_id?: string | null
  ai_key_label?: string | null
  ai_key_owner_user_id?: string | null
  /** The links the AI saved with the entry (docs/25, migration 161), a JSON array, or null. */
  ai_links_json?: string | null
}

/** One comment with its writer's name pieces (API patch 63). */
export interface CommentRow {
  id: string
  user_id: string
  note_body: string
  created_at: string
  updated_at: string | null
  preferred_name: string | null
  first_name: string | null
  last_name: string | null
  email: string | null
}

export interface ClientRow {
  id: string
  client_number: string | null
  client_type: string
  display_name: string | null
  individual_id: string | null
  entity_id: string | null
  /** Practice account (migration 155; docs/19): emails only to staff. */
  is_practice?: number | null
}

export interface MatterRow {
  id: string
  matter_number: string
}

export interface PersonRow {
  id: string
  email: string
  role: string | null
  preferred_name: string | null
  first_name: string | null
  middle_name: string | null
  last_name: string | null
  staff_code: string | null
}

export interface EmailMethodRow {
  owner_kind: 'individual' | 'entity'
  owner_id: string
  value: string
  is_primary: number
  preferred_name: string | null
  first_name: string | null
  last_name: string | null
  legal_name: string | null
  /** 1 for the account's own person or business, else the member's `client_member.receives_bills` (API patch 116). */
  receives_bills?: number | null
  /** 'account' for the account's own person or business, else the member's `member_role` (API patch 116). */
  member_role?: string | null
}

/** Where a list looks: one owner (and maybe one matter), or every entry (the feed). */
export interface ActivityFilter {
  clientId?: string
  leadId?: string
  matterId?: string
  /** Also take the owner's entries that have no matter (a `.0` matter filter, D12). */
  includeNoMatter?: boolean
  subgroup?: string
  /** Several activity types (any of them). */
  subgroups?: readonly string[]
  assigneeUserId?: string
  /** More filters (API patch 84). */
  enteredByUserId?: string
  /** The entry's own assignee, or a person on one of its tasks. */
  assignedUserId?: string
  mentionsUserId?: string
  from?: string
  to?: string
  openTasks?: boolean
  /** Only a lead's entries, or only a client's (the feed's Leads button, API patch 121), or the firm LeadStream (docs/30). */
  ownerKind?: 'lead' | 'client' | 'leadstream'
  /** Only the notices of proposals sent, accepted and declined (docs/30). */
  proposalNotices?: boolean
  /** Leave out accounts whose proposal is still open (docs/30). */
  hideOpenProposals?: boolean
  /** Only the newest entry of each client account or lead, among those the other filters find (docs/30). */
  latest?: boolean
  /** Leave out practice accounts' entries (the firm feed unless More filters asks for them; docs/19). */
  hidePractice?: boolean
  /** With `clientId`: also the LeadStream, the entries written while this client was a lead (docs/28). */
  leadStream?: boolean
}

/** The position after which a page starts. */
export interface ActivityCursor {
  activityAt: string
  createdAt: string
  id: string
}

export interface ActivityInsert {
  id: string
  wsid: string
  clientId: string | null
  leadId: string | null
  matterId: string | null
  subgroup: string
  /** The other activity types, saved as `workstream_activity_type` rows in the same batch. */
  extraSubgroups: readonly string[]
  activityAt: string
  subject: string
  noteBody: string | null
  noteFormat: 'plain' | 'html'
  nextStepsJson: string
  documentRecordId: string | null
  documentUrl: string | null
  documentLabel: string | null
  assigneeUserId: string | null
  assigneeContactId: string | null
  assigneeLabel: string | null
  performedByUserId: string
  now: string
  /** Docs/24: the AI connector key that made the entry and its request key, with its checked links (docs/25, migration 161), written in the same batch (migration 159). */
  aiConnector?: { keyId: string; requestKey: string; links?: WorkstreamEntryLink[] }
}

/** The columns a change sets (every one is written; `rules.ts` fills unchanged ones from the current row). */
export interface ActivityUpdate {
  id: string
  clientId: string | null
  leadId: string | null
  matterId: string | null
  subgroup: string
  /** The new set of other activity types, or null to leave the `workstream_activity_type` rows as they are. */
  extraSubgroups: readonly string[] | null
  activityAt: string
  subject: string
  noteBody: string | null
  noteFormat: 'plain' | 'html'
  nextStepsJson: string
  assigneeUserId: string | null
  assigneeContactId: string | null
  assigneeLabel: string | null
  now: string
  /** The entry's title before the change: its only task is renamed with it while it has this title (API patch 82). */
  previousSubject: string
}

export interface WorkstreamQueries {
  client(clientId: string): Promise<ClientRow | null>
  leadExists(leadId: string): Promise<boolean>
  /** The matter, when it is one of the client's primary-client matters. */
  clientMatter(clientId: string, matterId: string): Promise<MatterRow | null>
  /** The client's `.0` matter (Client General Matters). */
  generalMatter(clientId: string): Promise<MatterRow | null>
  /** Up to `limit + 1` entries after the cursor, newest first. */
  list(filter: ActivityFilter, cursor: ActivityCursor | null, limit: number): Promise<ActivityRow[]>
  byWsid(wsid: string): Promise<ActivityRow | null>
  /** Saves a new entry; false when its `wsid` was already taken. */
  insert(row: ActivityInsert, audit: AuditEntry): Promise<boolean>
  update(row: ActivityUpdate, audit: AuditEntry): Promise<void>
  remove(id: string, audit: AuditEntry): Promise<void>
  /** An entry's comments, oldest first (API patch 63). */
  comments(activityId: string): Promise<CommentRow[]>
  /** Adds one comment with its audit row in one batch; answers the entry's comment count after it. */
  addComment(row: { id: string; activityId: string; userId: string; body: string; now: string }, audit: AuditEntry): Promise<number>
  /** One comment of an entry, or null (API patch 64). */
  comment(activityId: string, commentId: string): Promise<CommentRow | null>
  /** Changes a comment's text, only while `userId` wrote it; false when nothing changed (API patch 64). */
  updateComment(row: { id: string; userId: string; body: string; now: string }, audit: AuditEntry): Promise<boolean>
  /** Deletes a comment, only while `userId` wrote it; answers whether it went and the entry's count after (API patch 64). */
  removeComment(row: { id: string; activityId: string; userId: string }, audit: AuditEntry): Promise<{ removed: boolean; count: number }>
  /** Active staff users (no `client` or `external_cpa` accounts), with names and staff codes. */
  staffUsers(): Promise<PersonRow[]>
  /** One user's name pieces (for the "recorded by" label of a new entry). */
  person(userId: string): Promise<PersonRow | null>
  /** Current email addresses of the client's own individual or entity, or of each active member of a group. */
  clientEmailMethods(client: ClientRow): Promise<EmailMethodRow[]>
}

/** One comment with its writer's name pieces (API patch 63; `updated_at` since 64). */
const COMMENT_SELECT = `SELECT wc.id, wc.user_id, wc.note_body, wc.created_at, wc.updated_at, i.preferred_name, i.first_name, i.last_name, u.email
               FROM workstream_activity_comment wc
               LEFT JOIN user u ON u.id = wc.user_id
               LEFT JOIN individual i ON i.id = u.individual_id`

/**
 * The audit row of a comment's change or delete (API patch 64), inserted only while the comment exists and was
 * written by `userId`, so a refused write leaves no audit row. Same columns as `auditStatement`.
 */
function commentAuditStatement(db: D1Database, entry: AuditEntry, commentId: string, userId: string): D1PreparedStatement {
  return db
    .prepare(
      `INSERT INTO audit_log (id, request_id, actor_user_id, actor_email, actor_role, source, resource, action, target_table, target_id,
         matter_id, client_id, previous_json, new_json, idempotency_key, success, error_message, created_at)
       SELECT ?1, ?2, ?3, ?4, ?5, 'krhomebase-api', ?6, ?7, ?8, ?9, NULL, ?10, NULL, ?11, NULL, 1, NULL, ?12
        WHERE EXISTS (SELECT 1 FROM workstream_activity_comment WHERE id = ?13 AND user_id = ?14)`,
    )
    .bind(
      crypto.randomUUID(),
      entry.requestId,
      entry.actorUserId,
      entry.actorEmail,
      entry.actorRole,
      entry.resource,
      entry.action,
      entry.targetTable,
      entry.targetId,
      entry.clientId ?? null,
      entry.newJson === undefined ? null : JSON.stringify(entry.newJson),
      new Date().toISOString(),
      commentId,
      userId,
    )
}

const ACTIVITY_SELECT = `SELECT w.id, w.wsid, w.subgroup, w.client_id, c.client_number, c.display_name AS client_display_name, c.is_practice AS client_is_practice,
       w.lead_id, l.lcid, w.matter_id, m.matter_number, m.title AS matter_title, w.activity_at, w.subject, w.note_body,
       w.note_format, w.next_steps_json, w.document_record_id, w.document_url, w.document_label, w.task_id,
       w.assignee_user_id, w.assignee_contact_id, w.assignee_label,
       (SELECT json_group_array(t.subgroup) FROM workstream_activity_type t WHERE t.activity_id = w.id) AS extra_subgroups_json,
       CASE WHEN w.task_id IS NULL THEN NULL ELSE
         (SELECT json_group_array(a.user_id) FROM (SELECT ta.user_id FROM task_assignee ta JOIN task tk ON tk.id = ta.task_id
            WHERE ta.task_id = w.task_id AND ta.assignment_role = 'assignee' AND ta.is_current = 1
            -- The first assignee (task.assigned_to_user_id) first: assignees saved together share one assigned_at.
            ORDER BY ta.user_id IS tk.assigned_to_user_id DESC, ta.assigned_at, ta.id) a) END AS task_assignee_ids_json,
       w.performed_by_user_id,
       pi.preferred_name AS performer_preferred_name, pi.first_name AS performer_first_name, pi.last_name AS performer_last_name,
       pu.email AS performer_email, w.created_at, w.updated_at,
       (SELECT COUNT(*) FROM workstream_activity_comment wc WHERE wc.workstream_activity_id = w.id) AS comment_count,
       -- Docs/21 stage B: the entry's WIP, through idx_time_entry_workstream (migration 154). The amount follows
       -- entryAmount in features/billing/rules.ts: work that bills nothing is 0 whatever its hours and rate.
       (SELECT json_group_array(json_object('id', te.id, 'bcid', te.bcid, 'hours', te.hours,
                 'amount', CASE WHEN te.billing_mode IN ('no_charge', 'pro_bono') THEN 0 WHEN te.billing_mode LIKE 'flat_fee%' THEN COALESCE(NULLIF(te.amount_inc_tax, 0), te.amount_ex_tax, 0)
                                ELSE COALESCE(NULLIF(te.amount_inc_tax, 0), NULLIF(te.amount_ex_tax, 0), te.hours * te.rate, 0) END,
                 'billingStatus', te.billing_status, 'invoiceId', te.invoice_id))
          FROM (SELECT * FROM time_entry WHERE workstream_activity_id = w.id ORDER BY created_at, id) te) AS time_entries_json,
       -- Docs/24: the AI connector key that made the entry (migration 159), for its badge.
       ak.id AS ai_key_id, ak.label AS ai_key_label, ak.user_id AS ai_key_owner_user_id,
       -- Docs/25: the links the AI sent with it (migration 161).
       ae.links_json AS ai_links_json
  FROM workstream_activity w
  LEFT JOIN ai_connector_entry ae ON ae.activity_id = w.id
  LEFT JOIN ai_connector_key ak ON ak.id = ae.key_id
  LEFT JOIN client c ON c.id = w.client_id
  LEFT JOIN lead l ON l.id = w.lead_id
  LEFT JOIN matter m ON m.id = w.matter_id
  LEFT JOIN user pu ON pu.id = w.performed_by_user_id
  LEFT JOIN individual pi ON pi.id = pu.individual_id`

/** An account whose proposal is still open (contracts `clientStageOf`, stage `proposal_sent`), of `client c`. */
const OPEN_PROPOSAL = "(c.prospect_status = 'proposed' AND c.proposal_sent_at IS NOT NULL AND c.proposal_declined_at IS NULL)"

/** The notices of a proposal sent, accepted or declined, by the subjects `proposals/rules.ts` and `leads/rules.ts` write. */
const PROPOSAL_NOTICE = "(w.subgroup = 'Notes' AND (w.subject IN ('Proposal sent', 'Proposal declined') OR w.subject LIKE 'Proposal sent to lead %' OR w.subject LIKE 'Proposal accepted%'))"

/**
 * The firm LeadStream (docs/30): every lead's entries, everything on an account whose proposal is open, and the notices
 * left on an account after that. An accepted or declined notice on the account of a lead is left out, because the lead
 * has its own copy.
 */
const LEADSTREAM = `(w.lead_id IS NOT NULL OR COALESCE(${OPEN_PROPOSAL}, 0) = 1
  OR (${PROPOSAL_NOTICE} AND (w.subject LIKE 'Proposal sent%'
      OR NOT EXISTS (SELECT 1 FROM lead nl WHERE nl.proposal_client_id = w.client_id OR nl.converted_client_id = w.client_id))))`

/** The statements that save an entry KR Homebase writes itself, for a caller's own batch (docs/28; `accountEntry.ts`). */
export function accountEntryStatements(db: D1Database, entry: AccountEntry): D1PreparedStatement[] {
  return [
    db
      .prepare(
        `INSERT INTO workstream_activity (id, wsid, client_id, lead_id, matter_id, subgroup, activity_at, subject, note_body, note_format,
           next_steps_json, visibility, performed_by_user_id, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?9, ?4, 'Notes', ?5, ?6, ?7, 'html', '[]', 'internal', ?8, ?5, ?5)`,
      )
      .bind(entry.id, entry.wsid, entry.clientId, entry.matterId, entry.now, entry.subject, entry.noteHtml, entry.userId, entry.leadId),
    auditStatement(db, entry.audit),
  ]
}

/** Thrown when an AI connector key already saved an entry with this request key (docs/24). */
export class AiRequestKeyUsedError extends Error {
  constructor() {
    super('AI_REQUEST_KEY_USED')
    this.name = 'AiRequestKeyUsedError'
  }
}

export function createWorkstreamQueries(db: D1Database): WorkstreamQueries {
  async function run<T>(work: () => Promise<T>): Promise<T> {
    try {
      return await work()
    } catch (error) {
      throw new WorkstreamUnavailableError(error)
    }
  }

  /** One `workstream_activity_type` row per other activity type of an entry. */
  function typeStatements(activityId: string, subgroups: readonly string[], now: string): D1PreparedStatement[] {
    return subgroups.map((subgroup) =>
      db.prepare('INSERT INTO workstream_activity_type (activity_id, subgroup, created_at) VALUES (?1, ?2, ?3)').bind(activityId, subgroup, now),
    )
  }

  function personSelect(where: string) {
    return `SELECT u.id, u.email, u.role, i.preferred_name, i.first_name, i.middle_name, i.last_name,
                   (SELECT e.staff_code FROM employee e WHERE e.user_id = u.id LIMIT 1) AS staff_code
              FROM user u LEFT JOIN individual i ON i.id = u.individual_id
             WHERE ${where}`
  }

  return {
    client: (clientId) =>
      // is_practice: migration 155 (docs/19) goes before this API.
      run(() => db.prepare('SELECT id, client_number, client_type, display_name, individual_id, entity_id, is_practice FROM client WHERE id = ?1 LIMIT 1').bind(clientId).first<ClientRow>()),

    leadExists: (leadId) => run(async () => Boolean(await db.prepare('SELECT 1 AS found FROM lead WHERE id = ?1 LIMIT 1').bind(leadId).first())),

    clientMatter: (clientId, matterId) =>
      run(() =>
        db
          .prepare(
            `SELECT m.id, m.matter_number FROM matter m
              WHERE m.id = ?2 AND EXISTS (SELECT 1 FROM matter_party mp WHERE mp.matter_id = m.id AND mp.client_id = ?1 AND mp.is_primary_client = 1)
              LIMIT 1`,
          )
          .bind(clientId, matterId)
          .first<MatterRow>(),
      ),

    generalMatter: (clientId) =>
      run(() =>
        db
          .prepare(
            `SELECT m.id, m.matter_number FROM matter m
              WHERE m.matter_number LIKE '%.0' AND EXISTS (SELECT 1 FROM matter_party mp WHERE mp.matter_id = m.id AND mp.client_id = ?1)
              ORDER BY m.created_at LIMIT 1`,
          )
          .bind(clientId)
          .first<MatterRow>(),
      ),

    list: (filter, cursor, limit) =>
      run(async () => {
        const where: string[] = []
        const values: Array<string | number> = []
        const bind = (value: string | number) => {
          values.push(value)
          return `?${values.length}`
        }
        if (filter.clientId) {
          const client = bind(filter.clientId)
          // LeadStream (docs/28): the entries of the leads that became this client or got its proposal, and of its own person.
          where.push(
            filter.leadStream
              ? `(w.client_id = ${client} OR (w.lead_id IN (SELECT sl.id FROM lead sl WHERE sl.converted_client_id = ${client} OR sl.proposal_client_id = ${client}
                   OR sl.individual_id = (SELECT sc.individual_id FROM client sc WHERE sc.id = ${client}))
                   -- The lead's copy of a notice the account has too (docs/30).
                   AND NOT (w.subgroup = 'Notes' AND w.subject IN ('Proposal accepted', 'Proposal declined'))))`
              : `w.client_id = ${client}`,
          )
        }
        if (filter.leadId) where.push(`w.lead_id = ${bind(filter.leadId)}`)
        if (filter.ownerKind === 'lead') where.push('w.lead_id IS NOT NULL')
        if (filter.ownerKind === 'client') where.push('w.client_id IS NOT NULL')
        if (filter.ownerKind === 'leadstream') where.push(LEADSTREAM)
        if (filter.proposalNotices) where.push(PROPOSAL_NOTICE)
        if (filter.hideOpenProposals) where.push(`COALESCE(${OPEN_PROPOSAL}, 0) = 0`)
        // Practice accounts (docs/19; the requester, Dec 9, 2026): shown in the feed only when More filters turns them on.
        if (filter.hidePractice) where.push('COALESCE(c.is_practice, 0) = 0')
        if (filter.matterId) {
          const matter = bind(filter.matterId)
          // A lead's entry has no matter, so a chosen matter leaves the LeadStream out.
          where.push(filter.includeNoMatter ? `(w.matter_id = ${matter} OR (w.matter_id IS NULL AND w.lead_id IS NULL))` : `w.matter_id = ${matter}`)
        }
        // A type matches the main type or any other type of the entry (FB-0016).
        if (filter.subgroup) {
          const one = bind(filter.subgroup)
          where.push(`(w.subgroup = ${one} OR EXISTS (SELECT 1 FROM workstream_activity_type t WHERE t.activity_id = w.id AND t.subgroup = ${one}))`)
        }
        if (filter.subgroups?.length) {
          const many = bind(JSON.stringify(filter.subgroups))
          where.push(
            `(w.subgroup IN (SELECT value FROM json_each(${many})) OR EXISTS (SELECT 1 FROM workstream_activity_type t WHERE t.activity_id = w.id AND t.subgroup IN (SELECT value FROM json_each(${many}))))`,
          )
        }
        if (filter.assigneeUserId) where.push(`w.assignee_user_id = ${bind(filter.assigneeUserId)}`)
        if (filter.enteredByUserId) where.push(`w.performed_by_user_id = ${bind(filter.enteredByUserId)}`)
        if (filter.assignedUserId) {
          const user = bind(filter.assignedUserId)
          where.push(
            `(w.assignee_user_id = ${user} OR EXISTS (SELECT 1 FROM task t JOIN task_assignee ta ON ta.task_id = t.id
                WHERE t.workstream_activity_id = w.id AND ta.user_id = ${user} AND ta.assignment_role = 'assignee' AND ta.is_current = 1))`,
          )
        }
        // A tagged user is a chip in the note (`data-ws-tag="user" data-ws-code="<id>"`).
        if (filter.mentionsUserId) where.push(`(instr(w.note_body, 'data-ws-tag="user"') > 0 AND instr(w.note_body, ${bind(`data-ws-code="${filter.mentionsUserId}"`)}) > 0)`)
        // datetime(): older rows are "YYYY-MM-DD HH:MM:SS", newer ones ISO.
        if (filter.from) where.push(`datetime(w.activity_at) >= datetime(${bind(filter.from)})`)
        if (filter.to) where.push(`datetime(w.activity_at) < datetime(${bind(filter.to)})`)
        if (filter.openTasks) where.push(`EXISTS (SELECT 1 FROM task t WHERE t.workstream_activity_id = w.id AND t.status IN ('open', 'in_progress', 'waiting'))`)
        // The newest of each owner is picked before the page's own cursor, so a later page never offers an older entry of an owner already shown.
        if (filter.latest) {
          const found = where.length ? ` WHERE ${where.join(' AND ')}` : ''
          where.push(`w.id IN (SELECT newest.id FROM (SELECT w.id, ROW_NUMBER() OVER (PARTITION BY COALESCE(w.client_id, w.lead_id) ORDER BY w.activity_at DESC, w.created_at DESC, w.id DESC) AS place
              FROM workstream_activity w LEFT JOIN client c ON c.id = w.client_id${found}) newest WHERE newest.place = 1)`)
        }
        if (cursor) {
          const at = bind(cursor.activityAt)
          const created = bind(cursor.createdAt)
          const rowId = bind(cursor.id)
          where.push(`(w.activity_at < ${at} OR (w.activity_at = ${at} AND (w.created_at < ${created} OR (w.created_at = ${created} AND w.id < ${rowId}))))`)
        }
        const sql = `${ACTIVITY_SELECT}${where.length ? ` WHERE ${where.join(' AND ')}` : ''}
          ORDER BY w.activity_at DESC, w.created_at DESC, w.id DESC LIMIT ${bind(limit + 1)}`
        const result = await db.prepare(sql).bind(...values).all<ActivityRow>()
        return result.results ?? []
      }),

    byWsid: (wsid) => run(() => db.prepare(`${ACTIVITY_SELECT} WHERE w.wsid = ?1 LIMIT 1`).bind(wsid).first<ActivityRow>()),

    async insert(row, audit) {
      try {
        await db.batch([
          db
            .prepare(
              `INSERT INTO workstream_activity (id, wsid, client_id, lead_id, matter_id, subgroup, activity_at, subject, note_body, note_format,
                 next_steps_json, document_record_id, document_url, document_label, task_id, assignee_user_id, assignee_contact_id,
                 assignee_label, visibility, performed_by_user_id, created_at, updated_at)
               VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, NULL, ?15, ?16, ?17, 'internal', ?18, ?19, ?19)`,
            )
            .bind(
              row.id,
              row.wsid,
              row.clientId,
              row.leadId,
              row.matterId,
              row.subgroup,
              row.activityAt,
              row.subject,
              row.noteBody,
              row.noteFormat,
              row.nextStepsJson,
              row.documentRecordId,
              row.documentUrl,
              row.documentLabel,
              row.assigneeUserId,
              row.assigneeContactId,
              row.assigneeLabel,
              row.performedByUserId,
              row.now,
            ),
          ...typeStatements(row.id, row.extraSubgroups, row.now),
          ...(row.aiConnector
            ? [
                db
                  .prepare('INSERT INTO ai_connector_entry (activity_id, key_id, request_key, created_at, links_json) VALUES (?1, ?2, ?3, ?4, ?5)')
                  .bind(row.id, row.aiConnector.keyId, row.aiConnector.requestKey, row.now, row.aiConnector.links?.length ? JSON.stringify(row.aiConnector.links) : null),
              ]
            : []),
          auditStatement(db, audit),
        ])
        return true
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        if (/UNIQUE constraint failed: workstream_activity\.wsid/i.test(message)) return false
        // Docs/24: the AI already saved an entry with this request key (a retry); the caller answers that entry.
        if (/UNIQUE constraint failed: ai_connector_entry\.key_id/i.test(message)) throw new AiRequestKeyUsedError()
        throw new WorkstreamUnavailableError(error)
      }
    },

    async update(row, audit) {
      await run(() =>
        db.batch([
          // The entry's tasks follow it: the only one is renamed while it has the entry's title; all take its client and
          // matter (a lead's entry leaves its tasks' client as it is).
          db
            .prepare(
              `UPDATE task SET title = ?2, updated_at = ?4
                WHERE workstream_activity_id = ?1 AND title = ?3 AND ?2 <> ?3
                  AND (SELECT COUNT(*) FROM task s WHERE s.workstream_activity_id = ?1) = 1`,
            )
            .bind(row.id, row.subject, row.previousSubject, row.now),
          db
            .prepare(
              `UPDATE task SET client_id = ?2, matter_id = ?3, updated_at = ?4
                WHERE workstream_activity_id = ?1 AND ?2 IS NOT NULL AND (client_id IS NOT ?2 OR matter_id IS NOT ?3)`,
            )
            .bind(row.id, row.clientId, row.matterId, row.now),
          db
            .prepare(
              `UPDATE workstream_activity SET client_id = ?2, lead_id = ?3, matter_id = ?4, subgroup = ?5, activity_at = ?6, subject = ?7,
                 note_body = ?8, note_format = ?9, next_steps_json = ?10, assignee_user_id = ?11, assignee_contact_id = ?12,
                 assignee_label = ?13, updated_at = ?14
               WHERE id = ?1`,
            )
            .bind(
              row.id,
              row.clientId,
              row.leadId,
              row.matterId,
              row.subgroup,
              row.activityAt,
              row.subject,
              row.noteBody,
              row.noteFormat,
              row.nextStepsJson,
              row.assigneeUserId,
              row.assigneeContactId,
              row.assigneeLabel,
              row.now,
            ),
          ...(row.extraSubgroups ? [db.prepare('DELETE FROM workstream_activity_type WHERE activity_id = ?1').bind(row.id), ...typeStatements(row.id, row.extraSubgroups, row.now)] : []),
          auditStatement(db, audit),
        ]),
      )
    },

    async remove(id, audit) {
      // Comments go with the entry (ON DELETE CASCADE).
      await run(() => db.batch([db.prepare('DELETE FROM workstream_activity WHERE id = ?1').bind(id), auditStatement(db, audit)]))
    },

    comments: (activityId) =>
      run(async () => {
        const result = await db
          .prepare(
            `${COMMENT_SELECT}
              WHERE wc.workstream_activity_id = ?1
              -- Two saved in the same millisecond stay in the order they were saved.
              ORDER BY wc.created_at, wc.rowid
              LIMIT 500`,
          )
          .bind(activityId)
          .all<CommentRow>()
        return result.results ?? []
      }),

    async addComment(row, audit) {
      const results = await run(() =>
        db.batch([
          db
            .prepare('INSERT INTO workstream_activity_comment (id, workstream_activity_id, user_id, note_body, created_at) VALUES (?1, ?2, ?3, ?4, ?5)')
            .bind(row.id, row.activityId, row.userId, row.body, row.now),
          auditStatement(db, audit),
          db.prepare('SELECT COUNT(*) AS total FROM workstream_activity_comment WHERE workstream_activity_id = ?1').bind(row.activityId),
        ]),
      )
      const counted = results[2]?.results?.[0] as { total?: number } | undefined
      return Number(counted?.total ?? 0)
    },

    comment: (activityId, commentId) =>
      run(() => db.prepare(`${COMMENT_SELECT} WHERE wc.workstream_activity_id = ?1 AND wc.id = ?2 LIMIT 1`).bind(activityId, commentId).first<CommentRow>()),

    async updateComment(row, audit) {
      // The writer's id is in both statements: the audit row and the change happen only while the comment is theirs.
      const results = await run(() =>
        db.batch([
          commentAuditStatement(db, audit, row.id, row.userId),
          db.prepare('UPDATE workstream_activity_comment SET note_body = ?3, updated_at = ?4 WHERE id = ?1 AND user_id = ?2').bind(row.id, row.userId, row.body, row.now),
        ]),
      )
      return Number(results[1]?.meta?.changes ?? 0) > 0
    },

    async removeComment(row, audit) {
      // The audit row first (only while the comment is the writer's), then the delete, then the entry's new count.
      const results = await run(() =>
        db.batch([
          commentAuditStatement(db, audit, row.id, row.userId),
          db.prepare('DELETE FROM workstream_activity_comment WHERE id = ?1 AND user_id = ?2').bind(row.id, row.userId),
          db.prepare('SELECT COUNT(*) AS total FROM workstream_activity_comment WHERE workstream_activity_id = ?1').bind(row.activityId),
        ]),
      )
      const counted = results[2]?.results?.[0] as { total?: number } | undefined
      return { removed: Number(results[1]?.meta?.changes ?? 0) > 0, count: Number(counted?.total ?? 0) }
    },

    staffUsers: () =>
      run(async () => {
        const result = await db
          .prepare(`${personSelect("u.is_active = 1 AND COALESCE(u.role, '') NOT IN ('client', 'external_cpa')")} LIMIT 500`)
          .all<PersonRow>()
        return result.results ?? []
      }),

    person: (userId) => run(() => db.prepare(`${personSelect('u.id = ?1')} LIMIT 1`).bind(userId).first<PersonRow>()),

    clientEmailMethods: (client) =>
      run(async () => {
        // A client's own individual or entity, and every open member of the account (old krEmailRecipients.ts read
        // members only for a group). API patch 116: each owner carries whether it receives bills and its role, and a
        // person with a date of death is never offered (migration 137).
        const result = await db
          .prepare(
            `WITH owners(kind, owner_id, receives_bills, member_role) AS (
               SELECT 'individual', ?2, 1, 'account' WHERE ?2 IS NOT NULL
               UNION SELECT 'entity', ?3, 1, 'account' WHERE ?3 IS NOT NULL
               UNION SELECT 'individual', cm.individual_id, cm.receives_bills, cm.member_role FROM client_member cm WHERE cm.client_id = ?1 AND cm.individual_id IS NOT NULL AND cm.end_date IS NULL
               UNION SELECT 'entity', cm.entity_id, cm.receives_bills, cm.member_role FROM client_member cm WHERE cm.client_id = ?1 AND cm.entity_id IS NOT NULL AND cm.end_date IS NULL
             )
             SELECT 'individual' AS owner_kind, icm.individual_id AS owner_id, icm.value, icm.is_primary,
                    i.preferred_name, i.first_name, i.last_name, NULL AS legal_name, o.receives_bills, o.member_role
               FROM individual_contact_method icm JOIN owners o ON o.kind = 'individual' AND o.owner_id = icm.individual_id
               LEFT JOIN individual i ON i.id = icm.individual_id
              WHERE icm.contact_type = 'email' AND icm.valid_to IS NULL AND i.date_of_death IS NULL
             UNION ALL
             SELECT 'entity', ecm.entity_id, ecm.value, ecm.is_primary, NULL, NULL, NULL, en.legal_name, o.receives_bills, o.member_role
               FROM entity_contact_method ecm JOIN owners o ON o.kind = 'entity' AND o.owner_id = ecm.entity_id
               LEFT JOIN entity en ON en.id = ecm.entity_id
              WHERE ecm.contact_type = 'email' AND ecm.valid_to IS NULL
             LIMIT 200`,
          )
          .bind(client.id, client.individual_id, client.entity_id)
          .all<EmailMethodRow>()
        return result.results ?? []
      }),
  }
}

/** The queries for this request, or null when the `krhomebase` binding is missing. */
export function workstreamQueriesFor(env: { krhomebase?: D1Database } | undefined): WorkstreamQueries | null {
  return env?.krhomebase ? createWorkstreamQueries(env.krhomebase) : null
}
