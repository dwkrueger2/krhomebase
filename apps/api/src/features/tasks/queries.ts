// file: apps/api/src/features/tasks/queries.ts
/**
 * The only file of the tasks area that talks to D1 (`test/databaseAccess.test.ts` checks this). Tables (Schema 8.0):
 *
 * - `task`: one row per task; `id` is the seven-character public id (D21), a clash answers false so the caller tries
 *   again; `status`, `priority` and `billing_status` CHECK lists; `billing_value` 0 or more; `lead_user_id` is the
 *   supervising **user** (not a sales lead); `assigned_to_user_id` is the first current assignee, kept for the old
 *   screens and as the fallback for tasks without `task_assignee` rows. `workstream_activity_wsid` is not read or
 *   written (null on insert): it is a foreign key that would keep the WorkStream entry from being deleted.
 *   `workstream_activity_id` (migration 098, API patch 82) is the entry the task belongs to, or null.
 * - `workstream_activity`, `workstream_activity_type`: a task's entry. This area reads the entry, gives it the Task type
 *   and its first task (`task_id`) when a task is put on it, moves it with the task's client and matter, and renames it
 *   with its only task while both have the same title. Everything else of an entry is the WorkStream area's.
 * - `task_assignee`: the assignees, UNIQUE `(task_id, user_id, assignment_role, is_current)`, so a task may hold at
 *   most one current and one ended row per user and role. This area writes only `assignment_role = 'assignee'` and
 *   keeps one row per user: a removed user's row is ended, a returning user's row is made current again.
 * - `client`, `matter`, `matter_party` (`is_primary_client = 1`): the client and matter checks and names.
 * - `user`, `individual`: the names of assignees, supervisor and creator; `employee.staff_code`: each assignee's staff
 *   code (API 1.2.0 patch 2).
 * - `task_note` (migration 003, the requester, Nov 18, 2026): follow-up notes, added and never changed; removed with
 *   the task (ON DELETE CASCADE). Read newest first with the author's name.
 *
 * Lists are ordered by due date (no due date last), then newest recorded, then id; paged with a cursor of
 * `(COALESCE(due_date, '9999-12-31'), created_at, id)`. The current assignees come with each task in the same query
 * (`assignees_json`, API patch 83: one trip to the database instead of two). Writes are one batch with the `audit_log` row (resource `tasks`).
 */

import { auditStatement, type AuditEntry } from '../../platform/queries.ts'

/** The due-date key used for a task without a due date, so it sorts last. */
export const NO_DUE_DATE = '9999-12-31'

/** A task's or an entry's public id was taken in between: the caller tries another. */
const PUBLIC_ID_TAKEN = /UNIQUE constraint failed: (task\.id\b|workstream_activity\.wsid)/i

export class TasksUnavailableError extends Error {
  constructor(cause: unknown) {
    super(`TASKS_UNAVAILABLE: ${cause instanceof Error ? cause.message : String(cause)}`)
    this.name = 'TasksUnavailableError'
  }
}

export interface TaskRow {
  id: string
  title: string
  description: string | null
  /** The description as cleaned HTML (migration 100), or null for plain words. */
  description_html: string | null
  type_label: string | null
  status: string
  priority: string
  client_id: string | null
  matter_id: string | null
  assigned_to_user_id: string | null
  assigned_by_user_id: string | null
  lead_user_id: string | null
  billing_value: number | null
  billing_status: string
  billing_description: string | null
  due_date: string | null
  completed_at: string | null
  created_by_user_id: string
  created_at: string
  updated_at: string | null
  /** The entry the task belongs to (migration 098), its public id, its lead, and how many tasks it has. */
  workstream_activity_id: string | null
  entry_wsid: string | null
  entry_lead_id: string | null
  entry_lead_lcid: string | null
  entry_lead_preferred_name: string | null
  entry_lead_first_name: string | null
  entry_lead_last_name: string | null
  entry_task_count: number | null
  /** `COALESCE(due_date, '9999-12-31')`, the first part of the page position. */
  due_key: string
  client_number: string | null
  client_display_name: string | null
  matter_number: string | null
  matter_title: string | null
  assigned_to_email: string | null
  assigned_to_preferred_name: string | null
  assigned_to_first_name: string | null
  assigned_to_last_name: string | null
  supervisor_email: string | null
  supervisor_preferred_name: string | null
  supervisor_first_name: string | null
  supervisor_last_name: string | null
  created_by_email: string | null
  created_by_preferred_name: string | null
  created_by_first_name: string | null
  created_by_last_name: string | null
  /** JSON array of the current assignees (`AssigneeRow`), oldest assignment first. */
  assignees_json: string | null
}

