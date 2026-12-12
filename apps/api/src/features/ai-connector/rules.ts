// file: apps/api/src/features/ai-connector/rules.ts
/**
 * The rules of AI connector keys (API patch 135, migration 159; plan `docs/24_AI_Connector_Plan.md`; the requester,
 * Dec 10, 2026; shapes and limits in `packages/contracts/src/aiConnector.ts`).
 *
 * **Keys.** Each staff member makes their own (at most `AI_KEY_MAX_OPEN` open). The key is `krai_` and 43 base64url
 * characters (32 random bytes); it is answered once and only its SHA-256 is stored, with its last four characters. Its
 * owner or a super admin revokes it; nobody can see it again.
 *
 * **A connector call** (`authenticateKey`) is allowed only when the key is known, not revoked and not ended, its owner
 * is an active staff user (`WORKSTREAM_ROLES`), and the owner is **signed in now** (the requester's rule: "only work
 * while I'm logged in", so the person sees the entries arrive). Signed in is the rule of `scripts/activeSessions.ts`: a
 * `kr_session` row not revoked and not expired, seen within the person's own idle limit (preference
 * `session.autoLogoutMinutes`, default 60).
 *
 * **An entry** (`addEntry`) is saved by the WorkStream rules (`createActivity`) as the key's owner, with the key and the
 * AI's request key linked in the same batch, so a retry answers the entry already saved (`created: false`). A client is
 * required; the matter is the one named, else the client's `.0`. Only Emails, PhoneCalls and Notes; plain text only;
 * the time not in the future and at most 7 days back. Never: edit, delete, read other entries, tasks, email, leads.
 *
 * **Limits.** `AI_KEY_HOURLY_LIMIT` and `AI_KEY_DAILY_LIMIT` entries (429 `AI_KEY_LIMIT`), counted from the key's
 * entries that still exist. Every refusal after the key is known counts toward the runaway stop: the
 * `AI_KEY_RUNAWAY_REFUSALS`th in an hour revokes the key (reason `runaway`).
 *
 * **Update skill** (`createKey` with `replaces`; the requester, Dec 12, 2026). A key cannot be shown twice, so a skill is
 * updated with a new key of the same label. The older key works until the new one is first used (`recordCall` then revokes
 * it), and at most `AI_KEY_REPLACE_DAYS` days. Only the key's owner may do this, never a super admin: the answer holds a
 * working key in the owner's name. While it is being replaced, a key is not counted among the open ones.
 *
 * **One label, one key** (`createKey`; the requester, Dec 12, 2026: "I don't want duplicate keys names"). A person's
 * labels are all different, revoked and ended keys counted (409 `AI_KEY_LABEL_TAKEN`; contracts `aiKeyLabelTaken`). Only
 * Update skill repeats one: the label of the key it replaces.
 *
 * **Delete** (`deleteKey`; the same day). A key with no entries may be deleted by whoever may revoke it, and its label is
 * free again. A key with entries is only revoked: its entries show its label. The audit log keeps what was deleted.
 *
 * **Who uses a key** (`recordCall`). Every call that passes the checks saves when, which app (`AI_APP_HEADER`, set by the
 * connector Worker) and the version of a downloaded skill, for the Skill column. A failure to save it never stops the call.
 *
 * **Wipe** (`wipeEntries`). The report lists the key's entries: those a person changed since (edited, commented, a time
 * entry or a task made from it) are kept, and the rest are removed when confirmed, each with its own `workstream`
 * audit row (so open screens refresh through the change feed) and one `AI_WIPE` row. The delete checks the same rule
 * again in SQL, so an entry changed between the report and the press is kept.
 *
 * Nothing here logs a key, a subject or a note.
 */

