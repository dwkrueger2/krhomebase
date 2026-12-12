// file: apps/api/src/features/ai-connector/queries.ts
/**
 * The only file of the AI connector area that talks to D1 (`test/databaseAccess.test.ts` checks this). It reads and
 * writes `ai_connector_key` and `ai_connector_entry` (migrations 159, 161 and 162 in
 * `docs/Schema_9.0/migrations/`), reads `kr_session` to learn whether a key's
 * owner is signed in, reads clients and matters for the AI's client search, and removes the entries of a wipe.
 * WorkStream entries are saved by the WorkStream rules (`createActivity`), never here.
 *
 * Every write is one `db.batch` with its `audit_log` row. A missing table (the migration not applied) or an unreachable
 * database throws `AiConnectorUnavailableError`; the routes answer 503 `AI_CONNECTOR_UNAVAILABLE`.
 */

import { auditStatement, type AuditEntry } from '../../platform/queries.ts'

/** Thrown when the AI connector tables cannot be read or written. */
export class AiConnectorUnavailableError extends Error {
  constructor(cause: unknown) {
    super(`AI_CONNECTOR_UNAVAILABLE: ${cause instanceof Error ? cause.message : String(cause)}`)
    this.name = 'AiConnectorUnavailableError'
  }
}

/** One key with its owner's name pieces and its entry counts. */
export interface KeyRow {
  id: string
  user_id: string
  label: string
  token_hint: string
  created_at: string
  expires_at: string
  revoked_at: string | null
  revoked_reason: string | null
  last_used_at: string | null
  refusals_since: string | null
  refusal_count: number
  /** Migration 162: the skill downloaded with it, and what last used it. */
  skill_downloaded: string | null
  last_app: string | null
  last_skill_version: string | null
  /** The key made to replace this one, unless that one was revoked before it was ever used. */
  replaced_by: string | null
  entry_count: number
  entries_last_hour: number
  entries_last_day: number
  owner_email: string | null
  owner_role: string | null
  owner_active: number | null
  preferred_name: string | null
  first_name: string | null
  last_name: string | null
}

/** One open session of a key's owner, for the signed-in rule. */
export interface OwnerSessionRow {
  last_seen_at: string | null
  session_preference: string | null
}

/** One client found by the AI's search, with its open matters as JSON. */
export interface ClientMatchRow {
  id: string
  client_number: string
  display_name: string
  matters_json: string | null
}

/** One entry a key made, with what a person has done to it since. */
export interface KeyEntryRow {
  activity_id: string
  wsid: string
  client_id: string | null
  client_number: string | null
  client_name: string | null
  subgroup: string
  subject: string
  created_at: string
  updated_at: string | null
  comment_count: number
  time_entry_count: number
  task_count: number
}

export interface NewKey {
  id: string
  userId: string
  label: string
  tokenHash: string
  tokenHint: string
  createdAt: string
  expiresAt: string
  /** Update skill: the key this one replaces, and when that key stops if this one is never used. */
  replaces?: { keyId: string; endsAt: string } | null
  /** Checked again as it is saved, so two presses at once cannot make two keys of one label. */
  labelMustBeNew: boolean
}