/** One current `task_assignee` row with the user's name parts, from `assignees_json`. */
export interface AssigneeRow {
  user_id: string
  email: string | null
  preferred_name: string | null
  first_name: string | null
  last_name: string | null
  staff_code: string | null
}

/** One `task_note` row with its author's name parts. */
export interface TaskNoteRow {
  id: string
  body: string
  author_user_id: string
  author_email: string | null
  author_preferred_name: string | null
  author_first_name: string | null
  author_last_name: string | null
  created_at: string
}

/** The page position: the last row's due-date key, recorded time and id. */
export interface TaskCursor {
  dueKey: string
  createdAt: string
  id: string
}

export interface TaskListFilter {
  statuses: string[]
  assigneeUserId?: string
  clientId?: string
  matterId?: string
}

/** Every stored column of a task this area writes (`project_identifier` is left as it is). */
export interface TaskWrite {
  id: string
  title: string
  description: string | null
  descriptionHtml: string | null
  typeLabel: string | null
  status: string
  priority: string
  clientId: string | null
  matterId: string | null
  supervisorUserId: string | null
  billingValue: number | null
  billingStatus: string
  billingDescription: string | null
  dueDate: string | null
  completedAt: string | null
  now: string
}

/** A WorkStream entry a task may be put on. */
export interface EntryRow {
  id: string
  wsid: string
  client_id: string | null
  lead_id: string | null
  matter_id: string | null
}

/** The WorkStream entry made for a client's task (API patch 85): type Tasks, titled and noted as the task. */
export interface NewEntry {
  id: string
  wsid: string
  clientId: string
  matterId: string
  note: string | null
  /** The task's description is HTML, and so is the note. */
  noteIsHtml: boolean
  assigneeUserId: string | null
  byUserId: string
  audit: AuditEntry
}

/** What a task's change does to its entry, in the same batch. */
export interface EntryChange {
  entryId: string
  /** The task had no entry; this one is made for it. */
  create?: NewEntry
  /** The entry and its other tasks go to this client and matter. */
  moveTo?: { clientId: string; matterId: string }
  /** The task leaves its entry. */
  leave?: boolean
  /** The entry is renamed with its only task, while its title is still the task's old one. */
  renameFrom?: string
}

export interface TaskInsert extends TaskWrite {
  createdByUserId: string
  /** The entry the task belongs to, or null. */
  entryId: string | null
  /** The entry made with the task (its id is `entryId`). */
  newEntry?: NewEntry
  /** The new assignees, the first one first, each with the id its new row gets. */
  assignees: Array<{ id: string; userId: string }>
}