import {
  AI_CLIENT_SEARCH_MAX,
  AI_CONNECTOR_GATEWAY,
  AI_CONNECTOR_ORIGIN,
  AI_CONNECTOR_SKILL_VERSION,
  AI_CONNECTOR_TYPES,
  AI_ENTRY_MAX_DAYS_BACK,
  AI_KEY_DAILY_LIMIT,
  AI_KEY_DEFAULT_DAYS,
  AI_KEY_HOURLY_LIMIT,
  AI_KEY_LABEL_MAX,
  AI_KEY_MAX_OPEN,
  AI_KEY_PREFIX,
  AI_KEY_REPLACE_DAYS,
  AI_KEY_RUNAWAY_REFUSALS,
  AiKeyApp,
  aiKeyLabelForm,
  aiKeyLabelTaken,
  aiKeyState,
  aiKeyWipeWindow,
  aiNoteCodeKey,
  aiNoteHtml,
  aiSkillNotice,
  checkAiEntryLinks,
  findAiNoteCodes,
  readAiEntryLinks,
  suggestedAiKeyLabel,
  AI_KEY_WIPE_AFTER_END_DAYS,
  DEFAULT_USER_PREFERENCES,
  type AiClientSearchData,
  type AiConnectorWhoData,
  type AiEntryBody,
  type AiEntryData,
  type AiKey,
  type AiNoteChip,
  type WorkstreamEntryLink,
  type AiKeyCreatedData,
  type AiKeyEntriesData,
  type AiKeyEntry,
  type AiKeyRevokedData,
  type AiKeysData,
  type AiKeyWipeBody,
  type AiKeyWipeData,
  type CreateAiKeyBody,
  type WorkstreamSavedData,
} from '@krhomebase/contracts'
import { sha256Hex } from '../../platform/crypto.ts'
import { logLine } from '../../platform/log.ts'
import type { AuditEntry } from '../../platform/queries.ts'
import { personName, WORKSTREAM_ROLES, type WorkstreamActor } from '../workstream/rules.ts'
import type { AiConnectorQueries, KeyEntryRow, KeyRow, OwnerSessionRow } from './queries.ts'

/** A refusal: its stable code, status and plain sentence. */
export class AiConnectorError extends Error {
  constructor(
    readonly code: string,
    readonly status: 401 | 403 | 404 | 409 | 422 | 429,
    message: string,
    readonly details?: unknown,
  ) {
    super(message)
    this.name = 'AiConnectorError'
  }
}

/** The signed-in person on an owner route. */
export interface KeyActor {
  userId: string
  email: string | null
  role: string | null
  requestId: string
}

/** A key that passed every check, with its owner as the WorkStream will record them. */
export interface ConnectorCaller {
  key: KeyRow
  owner: WorkstreamActor
}

/** Saves one WorkStream entry with the key linked; `routes.ts` hands in `createActivity` with its queries. */
export type CreateEntry = (
  actor: WorkstreamActor,
  body: { subgroup: AiEntryBody['type']; clientId: string; matterId: string | undefined; title: string; note: string; noteHtml: string | undefined; activityAt: string },
  link: { keyId: string; requestKey: string; links: WorkstreamEntryLink[] },
) => Promise<WorkstreamSavedData>

const HOUR_MS = 3_600_000
const DAY_MS = 86_400_000
/** A clock a few minutes ahead of the server's is not "in the future". */
const CLOCK_SKEW_MS = 5 * 60_000

/** The owner's name: preferred or first name and last name, else the email. */
function ownerNameOf(row: KeyRow): string {
  return personName({ preferred_name: row.preferred_name, first_name: row.first_name, middle_name: null, last_name: row.last_name }, row.owner_email ?? row.user_id)
}

/** A key row as the wire shape (never the hash). */
export function serializeKey(row: KeyRow, now: Date): AiKey {
  const reason = row.revoked_reason
  return {
    id: row.id,
    label: row.label,
    hint: row.token_hint,
    state: aiKeyState({ revokedAt: row.revoked_at, expiresAt: row.expires_at }, now),
    createdAt: row.created_at,
    expiresAt: row.expires_at,
    revokedAt: row.revoked_at,
    revokedReason: reason === 'owner' || reason === 'super_admin' || reason === 'runaway' ? reason : null,
    lastUsedAt: row.last_used_at,
    skillDownloaded: row.skill_downloaded,
    lastApp: AiKeyApp.safeParse(row.last_app).data ?? null,
    lastSkillVersion: row.last_skill_version,
    replacedBy: row.replaced_by,
    entryCount: Number(row.entry_count ?? 0),
    entriesLastHour: Number(row.entries_last_hour ?? 0),
    ownerUserId: row.user_id,
    ownerName: ownerNameOf(row),
    ...wipeFields(row, now),
  }
}