export interface AiConnectorQueries {
  /** One person's keys (or everyone's with `userId` null), newest first, counted at `now`. */
  keys(userId: string | null, now: string): Promise<KeyRow[]>
  /** The person's preferred or first name, for the suggested label; null when none is saved. */
  firstName(userId: string): Promise<string | null>
  /** Every label the person has (revoked and ended keys too), for the suggested label's number and the one-label rule. */
  ownLabels(userId: string): Promise<string[]>
  /** One key by id, counted at `now`. */
  keyById(keyId: string, now: string): Promise<KeyRow | null>
  /** One key by the SHA-256 of the key, counted at `now`. */
  keyByHash(tokenHash: string, now: string): Promise<KeyRow | null>
  /** How many of the person's keys are open (not revoked, not ended) at `now`, and how many of those are being replaced. */
  openKeyCount(userId: string, now: string): Promise<{ open: number; beingReplaced: number }>
  /** Saves a key; false (nothing saved) when `labelMustBeNew` and the person already has that label. */
  insertKey(row: NewKey, audit: AuditEntry): Promise<boolean>
  /** Deletes a key that has no entries; false when it has one (or is gone). The audit log keeps what it was. */
  deleteKey(keyId: string, audit: AuditEntry): Promise<boolean>
  /** Revokes a key still open; false when it already was. */
  revokeKey(keyId: string, reason: 'owner' | 'super_admin' | 'runaway', now: string, audit: AuditEntry): Promise<boolean>
  /** Marks the key used now, by this app and skill version; a null app or version keeps the one saved before. */
  recordUse(keyId: string, now: string, app: string | null, skillVersion: string | null): Promise<void>
  /** The keys not revoked yet that this key replaces, directly or through the keys between them. */
  olderOpenKeys(keyId: string): Promise<string[]>
  /** Revokes a key because a newer one, now used, replaces it; nothing happens when it was revoked already. */
  retireKey(keyId: string, replacedBy: string, now: string, audit: AuditEntry): Promise<void>
  /** Saves the version of the skill downloaded with the key. */
  recordSkillDownload(keyId: string, skillVersion: string, audit: AuditEntry): Promise<void>
  /**
   * Counts one refused call: a new hour starts at 1. Answers the count after it. No audit row: nothing a person made
   * changed, and the runaway stop writes its own.
   */
  countRefusal(keyId: string, now: string, hourAgo: string): Promise<number>
  /** The open sessions of a person (not revoked, not expired), with their session preference. */
  ownerSessions(userId: string, now: string): Promise<OwnerSessionRow[]>
  /** Clients by number or name (active, not another person's practice account), with their open matters. */
  searchClients(text: string, viewerUserId: string, limit: number): Promise<ClientMatchRow[]>
  /** One client by id or client number (not another person's practice account). */
  clientByIdOrNumber(value: string, viewerUserId: string): Promise<{ id: string; client_number: string; display_name: string } | null>
  /** One matter of the client by id or matter number (the client is a party to it). */
  matterOfClient(clientId: string, value: string): Promise<{ id: string; matter_number: string } | null>
  /** The entry a key already saved with this request key, or null. */
  entryByRequestKey(keyId: string, requestKey: string): Promise<{ wsid: string; client_number: string | null; client_name: string | null; matter_number: string | null; links_json: string | null } | null>
  /** The entries a key made (at or after `since` when given), newest first, at most 500. */
  keyEntries(keyId: string, since: string | null): Promise<KeyEntryRow[]>
  /** Removes the entries (only those still unchanged and the key's own), each with its audit row, and one row for the wipe. */
  removeEntries(keyId: string, entries: ReadonlyArray<{ activityId: string; audit: AuditEntry }>, wipeAudit: AuditEntry): Promise<void>
}

/** The counts of a key, at `?1` (now) and `?2` (an hour ago) and `?3` (a day ago). */
const KEY_SELECT = `SELECT k.id, k.user_id, k.label, k.token_hint, k.created_at, k.expires_at, k.revoked_at, k.revoked_reason,
       k.last_used_at, k.refusals_since, k.refusal_count, k.skill_downloaded, k.last_app, k.last_skill_version,
       (SELECT r.id FROM ai_connector_key r WHERE r.id = k.replaced_by_key_id AND (r.revoked_at IS NULL OR r.last_used_at IS NOT NULL)) AS replaced_by,
       (SELECT COUNT(*) FROM ai_connector_entry e WHERE e.key_id = k.id) AS entry_count,
       (SELECT COUNT(*) FROM ai_connector_entry e WHERE e.key_id = k.id AND e.created_at > ?2) AS entries_last_hour,
       (SELECT COUNT(*) FROM ai_connector_entry e WHERE e.key_id = k.id AND e.created_at > ?3) AS entries_last_day,
       u.email AS owner_email, u.role AS owner_role, u.is_active AS owner_active,
       i.preferred_name, i.first_name, i.last_name
  FROM ai_connector_key k
  LEFT JOIN [user] u ON u.id = k.user_id
  LEFT JOIN individual i ON i.id = u.individual_id`