export interface TaskQueries {
  /** Up to `limit + 1` tasks after the cursor, in list order. */
  list(filter: TaskListFilter, cursor: TaskCursor | null, limit: number): Promise<TaskRow[]>
  task(taskId: string): Promise<TaskRow | null>
  /** The tasks of these entries, oldest first, those saved together in the order written (API patch 82). */
  ofEntries(activityIds: string[]): Promise<TaskRow[]>
  /** The entry with this public id, or null. */
  entry(wsid: string): Promise<EntryRow | null>
  /** The client's `.0` matter (Client General Matters), or null. */
  generalMatter(clientId: string): Promise<string | null>
  clientExists(clientId: string): Promise<boolean>
  /** The matter and its first primary client, or null when there is no such matter. */
  matter(matterId: string): Promise<{ id: string; primary_client_id: string | null } | null>
  /** True when the matter is a primary-client matter of the client. */
  isPrimaryClientMatter(clientId: string, matterId: string): Promise<boolean>
  /** Which of these ids are active staff users (not `client` or `external_cpa`). */
  activeStaffUsers(userIds: string[]): Promise<string[]>
  /** Saves a new task with its assignee rows, and its new entry; false when a public id was taken in between. */
  insert(row: TaskInsert, audit: AuditEntry): Promise<boolean>
  /** Saves every column of `TaskWrite` on an existing task; false when a new entry's public id was taken in between. */
  update(row: TaskWrite, audit: AuditEntry, entry?: EntryChange): Promise<boolean>
  /** Replaces the current assignees (`assignees` the whole new set, the first one first). */
  replaceAssignees(taskId: string, assignees: Array<{ id: string; userId: string }>, byUserId: string, now: string, audit: AuditEntry): Promise<void>
  /** A task's follow-up notes, newest first. */
  notes(taskId: string): Promise<TaskNoteRow[]>
  /** Saves one follow-up note with its audit row. */
  insertNote(row: { id: string; taskId: string; body: string; authorUserId: string; now: string }, audit: AuditEntry): Promise<void>
}

const TASK_SELECT = `SELECT t.id, t.title, t.description, t.description_html, t.type_label, t.status, t.priority, t.client_id, t.matter_id,
       t.assigned_to_user_id, t.assigned_by_user_id, t.lead_user_id, t.billing_value, t.billing_status,
       t.billing_description, t.due_date, t.completed_at, t.created_by_user_id, t.created_at, t.updated_at,
       t.workstream_activity_id, w.wsid AS entry_wsid, w.lead_id AS entry_lead_id,
       el.lcid AS entry_lead_lcid, eli.preferred_name AS entry_lead_preferred_name, eli.first_name AS entry_lead_first_name, eli.last_name AS entry_lead_last_name,
       CASE WHEN t.workstream_activity_id IS NULL THEN NULL ELSE
         (SELECT COUNT(*) FROM task s WHERE s.workstream_activity_id = t.workstream_activity_id) END AS entry_task_count,
       COALESCE(t.due_date, '${NO_DUE_DATE}') AS due_key,
       c.client_number, c.display_name AS client_display_name, m.matter_number, m.title AS matter_title,
       au.email AS assigned_to_email, ai.preferred_name AS assigned_to_preferred_name, ai.first_name AS assigned_to_first_name, ai.last_name AS assigned_to_last_name,
       su.email AS supervisor_email, si.preferred_name AS supervisor_preferred_name, si.first_name AS supervisor_first_name, si.last_name AS supervisor_last_name,
       cu.email AS created_by_email, ci.preferred_name AS created_by_preferred_name, ci.first_name AS created_by_first_name, ci.last_name AS created_by_last_name,
       (SELECT json_group_array(json_object('user_id', a.user_id, 'email', a.email, 'preferred_name', a.preferred_name, 'first_name', a.first_name, 'last_name', a.last_name, 'staff_code', a.staff_code))
          FROM (SELECT ta.user_id, u.email, i.preferred_name, i.first_name, i.last_name,
                       (SELECT e.staff_code FROM employee e WHERE e.user_id = ta.user_id LIMIT 1) AS staff_code
                  FROM task_assignee ta
                  LEFT JOIN user u ON u.id = ta.user_id
                  LEFT JOIN individual i ON i.id = u.individual_id
                 WHERE ta.task_id = t.id AND ta.assignment_role = 'assignee' AND ta.is_current = 1
                 ORDER BY ta.assigned_at, ta.id) a) AS assignees_json
  FROM task t
  LEFT JOIN workstream_activity w ON w.id = t.workstream_activity_id
  LEFT JOIN lead el ON el.id = w.lead_id
  LEFT JOIN individual eli ON eli.id = el.individual_id
  LEFT JOIN client c ON c.id = t.client_id
  LEFT JOIN matter m ON m.id = t.matter_id
  LEFT JOIN user au ON au.id = t.assigned_to_user_id
  LEFT JOIN individual ai ON ai.id = au.individual_id
  LEFT JOIN user su ON su.id = t.lead_user_id
  LEFT JOIN individual si ON si.id = su.individual_id
  LEFT JOIN user cu ON cu.id = t.created_by_user_id
  LEFT JOIN individual ci ON ci.id = cu.individual_id`