/** The key's wipe window as the reply's fields (`aiKeyWipeWindow`). */
function wipeFields(row: KeyRow, now: Date): Pick<AiKey, 'wipeOpen' | 'wipeSince' | 'wipeClosesAt'> {
  const window = aiKeyWipeWindow({ revokedAt: row.revoked_at, expiresAt: row.expires_at }, now)
  return { wipeOpen: window.open, wipeSince: window.since, wipeClosesAt: window.closesAt }
}

/** The limits, for the screen and the AI. */
export function keyLimits() {
  return { hourly: AI_KEY_HOURLY_LIMIT, daily: AI_KEY_DAILY_LIMIT, maxOpen: AI_KEY_MAX_OPEN, labelMax: AI_KEY_LABEL_MAX }
}

/** 32 random bytes as base64url (43 characters). */
function randomBase64Url(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32))
  let text = ''
  for (const byte of bytes) text += String.fromCharCode(byte)
  return btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

/** A new key: `krai_` and 43 base64url characters. */
export function makeKeyToken(): string {
  return `${AI_KEY_PREFIX}${randomBase64Url()}`
}

/** The bearer key of an `Authorization` header, or null. */
export function bearerKey(header: string | undefined): string | null {
  const match = /^Bearer\s+(\S+)\s*$/i.exec(header ?? '')
  return match ? match[1]! : null
}

/** Whether a request came through the connector Worker (the web app strips the header from browser requests). */
export function fromConnector(header: string | undefined): boolean {
  return header === AI_CONNECTOR_GATEWAY
}

function isSuperAdmin(actor: KeyActor): boolean {
  return actor.role === 'super_admin'
}

/** The person's idle limit from their `session` preference row, else the default (the rule of `scripts/activeSessions.ts`). */
export function idleMinutesOf(valueJson: string | null): number {
  const fallback = DEFAULT_USER_PREFERENCES.autoLogoutMinutes
  if (!valueJson) return fallback
  try {
    const minutes = (JSON.parse(valueJson) as { autoLogoutMinutes?: unknown }).autoLogoutMinutes
    return typeof minutes === 'number' && Number.isFinite(minutes) && minutes > 0 ? minutes : fallback
  } catch {
    return fallback
  }
}

/** Whether any open session was seen within the person's idle limit. */
export function isSignedIn(sessions: readonly OwnerSessionRow[], now: Date): boolean {
  return sessions.some((session) => {
    const seen = Date.parse(session.last_seen_at ?? '')
    return Number.isFinite(seen) && now.getTime() - seen <= idleMinutesOf(session.session_preference) * 60_000
  })
}

// ---------------------------------------------------------------------------------------------------------------------
// Owner routes
// ---------------------------------------------------------------------------------------------------------------------

export async function listKeys(q: AiConnectorQueries, actor: KeyActor, all: boolean, now: Date): Promise<AiKeysData> {
  const everyone = all && isSuperAdmin(actor)
  const [rows, firstName, labels] = await Promise.all([q.keys(everyone ? null : actor.userId, now.toISOString()), q.firstName(actor.userId), q.ownLabels(actor.userId)])
  return {
    keys: rows.map((row) => serializeKey(row, now)),
    limits: keyLimits(),
    connectorOrigin: AI_CONNECTOR_ORIGIN,
    isSuperAdmin: isSuperAdmin(actor),
    suggestedLabel: suggestedAiKeyLabel(firstName, labels),
  }
}

function keyAudit(actor: KeyActor, action: string, keyId: string, newJson: unknown): AuditEntry {
  return { requestId: actor.requestId, actorUserId: actor.userId, actorEmail: actor.email, actorRole: actor.role, resource: 'ai-connector', action, targetTable: 'ai_connector_key', targetId: keyId, newJson }
}

/**
 * The key an Update skill replaces: the person's own (never another's, even for a super admin), still active, and not
 * being replaced already.
 */
async function keyToReplace(q: AiConnectorQueries, actor: KeyActor, keyId: string, now: Date): Promise<KeyRow> {
  const row = await q.keyById(keyId, now.toISOString())
  if (!row || row.user_id !== actor.userId) throw new AiConnectorError('AI_KEY_NOT_FOUND', 404, 'No key of yours has that id.')
  if (aiKeyState({ revokedAt: row.revoked_at, expiresAt: row.expires_at }, now) !== 'active') {
    throw new AiConnectorError('AI_KEY_NOT_ACTIVE', 409, 'This key no longer works, so it cannot be updated. Make a new key instead.')
  }
  if (row.replaced_by) throw new AiConnectorError('AI_KEY_REPLACED', 409, 'This key is already being replaced by a newer one. Use Update skill on the newer key.')
  return row
}