/**
 * An `audit_log` row inserted only when the statement just before it in the batch changed a row (`changes() = 1`, as
 * the clock-out guard of `timekeeping/queries.ts`), so a write that did nothing leaves no audit row. Columns as
 * `auditStatement`.
 */
function guardedAuditStatement(db: D1Database, entry: AuditEntry): D1PreparedStatement {
  return db
    .prepare(
      `INSERT INTO audit_log (id, request_id, actor_user_id, actor_email, actor_role, source, resource, action, target_table, target_id,
         matter_id, client_id, previous_json, new_json, idempotency_key, success, error_message, created_at)
       SELECT ?1, ?2, ?3, ?4, ?5, 'krhomebase-api', ?6, ?7, ?8, ?9, NULL, ?10, NULL, ?11, NULL, 1, NULL, ?12
        WHERE changes() = 1`,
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
    )
}

/** An hour and a day before `now` (ISO text). */
function windows(now: string): [string, string] {
  const at = Date.parse(now)
  return [new Date(at - 3_600_000).toISOString(), new Date(at - 86_400_000).toISOString()]
}

export function createAiConnectorQueries(db: D1Database): AiConnectorQueries {
  async function run<T>(work: () => Promise<T>): Promise<T> {
    try {
      return await work()
    } catch (error) {
      throw new AiConnectorUnavailableError(error)
    }
  }

  return {
    keys: (userId, now) =>
      run(async () => {
        const [hourAgo, dayAgo] = windows(now)
        const result = await db
          .prepare(`${KEY_SELECT} WHERE (?4 IS NULL OR k.user_id = ?4) ORDER BY k.created_at DESC, k.id LIMIT 500`)
          .bind(now, hourAgo, dayAgo, userId)
          .all<KeyRow>()
        return result.results ?? []
      }),

    firstName: (userId) =>
      run(async () => {
        const row = await db
          .prepare('SELECT i.preferred_name, i.first_name FROM user u LEFT JOIN individual i ON i.id = u.individual_id WHERE u.id = ?1 LIMIT 1')
          .bind(userId)
          .first<{ preferred_name: string | null; first_name: string | null }>()
        return row?.preferred_name?.trim() || row?.first_name?.trim() || null
      }),

    ownLabels: (userId) =>
      run(async () => {
        const result = await db.prepare('SELECT label FROM ai_connector_key WHERE user_id = ?1').bind(userId).all<{ label: string }>()
        return (result.results ?? []).map((row) => row.label)
      }),

    keyById: (keyId, now) =>
      run(() => {
        const [hourAgo, dayAgo] = windows(now)
        return db.prepare(`${KEY_SELECT} WHERE k.id = ?4 LIMIT 1`).bind(now, hourAgo, dayAgo, keyId).first<KeyRow>()
      }),

    keyByHash: (tokenHash, now) =>
      run(() => {
        const [hourAgo, dayAgo] = windows(now)
        return db.prepare(`${KEY_SELECT} WHERE k.token_hash = ?4 LIMIT 1`).bind(now, hourAgo, dayAgo, tokenHash).first<KeyRow>()
      }),

    openKeyCount: (userId, now) =>
      run(async () => {
        const row = await db
          .prepare(
            `SELECT COUNT(*) AS n,
                    SUM(EXISTS (SELECT 1 FROM ai_connector_key r WHERE r.id = k.replaced_by_key_id AND (r.revoked_at IS NULL OR r.last_used_at IS NOT NULL))) AS replaced
               FROM ai_connector_key k WHERE k.user_id = ?1 AND k.revoked_at IS NULL AND k.expires_at > ?2`,
          )
          .bind(userId, now)
          .first<{ n: number; replaced: number | null }>()
        return { open: Number(row?.n ?? 0), beingReplaced: Number(row?.replaced ?? 0) }
      }),

    insertKey: (row, audit) =>
      run(async () => {
        const results = await db.batch([
          db
            .prepare(
              `INSERT INTO ai_connector_key (id, user_id, label, token_hash, token_hint, created_at, expires_at, refusal_count)
               SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, 0
                WHERE ?8 = 0 OR NOT EXISTS (SELECT 1 FROM ai_connector_key k WHERE k.user_id = ?2 AND lower(k.label) = lower(?3))`,
            )
            .bind(row.id, row.userId, row.label, row.tokenHash, row.tokenHint, row.createdAt, row.expiresAt, row.labelMustBeNew ? 1 : 0),
          // Right after the insert: it is written only when the insert was (`changes()`).
          guardedAuditStatement(db, audit),
          // The key it replaces names it, and ends sooner, never later.
          ...(row.replaces
            ? [
                db
                  .prepare(
                    `UPDATE ai_connector_key SET replaced_by_key_id = ?4, expires_at = MIN(expires_at, ?2)
                      WHERE id = ?1 AND user_id = ?3 AND EXISTS (SELECT 1 FROM ai_connector_key n WHERE n.id = ?4)`,
                  )
                  .bind(row.replaces.keyId, row.replaces.endsAt, row.userId, row.id),
              ]
            : []),
        ])
        return Number(results[0]?.meta?.changes ?? 0) === 1
      }),

    deleteKey: (keyId, audit) =>
      run(async () => {
        const results = await db.batch([
          // Its entries would be unlinked with it (ON DELETE CASCADE), so an entry saved a moment ago keeps the key.
          db.prepare('DELETE FROM ai_connector_key WHERE id = ?1 AND NOT EXISTS (SELECT 1 FROM ai_connector_entry e WHERE e.key_id = ?1)').bind(keyId),
          guardedAuditStatement(db, audit),
        ])
        return Number(results[0]?.meta?.changes ?? 0) === 1
      }),

    revokeKey: (keyId, reason, now, audit) =>
      run(async () => {
        const results = await db.batch([
          db.prepare('UPDATE ai_connector_key SET revoked_at = ?2, revoked_reason = ?3 WHERE id = ?1 AND revoked_at IS NULL').bind(keyId, now, reason),
          // The audit row only when the key was revoked by this batch.
          guardedAuditStatement(db, audit),
        ])
        return Number(results[0]?.meta?.changes ?? 0) === 1
      }),

    recordUse: (keyId, now, app, skillVersion) =>
      run(async () => {
        await db
          .prepare('UPDATE ai_connector_key SET last_used_at = ?2, last_app = COALESCE(?3, last_app), last_skill_version = COALESCE(?4, last_skill_version) WHERE id = ?1')
          .bind(keyId, now, app, skillVersion)
          .run()
      }),

    olderOpenKeys: (keyId) =>
      run(async () => {
        // UNION (not UNION ALL) ends the walk even if two rows ever pointed at each other.
        const result = await db
          .prepare(
            `WITH RECURSIVE older(id) AS (
               SELECT id FROM ai_connector_key WHERE replaced_by_key_id = ?1
               UNION
               SELECT k.id FROM ai_connector_key k JOIN older o ON k.replaced_by_key_id = o.id
             )
             SELECT k.id FROM ai_connector_key k JOIN older o ON o.id = k.id WHERE k.revoked_at IS NULL AND k.id <> ?1`,
          )
          .bind(keyId)
          .all<{ id: string }>()
        return (result.results ?? []).map((row) => row.id)
      }),

    retireKey: (keyId, replacedBy, now, audit) =>
      run(async () => {
        await db.batch([
          // Names the key in use, so a key replaced twice still reads as replaced when the one between was never used.
          db.prepare("UPDATE ai_connector_key SET revoked_at = ?2, revoked_reason = 'owner', replaced_by_key_id = ?3 WHERE id = ?1 AND revoked_at IS NULL").bind(keyId, now, replacedBy),
          guardedAuditStatement(db, audit),
        ])
      }),

    recordSkillDownload: (keyId, skillVersion, audit) =>
      run(async () => {
        await db.batch([db.prepare('UPDATE ai_connector_key SET skill_downloaded = ?2 WHERE id = ?1').bind(keyId, skillVersion), auditStatement(db, audit)])
      }),

    countRefusal: (keyId, now, hourAgo) =>
      run(async () => {
        const row = await db
          .prepare(
            `UPDATE ai_connector_key
                SET refusal_count = CASE WHEN refusals_since IS NOT NULL AND refusals_since > ?3 THEN refusal_count + 1 ELSE 1 END,
                    refusals_since = CASE WHEN refusals_since IS NOT NULL AND refusals_since > ?3 THEN refusals_since ELSE ?2 END
              WHERE id = ?1
          RETURNING refusal_count`,
          )
          .bind(keyId, now, hourAgo)
          .first<{ refusal_count: number }>()
        return Number(row?.refusal_count ?? 0)
      }),

    ownerSessions: (userId, now) =>
      run(async () => {
        const result = await db
          .prepare(
            `SELECT s.last_seen_at, p.value_json AS session_preference
               FROM kr_session s
               LEFT JOIN user_preference p ON p.user_id = s.user_id AND p.preference_key = 'session'
              WHERE s.user_id = ?1 AND s.revoked_at IS NULL AND s.expires_at > ?2
              ORDER BY s.last_seen_at DESC
              LIMIT 20`,
          )
          .bind(userId, now)
          .all<OwnerSessionRow>()
        return result.results ?? []
      }),

    searchClients: (text, viewerUserId, limit) =>
      run(async () => {
        const result = await db
          .prepare(
            `SELECT c.id, c.client_number, c.display_name,
                    (SELECT json_group_array(json_object('matterId', m.id, 'matterNumber', m.matter_number, 'title', m.title))
                       FROM (SELECT m.id, m.matter_number, m.title FROM matter m
                              WHERE m.closed_date IS NULL
                                AND EXISTS (SELECT 1 FROM matter_party mp WHERE mp.matter_id = m.id AND mp.client_id = c.id AND mp.is_primary_client = 1)
                              ORDER BY CASE WHEN m.matter_number LIKE '%.0' THEN 0 ELSE 1 END, m.matter_number
                              LIMIT 12) m) AS matters_json
               FROM client c
              WHERE c.status = 'active'
                -- A practice account (docs/19) only for its owner.
                AND (COALESCE(c.is_practice, 0) = 0 OR c.practice_owner_user_id = ?2)
                AND (c.client_number = ?1 OR c.display_name LIKE '%' || ?4 || '%' ESCAPE '\\')
              ORDER BY CASE WHEN c.client_number = ?1 THEN 0 WHEN c.display_name LIKE ?4 || '%' ESCAPE '\\' THEN 1 ELSE 2 END,
                       c.display_name, c.client_number
              LIMIT ?3`,
          )
          .bind(text, viewerUserId, limit, text.replace(/[\\%_]/g, (ch) => `\\${ch}`))
          .all<ClientMatchRow>()
        return result.results ?? []
      }),

    clientByIdOrNumber: (value, viewerUserId) =>
      run(() =>
        db
          .prepare(
            `SELECT id, client_number, display_name FROM client
              WHERE (id = ?1 OR client_number = ?1)
                AND (COALESCE(is_practice, 0) = 0 OR practice_owner_user_id = ?2)
              LIMIT 1`,
          )
          .bind(value, viewerUserId)
          .first<{ id: string; client_number: string; display_name: string }>(),
      ),

    matterOfClient: (clientId, value) =>
      run(() =>
        db
          .prepare(
            `SELECT m.id, m.matter_number FROM matter m
              WHERE (m.id = ?2 OR m.matter_number = ?2)
                AND EXISTS (SELECT 1 FROM matter_party mp WHERE mp.matter_id = m.id AND mp.client_id = ?1 AND mp.is_primary_client = 1)
              LIMIT 1`,
          )
          .bind(clientId, value)
          .first<{ id: string; matter_number: string }>(),
      ),

    entryByRequestKey: (keyId, requestKey) =>
      run(() =>
        db
          .prepare(
            `SELECT w.wsid, c.client_number, c.display_name AS client_name, m.matter_number, e.links_json
               FROM ai_connector_entry e
               JOIN workstream_activity w ON w.id = e.activity_id
               LEFT JOIN client c ON c.id = w.client_id
               LEFT JOIN matter m ON m.id = w.matter_id
              WHERE e.key_id = ?1 AND e.request_key = ?2
              LIMIT 1`,
          )
          .bind(keyId, requestKey)
          .first<{ wsid: string; client_number: string | null; client_name: string | null; matter_number: string | null; links_json: string | null }>(),
      ),

    keyEntries: (keyId, since) =>
      run(async () => {
        const result = await db
          .prepare(
            `SELECT e.activity_id, w.wsid, w.client_id, c.client_number, c.display_name AS client_name, w.subgroup, w.subject,
                    e.created_at, w.updated_at,
                    (SELECT COUNT(*) FROM workstream_activity_comment wc WHERE wc.workstream_activity_id = w.id) AS comment_count,
                    (SELECT COUNT(*) FROM time_entry te WHERE te.workstream_activity_id = w.id) AS time_entry_count,
                    (CASE WHEN w.task_id IS NOT NULL THEN 1 ELSE 0 END)
                      + (SELECT COUNT(*) FROM task t WHERE t.workstream_activity_id = w.id) AS task_count
               FROM ai_connector_entry e
               JOIN workstream_activity w ON w.id = e.activity_id
               LEFT JOIN client c ON c.id = w.client_id
              WHERE e.key_id = ?1 AND (?2 IS NULL OR e.created_at >= ?2)
              ORDER BY e.created_at DESC, e.activity_id
              LIMIT 500`,
          )
          .bind(keyId, since)
          .all<KeyEntryRow>()
        return result.results ?? []
      }),

    removeEntries: (keyId, entries, wipeAudit) =>
      run(async () => {
        await db.batch([
          ...entries.flatMap(({ activityId, audit }) => [
            // Only an entry this key made that no one has changed since (the rule of rules.ts, read again here).
            db
              .prepare(
                `DELETE FROM workstream_activity
                  WHERE id = ?1
                    AND EXISTS (SELECT 1 FROM ai_connector_entry e WHERE e.activity_id = ?1 AND e.key_id = ?2)
                    AND (updated_at IS NULL OR updated_at = created_at)
                    AND task_id IS NULL
                    AND NOT EXISTS (SELECT 1 FROM workstream_activity_comment wc WHERE wc.workstream_activity_id = ?1)
                    AND NOT EXISTS (SELECT 1 FROM time_entry te WHERE te.workstream_activity_id = ?1)
                    AND NOT EXISTS (SELECT 1 FROM task t WHERE t.workstream_activity_id = ?1)`,
              )
              .bind(activityId, keyId),
            // Its audit row only when the DELETE above removed it.
            guardedAuditStatement(db, audit),
          ]),
          auditStatement(db, wipeAudit),
        ])
      }),
  }
}

export function aiConnectorQueriesFor(env: { krhomebase?: D1Database } | undefined): AiConnectorQueries | null {
  return env?.krhomebase ? createAiConnectorQueries(env.krhomebase) : null
}