/** The columns `update` writes, in bind order ?2 to ?16 (?1 is the id). */
function writeValues(row: TaskWrite): Array<string | number | null> {
  return [
    row.title,
    row.description,
    row.typeLabel,
    row.status,
    row.priority,
    row.clientId,
    row.matterId,
    row.supervisorUserId,
    row.billingValue,
    row.billingStatus,
    row.billingDescription,
    row.dueDate,
    row.completedAt,
    row.now,
    row.descriptionHtml,
  ]
}

export function createTaskQueries(db: D1Database): TaskQueries {
  async function run<T>(work: () => Promise<T>): Promise<T> {
    try {
      return await work()
    } catch (error) {
      throw new TasksUnavailableError(error)
    }
  }

  /**
   * The statements that make `assignees` the current set, safe under the UNIQUE rule, in this order:
   * 1. a user being removed who also has an older ended row (only rows from before this API) loses that older row,
   *    so ending the current one cannot make a second ended row;
   * 2. users left out have their current row ended (`is_current = 0`, `ended_at` set);
   * 3. a returning user's ended row is made current again (`ended_at` cleared, assigned again now);
   * 4. users with no row get a new one;
   * 5. `task.assigned_to_user_id` becomes the first assignee, or null.
   */
  function assigneeStatements(taskId: string, assignees: Array<{ id: string; userId: string }>, byUserId: string, now: string): D1PreparedStatement[] {
    const userIds = JSON.stringify(assignees.map((entry) => entry.userId))
    const entries = JSON.stringify(assignees)
    return [
      db
        .prepare(
          `DELETE FROM task_assignee
            WHERE task_id = ?1 AND assignment_role = 'assignee' AND is_current = 0
              AND user_id NOT IN (SELECT value FROM json_each(?2))
              AND user_id IN (SELECT ta.user_id FROM task_assignee ta WHERE ta.task_id = ?1 AND ta.assignment_role = 'assignee' AND ta.is_current = 1)`,
        )
        .bind(taskId, userIds),
      db
        .prepare(
          `UPDATE task_assignee SET is_current = 0, ended_at = ?3
            WHERE task_id = ?1 AND assignment_role = 'assignee' AND is_current = 1 AND user_id NOT IN (SELECT value FROM json_each(?2))`,
        )
        .bind(taskId, userIds, now),
      db
        .prepare(
          `UPDATE task_assignee SET is_current = 1, ended_at = NULL, assigned_at = ?3, assigned_by_user_id = ?4
            WHERE task_id = ?1 AND assignment_role = 'assignee' AND is_current = 0 AND user_id IN (SELECT value FROM json_each(?2))
              AND NOT EXISTS (SELECT 1 FROM task_assignee cur WHERE cur.task_id = ?1 AND cur.user_id = task_assignee.user_id
                                AND cur.assignment_role = 'assignee' AND cur.is_current = 1)`,
        )
        .bind(taskId, userIds, now, byUserId),
      db
        .prepare(
          `INSERT INTO task_assignee (id, task_id, user_id, assignment_role, assigned_by_user_id, assigned_at, ended_at, is_current)
           SELECT json_extract(e.value, '$.id'), ?1, json_extract(e.value, '$.userId'), 'assignee', ?4, ?3, NULL, 1
             FROM json_each(?2) e
            WHERE NOT EXISTS (SELECT 1 FROM task_assignee ta WHERE ta.task_id = ?1 AND ta.user_id = json_extract(e.value, '$.userId')
                                AND ta.assignment_role = 'assignee')`,
        )
        .bind(taskId, entries, now, byUserId),
      db.prepare('UPDATE task SET assigned_to_user_id = ?2, assigned_by_user_id = ?3, updated_at = ?4 WHERE id = ?1').bind(taskId, assignees[0]?.userId ?? null, byUserId, now),
    ]
  }

  /** The entry made for a client's task. Its first task is set by `joinStatements`, after the task is saved. */
  function newEntryStatements(entry: NewEntry, title: string, now: string): D1PreparedStatement[] {
    return [
      db
        .prepare(
          `INSERT INTO workstream_activity (id, wsid, client_id, lead_id, matter_id, subgroup, activity_at, subject, note_body, note_format,
             next_steps_json, task_id, assignee_user_id, assignee_label, visibility, performed_by_user_id, created_at, updated_at)
           VALUES (?1, ?2, ?3, NULL, ?4, 'Tasks', ?5, ?6, ?7, ?10, '[]', NULL, ?8,
             (SELECT COALESCE(NULLIF(TRIM(i.preferred_name), ''), NULLIF(TRIM(COALESCE(i.first_name, '') || ' ' || COALESCE(i.last_name, '')), ''), u.email)
                FROM user u LEFT JOIN individual i ON i.id = u.individual_id WHERE u.id = ?8),
             'internal', ?9, ?5, ?5)`,
        )
        .bind(entry.id, entry.wsid, entry.clientId, entry.matterId, now, title, entry.note, entry.assigneeUserId, entry.byUserId, entry.noteIsHtml ? 'html' : 'plain'),
      auditStatement(db, entry.audit),
    ]
  }

  /** A task is put on an entry: the entry gets the Task type when it lacks it, and its first task. */
  function joinStatements(entryId: string, taskId: string, now: string): D1PreparedStatement[] {
    return [
      db
        .prepare(
          `INSERT OR IGNORE INTO workstream_activity_type (activity_id, subgroup, created_at)
           SELECT w.id, 'Tasks', ?2 FROM workstream_activity w WHERE w.id = ?1 AND w.subgroup <> 'Tasks'`,
        )
        .bind(entryId, now),
      db.prepare('UPDATE workstream_activity SET task_id = COALESCE(task_id, ?2), updated_at = ?3 WHERE id = ?1').bind(entryId, taskId, now),
    ]
  }

  /** What a task's change does to its entry (`EntryChange`), run before the task's own update. */
  function entryStatements(row: TaskWrite, change: EntryChange): D1PreparedStatement[] {
    const statements: D1PreparedStatement[] = []
    if (change.renameFrom !== undefined) {
      statements.push(
        db
          .prepare(
            `UPDATE workstream_activity SET subject = ?2, updated_at = ?4
              WHERE id = ?1 AND subject = ?3 AND (SELECT COUNT(*) FROM task s WHERE s.workstream_activity_id = ?1) = 1`,
          )
          .bind(change.entryId, row.title, change.renameFrom, row.now),
      )
    }
    if (change.moveTo) {
      statements.push(
        db.prepare('UPDATE workstream_activity SET client_id = ?2, matter_id = ?3, updated_at = ?4 WHERE id = ?1').bind(change.entryId, change.moveTo.clientId, change.moveTo.matterId, row.now),
        db.prepare('UPDATE task SET client_id = ?2, matter_id = ?3, updated_at = ?4 WHERE workstream_activity_id = ?1').bind(change.entryId, change.moveTo.clientId, change.moveTo.matterId, row.now),
      )
    }
    if (change.leave) {
      statements.push(
        db.prepare('UPDATE task SET workstream_activity_id = NULL WHERE id = ?1').bind(row.id),
        // The entry's first task is now its oldest one left, or none.
        db
          .prepare(
            `UPDATE workstream_activity SET updated_at = ?3,
                    task_id = (SELECT s.id FROM task s WHERE s.workstream_activity_id = ?1 ORDER BY s.created_at, s.rowid LIMIT 1)
              WHERE id = ?1 AND task_id = ?2`,
          )
          .bind(change.entryId, row.id, row.now),
      )
    }
    return statements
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
        where.push(`t.status IN (SELECT value FROM json_each(${bind(JSON.stringify(filter.statuses))}))`)
        if (filter.clientId) where.push(`t.client_id = ${bind(filter.clientId)}`)
        if (filter.matterId) where.push(`t.matter_id = ${bind(filter.matterId)}`)
        if (filter.assigneeUserId) {
          // A current assignee row, or (for a task with none) the single assigned_to_user_id, as the reply shows it.
          const user = bind(filter.assigneeUserId)
          where.push(
            `(EXISTS (SELECT 1 FROM task_assignee ta WHERE ta.task_id = t.id AND ta.user_id = ${user} AND ta.assignment_role = 'assignee' AND ta.is_current = 1)
              OR (t.assigned_to_user_id = ${user} AND NOT EXISTS (SELECT 1 FROM task_assignee tb WHERE tb.task_id = t.id AND tb.assignment_role = 'assignee' AND tb.is_current = 1)))`,
          )
        }
        if (cursor) {
          const due = bind(cursor.dueKey)
          const at = bind(cursor.createdAt)
          where.push(`(COALESCE(t.due_date, '${NO_DUE_DATE}') > ${due} OR (COALESCE(t.due_date, '${NO_DUE_DATE}') = ${due} AND (t.created_at < ${at} OR (t.created_at = ${at} AND t.id < ${bind(cursor.id)}))))`)
        }
        const sql = `${TASK_SELECT} WHERE ${where.join(' AND ')} ORDER BY COALESCE(t.due_date, '${NO_DUE_DATE}') ASC, t.created_at DESC, t.id DESC LIMIT ${bind(limit + 1)}`
        return (await db.prepare(sql).bind(...values).all<TaskRow>()).results ?? []
      }),

    task: (taskId) => run(() => db.prepare(`${TASK_SELECT} WHERE t.id = ?1 LIMIT 1`).bind(taskId).first<TaskRow>()),

    ofEntries: (activityIds) =>
      run(async () => {
        if (!activityIds.length) return []
        const sql = `${TASK_SELECT} WHERE t.workstream_activity_id IN (SELECT value FROM json_each(?1)) ORDER BY t.created_at, t.rowid`
        return (await db.prepare(sql).bind(JSON.stringify(activityIds)).all<TaskRow>()).results ?? []
      }),

    entry: (wsid) => run(() => db.prepare('SELECT id, wsid, client_id, lead_id, matter_id FROM workstream_activity WHERE wsid = ?1 LIMIT 1').bind(wsid).first<EntryRow>()),

    generalMatter: (clientId) =>
      run(async () => {
        const row = await db
          .prepare(
            `SELECT m.id FROM matter m
              WHERE m.matter_number LIKE '%.0' AND EXISTS (SELECT 1 FROM matter_party mp WHERE mp.matter_id = m.id AND mp.client_id = ?1 AND mp.is_primary_client = 1)
              ORDER BY m.created_at LIMIT 1`,
          )
          .bind(clientId)
          .first<{ id: string }>()
        return row?.id ?? null
      }),

    clientExists: (clientId) => run(async () => Boolean(await db.prepare('SELECT 1 AS found FROM client WHERE id = ?1 LIMIT 1').bind(clientId).first())),

    matter: (matterId) =>
      run(() =>
        db
          .prepare(
            `SELECT m.id,
                    (SELECT mp.client_id FROM matter_party mp WHERE mp.matter_id = m.id AND mp.is_primary_client = 1 AND mp.client_id IS NOT NULL
                      ORDER BY mp.added_date, mp.id LIMIT 1) AS primary_client_id
               FROM matter m WHERE m.id = ?1 LIMIT 1`,
          )
          .bind(matterId)
          .first<{ id: string; primary_client_id: string | null }>(),
      ),

    isPrimaryClientMatter: (clientId, matterId) =>
      run(async () =>
        Boolean(await db.prepare('SELECT 1 AS found FROM matter_party mp WHERE mp.matter_id = ?2 AND mp.client_id = ?1 AND mp.is_primary_client = 1 LIMIT 1').bind(clientId, matterId).first()),
      ),

    activeStaffUsers: (userIds) =>
      run(async () => {
        if (!userIds.length) return []
        const rows = await db
          .prepare("SELECT u.id FROM user u WHERE u.id IN (SELECT value FROM json_each(?1)) AND u.is_active = 1 AND COALESCE(u.role, '') NOT IN ('client', 'external_cpa')")
          .bind(JSON.stringify(userIds))
          .all<{ id: string }>()
        return (rows.results ?? []).map((row) => row.id)
      }),

    async insert(row, audit) {
      try {
        await db.batch([
          ...(row.newEntry ? newEntryStatements(row.newEntry, row.title, row.now) : []),
          db
            .prepare(
              `INSERT INTO task (id, title, description, type_label, status, priority, client_id, matter_id, lead_user_id,
                 billing_value, billing_status, billing_description, due_date, completed_at, created_at, updated_at,
                 assigned_to_user_id, assigned_by_user_id, created_by_user_id, workstream_activity_wsid, project_identifier, workstream_activity_id, description_html)
               VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?15, NULL, ?17, ?17, NULL, NULL, ?18, ?16)`,
            )
            .bind(row.id, ...writeValues(row), row.createdByUserId, row.entryId),
          ...(row.entryId ? joinStatements(row.entryId, row.id, row.now) : []),
          ...assigneeStatements(row.id, row.assignees, row.createdByUserId, row.now),
          auditStatement(db, audit),
        ])
        return true
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        if (PUBLIC_ID_TAKEN.test(message)) return false
        throw new TasksUnavailableError(error)
      }
    },

    async update(row, audit, entry) {
      try {
        await db.batch([
          ...(entry?.create ? newEntryStatements(entry.create, row.title, row.now) : []),
          ...(entry ? entryStatements(row, entry) : []),
          db
            .prepare(
              `UPDATE task SET title = ?2, description = ?3, type_label = ?4, status = ?5, priority = ?6, client_id = ?7, matter_id = ?8,
                 lead_user_id = ?9, billing_value = ?10, billing_status = ?11, billing_description = ?12,
                 due_date = ?13, completed_at = ?14, updated_at = ?15, description_html = ?16
               WHERE id = ?1`,
            )
            .bind(row.id, ...writeValues(row)),
          ...(entry?.create ? [db.prepare('UPDATE task SET workstream_activity_id = ?2 WHERE id = ?1').bind(row.id, entry.entryId), ...joinStatements(entry.entryId, row.id, row.now)] : []),
          auditStatement(db, audit),
        ])
        return true
      } catch (error) {
        if (PUBLIC_ID_TAKEN.test(error instanceof Error ? error.message : String(error))) return false
        throw new TasksUnavailableError(error)
      }
    },

    async replaceAssignees(taskId, assignees, byUserId, now, audit) {
      await run(() => db.batch([...assigneeStatements(taskId, assignees, byUserId, now), auditStatement(db, audit)]))
    },

    notes: (taskId) =>
      run(async () => {
        const sql = `SELECT n.id, n.body, n.author_user_id, u.email AS author_email, i.preferred_name AS author_preferred_name,
                            i.first_name AS author_first_name, i.last_name AS author_last_name, n.created_at
                       FROM task_note n
                       LEFT JOIN user u ON u.id = n.author_user_id
                       LEFT JOIN individual i ON i.id = u.individual_id
                      WHERE n.task_id = ?1
                      ORDER BY n.created_at DESC, n.id DESC
                      LIMIT 500`
        return (await db.prepare(sql).bind(taskId).all<TaskNoteRow>()).results ?? []
      }),

    async insertNote(row, audit) {
      await run(() =>
        db.batch([
          db.prepare('INSERT INTO task_note (id, task_id, body, author_user_id, created_at) VALUES (?1, ?2, ?3, ?4, ?5)').bind(row.id, row.taskId, row.body, row.authorUserId, row.now),
          auditStatement(db, audit),
        ]),
      )
    },
  }
}

/** The queries for this request, or null when the `krhomebase` binding is missing. */
export function taskQueriesFor(env: { krhomebase?: D1Database } | undefined): TaskQueries | null {
  return env?.krhomebase ? createTaskQueries(env.krhomebase) : null
}