export async function createKey(q: AiConnectorQueries, actor: KeyActor, body: CreateAiKeyBody, now: Date): Promise<AiKeyCreatedData> {
  const at = now.toISOString()
  const label = body.label.trim()
  const replaced = body.replaces ? await keyToReplace(q, actor, body.replaces, now) : null
  const { open, beingReplaced } = await q.openKeyCount(actor.userId, at)
  // Replacing a key adds none to the person's own count; twice the limit in all bounds updates pressed again and again.
  if (replaced ? open >= AI_KEY_MAX_OPEN * 2 : open - beingReplaced >= AI_KEY_MAX_OPEN) {
    throw new AiConnectorError('AI_KEY_TOO_MANY', 409, `You already have ${replaced ? open : AI_KEY_MAX_OPEN} keys open${replaced ? ', counting those being replaced' : ''}. Revoke one first.`)
  }
  // Update skill keeps the older key's label; any other label must be new.
  const labelMustBeNew = !replaced || aiKeyLabelForm(replaced.label) !== aiKeyLabelForm(label)
  const taken = labelMustBeNew ? aiKeyLabelTaken(label, await q.ownLabels(actor.userId)) : null
  if (taken) throw new AiConnectorError('AI_KEY_LABEL_TAKEN', 409, taken)
  const token = makeKeyToken()
  const id = `aik_${crypto.randomUUID()}`
  const days = body.days ?? AI_KEY_DEFAULT_DAYS
  const expiresAt = new Date(now.getTime() + days * DAY_MS).toISOString()
  const saved = await q.insertKey(
    {
      id,
      userId: actor.userId,
      label,
      tokenHash: await sha256Hex(token),
      tokenHint: token.slice(-4),
      createdAt: at,
      expiresAt,
      replaces: replaced ? { keyId: replaced.id, endsAt: new Date(now.getTime() + AI_KEY_REPLACE_DAYS * DAY_MS).toISOString() } : null,
      labelMustBeNew,
    },
    keyAudit(actor, 'CREATE', id, { label, days, expiresAt, ...(replaced ? { replaces: replaced.id } : {}) }),
  )
  if (!saved) throw new AiConnectorError('AI_KEY_LABEL_TAKEN', 409, aiKeyLabelTaken(label, [label])!)
  const row = await q.keyById(id, at)
  if (!row) throw new AiConnectorError('AI_KEY_NOT_FOUND', 404, 'The key was saved but could not be read back. Refresh the list.')
  return { key: serializeKey(row, now), token }
}

/** The key, when it is the person's own or the person is a super admin; else 404 (another person's key is not named). */
async function visibleKey(q: AiConnectorQueries, actor: KeyActor, keyId: string, now: Date): Promise<KeyRow> {
  const row = await q.keyById(keyId, now.toISOString())
  if (!row || (row.user_id !== actor.userId && !isSuperAdmin(actor))) throw new AiConnectorError('AI_KEY_NOT_FOUND', 404, 'No key of yours has that id.')
  return row
}

export async function revokeKey(q: AiConnectorQueries, actor: KeyActor, keyId: string, now: Date): Promise<AiKeyRevokedData> {
  const row = await visibleKey(q, actor, keyId, now)
  const reason = row.user_id === actor.userId ? 'owner' : 'super_admin'
  await q.revokeKey(keyId, reason, now.toISOString(), keyAudit(actor, 'REVOKE', keyId, { reason, ownerUserId: row.user_id }))
  const after = await q.keyById(keyId, now.toISOString())
  return { key: serializeKey(after ?? row, now), deleted: false }
}

/** Deletes a key that has no entries: its owner, or a super admin for anyone, as with Revoke. */
export async function deleteKey(q: AiConnectorQueries, actor: KeyActor, keyId: string, now: Date): Promise<AiKeyRevokedData> {
  const row = await visibleKey(q, actor, keyId, now)
  const key = serializeKey(row, now)
  const deleted = await q.deleteKey(keyId, keyAudit(actor, 'DELETE', keyId, { label: key.label, hint: key.hint, state: key.state, ownerUserId: key.ownerUserId, lastUsedAt: key.lastUsedAt }))
  if (!deleted) throw new AiConnectorError('AI_KEY_HAS_ENTRIES', 409, 'This key has entries, and they show its name, so it cannot be deleted. Revoke it instead.')
  return { key, deleted: true }
}

/** Notes the version of the Claude skill the owner's browser just saved with the key (the Skill column). */
export async function recordSkillDownload(q: AiConnectorQueries, actor: KeyActor, keyId: string, skillVersion: string, now: Date): Promise<{ key: AiKey }> {
  const row = await q.keyById(keyId, now.toISOString())
  if (!row || row.user_id !== actor.userId) throw new AiConnectorError('AI_KEY_NOT_FOUND', 404, 'No key of yours has that id.')
  await q.recordSkillDownload(keyId, skillVersion, keyAudit(actor, 'SKILL_DOWNLOAD', keyId, { skillVersion }))
  return { key: serializeKey({ ...row, skill_downloaded: skillVersion }, now) }
}

/** Why a wipe keeps an entry; empty: it is removed. */
export function keptBecause(row: KeyEntryRow): AiKeyEntry['keptBecause'] {
  const reasons: AiKeyEntry['keptBecause'] = []
  if (row.updated_at && row.updated_at !== row.created_at) reasons.push('edited')
  if (Number(row.comment_count) > 0) reasons.push('comments')
  if (Number(row.time_entry_count) > 0) reasons.push('time-entry')
  if (Number(row.task_count) > 0) reasons.push('task')
  return reasons
}

function serializeEntry(row: KeyEntryRow): AiKeyEntry {
  return { wsid: row.wsid, clientNumber: row.client_number, clientName: row.client_name, subgroup: row.subgroup, title: row.subject, createdAt: row.created_at, keptBecause: keptBecause(row) }
}

export async function keyEntries(q: AiConnectorQueries, actor: KeyActor, keyId: string, now: Date): Promise<AiKeyEntriesData> {
  const row = await visibleKey(q, actor, keyId, now)
  return { key: serializeKey(row, now), entries: (await q.keyEntries(keyId, null)).map(serializeEntry) }
}

export async function wipeEntries(q: AiConnectorQueries, actor: KeyActor, keyId: string, body: AiKeyWipeBody, now: Date): Promise<AiKeyWipeData> {
  const key = await visibleKey(q, actor, keyId, now)
  // The requester, Dec 11, 2026: only the last 30 days, and a revoked or ended key only for a week after it stopped.
  const window = aiKeyWipeWindow({ revokedAt: key.revoked_at, expiresAt: key.expires_at }, now)
  if (!window.open) {
    throw new AiConnectorError('AI_KEY_WIPE_CLOSED', 409, `This key stopped more than ${AI_KEY_WIPE_AFTER_END_DAYS} days ago, so its entries can no longer be removed together. Remove an entry in the WorkStream instead.`, { closedAt: window.closesAt })
  }
  const since = body.since && Date.parse(body.since) > Date.parse(window.since) ? body.since : window.since
  const rows = await q.keyEntries(keyId, since)
  const removable = rows.filter((row) => keptBecause(row).length === 0)
  const kept = rows.filter((row) => keptBecause(row).length > 0).map(serializeEntry)
  if (!body.confirm || !removable.length) return { confirmed: Boolean(body.confirm) && removable.length > 0, removed: removable.map(serializeEntry), kept }
  await q.removeEntries(
    keyId,
    removable.map((row) => ({
      activityId: row.activity_id,
      audit: { requestId: actor.requestId, actorUserId: actor.userId, actorEmail: actor.email, actorRole: actor.role, resource: 'workstream', action: 'DELETE', targetTable: 'workstream_activity', targetId: row.activity_id, clientId: row.client_id, newJson: { wsid: row.wsid, aiConnectorKeyId: keyId, wipe: true } },
    })),
    { ...keyAudit(actor, 'AI_WIPE', keyId, { removed: removable.length, kept: kept.length, since }), resource: 'workstream' },
  )
  // What is left after the delete: an entry changed between the read and the delete stays and is reported as kept.
  const left = new Set((await q.keyEntries(keyId, since)).map((row) => row.activity_id))
  return {
    confirmed: true,
    removed: removable.filter((row) => !left.has(row.activity_id)).map(serializeEntry),
    kept: [...kept, ...removable.filter((row) => left.has(row.activity_id)).map((row) => ({ ...serializeEntry(row), keptBecause: ['edited' as const] }))],
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Connector routes
// ---------------------------------------------------------------------------------------------------------------------

/**
 * The key of a connector call, checked: known, open, its owner active staff and signed in now. A refusal once the key
 * is known counts toward the runaway stop (`refuse`).
 */
export async function authenticateKey(q: AiConnectorQueries, gatewayHeader: string | undefined, authorization: string | undefined, now: Date, requestId: string): Promise<ConnectorCaller> {
  if (!fromConnector(gatewayHeader)) throw new AiConnectorError('AI_CONNECTOR_ONLY', 403, 'This call is open only through the KR Homebase AI connector.')
  const token = bearerKey(authorization)
  if (!token) throw new AiConnectorError('AI_KEY_INVALID', 401, 'Send Authorization: Bearer <your KR Homebase AI key>.')
  const key = await q.keyByHash(await sha256Hex(token), now.toISOString())
  if (!key) throw new AiConnectorError('AI_KEY_INVALID', 401, 'This AI key is not known. Make a new one in KR Homebase under User Settings → AI keys.')
  const state = aiKeyState({ revokedAt: key.revoked_at, expiresAt: key.expires_at }, now)
  if (state !== 'active' && key.replaced_by) {
    throw new AiConnectorError('AI_KEY_INVALID', 401, 'This AI key was replaced by a newer one (Update skill). Remove this older copy from your AI and use the newer one.', { state })
  }
  if (state !== 'active') {
    const why = state === 'expired' ? 'has ended' : key.revoked_reason === 'runaway' ? 'was stopped after too many refused calls' : 'was revoked'
    throw new AiConnectorError('AI_KEY_INVALID', 401, `This AI key ${why}. Make a new one in KR Homebase under User Settings → AI keys.`, { state })
  }
  const owner: WorkstreamActor = { userId: key.user_id, email: key.owner_email, role: key.owner_role, displayName: ownerNameOf(key), requestId }
  if (Number(key.owner_active ?? 0) !== 1 || !(WORKSTREAM_ROLES as readonly string[]).includes(key.owner_role ?? '')) {
    throw await refuse(q, key, now, requestId, new AiConnectorError('AI_KEY_OWNER_NOT_STAFF', 403, 'The owner of this key is no longer an active staff user.'))
  }
  if (!isSignedIn(await q.ownerSessions(key.user_id, now.toISOString()), now)) {
    throw await refuse(q, key, now, requestId, new AiConnectorError('AI_KEY_OWNER_SIGNED_OUT', 403, `${owner.displayName} is not signed in to KR Homebase. Sign in and open the WorkStream, then try again.`))
  }
  return { key, owner }
}

/**
 * Counts a refused call of a known key and answers the error to throw. The `AI_KEY_RUNAWAY_REFUSALS`th refusal in an
 * hour revokes the key (reason `runaway`, audited as the owner's key stopped by KR Homebase).
 */
export async function refuse(q: AiConnectorQueries, key: KeyRow, now: Date, requestId: string, error: AiConnectorError): Promise<AiConnectorError> {
  const count = await q.countRefusal(key.id, now.toISOString(), new Date(now.getTime() - HOUR_MS).toISOString())
  if (count < AI_KEY_RUNAWAY_REFUSALS) return error
  await q.revokeKey(key.id, 'runaway', now.toISOString(), {
    requestId,
    actorUserId: key.user_id,
    actorEmail: key.owner_email,
    actorRole: key.owner_role,
    resource: 'ai-connector',
    action: 'RUNAWAY_STOP',
    targetTable: 'ai_connector_key',
    targetId: key.id,
    newJson: { refusals: count, lastCode: error.code },
  })
  return new AiConnectorError('AI_KEY_INVALID', 401, `This AI key was stopped after ${count} refused calls in an hour. Make a new one in KR Homebase under User Settings → AI keys.`, { state: 'revoked', lastCode: error.code })
}

/**
 * Saves one allowed call of a key: when, by what, and a downloaded skill's version; and revokes the keys it replaces, now
 * that this one works. Never throws: the Skill column is not worth refusing a call for, and the next call tries again.
 *
 * @param app - `AI_APP_HEADER` as sent. A connector deployed before it existed sends none: a skill's version still tells.
 * @param skillVersion - `AI_SKILL_VERSION_HEADER` as sent.
 */
export async function recordCall(q: AiConnectorQueries, caller: ConnectorCaller, app: string | null, skillVersion: string | null, now: Date): Promise<void> {
  const { key, owner } = caller
  const at = now.toISOString()
  try {
    await q.recordUse(key.id, at, AiKeyApp.safeParse(app).data ?? (skillVersion ? 'skill' : null), skillVersion)
    for (const olderId of await q.olderOpenKeys(key.id)) {
      await q.retireKey(olderId, key.id, at, keyAudit({ userId: key.user_id, email: key.owner_email, role: key.owner_role, requestId: owner.requestId }, 'REPLACED', olderId, { replacedBy: key.id }))
    }
  } catch (caught) {
    logLine('AI_CONNECTOR:use_not_saved', owner.requestId, { keyId: key.id, reason: caught instanceof Error ? caught.message.slice(0, 80) : 'unknown' })
  }
}

export function whoAmI(caller: ConnectorCaller, skillVersion: string | null): AiConnectorWhoData {
  const skillNotice = aiSkillNotice(skillVersion, caller.key.label)
  return { person: caller.owner.displayName, label: caller.key.label, expiresAt: caller.key.expires_at, limits: keyLimits(), types: [...AI_CONNECTOR_TYPES], skillVersion: AI_CONNECTOR_SKILL_VERSION, ...(skillNotice ? { skillNotice } : {}) }
}

/** The matters JSON of a search row, as the wire shape. */
function mattersOf(json: string | null): AiClientSearchData['matches'][number]['matters'] {
  if (!json) return []
  try {
    return (JSON.parse(json) as Array<Record<string, unknown>>)
      .filter((row) => typeof row?.matterId === 'string')
      .map((row) => ({ matterId: String(row.matterId), matterNumber: String(row.matterNumber ?? ''), title: typeof row.title === 'string' ? row.title : null }))
  } catch {
    return []
  }
}

export async function searchClients(q: AiConnectorQueries, caller: ConnectorCaller, text: string): Promise<AiClientSearchData> {
  const rows = await q.searchClients(text.trim(), caller.key.user_id, AI_CLIENT_SEARCH_MAX)
  return { matches: rows.map((row) => ({ clientId: row.id, clientNumber: row.client_number, name: row.display_name, matters: mattersOf(row.matters_json) })) }
}

/** What an entry's answer needs from the request: the web app's address, and the version of a downloaded skill. */
export interface EntryAnswerContext {
  appBaseUrl: string
  skillVersion: string | null
}

/** The address that opens one entry in KR Homebase (`readGo`, apps/web/features/code-links/codeAddress.ts). */
export function entryAddress(appBaseUrl: string, wsid: string): string {
  return `${appBaseUrl.replace(/\/+$/, '')}/?${new URLSearchParams({ go: 'workstream', goId: wsid })}`
}

/**
 * The chips of a note (docs/25): each client and matter number it names that exists, found as the entry's own client
 * is (a practice account only for its owner). A number with no record stays words.
 */
async function noteChips(q: AiConnectorQueries, viewerUserId: string, note: string): Promise<Map<string, AiNoteChip>> {
  const chips = new Map<string, AiNoteChip>()
  const clients = new Map<string, Awaited<ReturnType<AiConnectorQueries['clientByIdOrNumber']>>>()
  for (const code of findAiNoteCodes(note)) {
    const number = code.number.split('.')[0]!
    if (!clients.has(number)) clients.set(number, await q.clientByIdOrNumber(number, viewerUserId))
    const client = clients.get(number)
    if (!client) continue
    if (code.kind === 'client') {
      chips.set(aiNoteCodeKey(code), { code: client.client_number, title: `Open Client ${client.client_number}` })
      continue
    }
    const matter = await q.matterOfClient(client.id, code.number)
    if (matter) chips.set(aiNoteCodeKey(code), { code: matter.id, clientId: client.id, title: `Open Matter ${matter.matter_number}` })
  }
  return chips
}

/** The entry's time: now when left out; refused in the future or more than 7 days back. */
export function entryTime(activityAt: string | undefined, now: Date): string | null {
  if (!activityAt) return now.toISOString()
  const at = Date.parse(activityAt)
  if (!Number.isFinite(at) || at > now.getTime() + CLOCK_SKEW_MS || at < now.getTime() - AI_ENTRY_MAX_DAYS_BACK * DAY_MS) return null
  return new Date(at).toISOString()
}

export async function addEntry(q: AiConnectorQueries, caller: ConnectorCaller, body: AiEntryBody, now: Date, create: CreateEntry, about: EntryAnswerContext): Promise<AiEntryData> {
  const { key, owner } = caller
  const skillNotice = aiSkillNotice(about.skillVersion, key.label)
  const answer = (saved: Pick<AiEntryData, 'wsid' | 'created' | 'clientNumber' | 'clientName' | 'matterNumber' | 'linkCount'>): AiEntryData => ({
    ...saved,
    label: key.label,
    openUrl: entryAddress(about.appBaseUrl, saved.wsid),
    ...(skillNotice ? { skillNotice } : {}),
  })
  const savedBefore = (row: NonNullable<Awaited<ReturnType<AiConnectorQueries['entryByRequestKey']>>>) =>
    answer({ wsid: row.wsid, created: false, clientNumber: row.client_number, clientName: row.client_name, matterNumber: row.matter_number, linkCount: readAiEntryLinks(row.links_json).length })
  const fail = async (error: AiConnectorError) => refuse(q, key, now, owner.requestId, error)
  const earlier = await q.entryByRequestKey(key.id, body.requestKey)
  if (earlier) return savedBefore(earlier)
  if (Number(key.entries_last_hour) >= AI_KEY_HOURLY_LIMIT || Number(key.entries_last_day) >= AI_KEY_DAILY_LIMIT) {
    const hourly = Number(key.entries_last_hour) >= AI_KEY_HOURLY_LIMIT
    throw await fail(new AiConnectorError('AI_KEY_LIMIT', 429, hourly ? `This key has added ${AI_KEY_HOURLY_LIMIT} entries in the last hour. Try again later.` : `This key has added ${AI_KEY_DAILY_LIMIT} entries in the last day. Try again tomorrow.`, { window: hourly ? 'hour' : 'day' }))
  }
  const activityAt = entryTime(body.activityAt, now)
  if (!activityAt) throw await fail(new AiConnectorError('AI_ENTRY_TIME_INVALID', 422, `The time must not be in the future or more than ${AI_ENTRY_MAX_DAYS_BACK} days back.`))
  const checked = checkAiEntryLinks(body.links ?? [])
  if ('refused' in checked) {
    throw await fail(new AiConnectorError('AI_LINK_NOT_ALLOWED', 422, `Nothing was saved. Link ${checked.refused.number} cannot be used: ${checked.refused.reason} Tell the person, and ask for the right address.`, { link: checked.refused.number }))
  }
  const client = await q.clientByIdOrNumber(body.client.trim(), key.user_id)
  if (!client) throw await fail(new AiConnectorError('AI_CLIENT_NOT_FOUND', 404, 'No client has that id or number. Use find_client, and ask the person which client it is.'))
  let matterId: string | undefined
  if (body.matter) {
    const matter = await q.matterOfClient(client.id, body.matter.trim())
    if (!matter) throw await fail(new AiConnectorError('AI_MATTER_NOT_FOUND', 404, `Client ${client.client_number} has no matter with that id or number.`))
    matterId = matter.id
  }
  const note = body.note.trim()
  const chips = await noteChips(q, key.user_id, note)
  try {
    const saved = await create(owner, { subgroup: body.type, clientId: client.id, matterId, title: body.subject.trim(), note, noteHtml: chips.size ? aiNoteHtml(note, chips) : undefined, activityAt }, { keyId: key.id, requestKey: body.requestKey, links: checked.links })
    return answer({ wsid: saved.activity.wsid, created: true, clientNumber: saved.activity.clientNumber, clientName: saved.activity.clientDisplayName, matterNumber: saved.activity.matterNumber, linkCount: checked.links.length })
  } catch (error) {
    // The same request key saved by a call running beside this one: answer that entry.
    if ((error as { name?: string } | null)?.name === 'AiRequestKeyUsedError') {
      const same = await q.entryByRequestKey(key.id, body.requestKey)
      if (same) return savedBefore(same)
    }
    throw error
  }
}
