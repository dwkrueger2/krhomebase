// file: apps/api/src/features/ai-connector/aiConnector.test.ts
/**
 * AI connector keys and the connector calls (API patch 135, migration 159; plan `docs/24_AI_Connector_Plan.md`) against
 * an in-memory Schema 9.0. Made-up people and clients only.
 *
 * Checks: a key is answered once and only its hash is kept; the open-key limit; owner and super admin revoke, another
 * person cannot see the key; the connector calls need the gateway header, a known open key, an active staff owner who
 * is signed in now (idle limit); the client search (number, name, practice accounts, matters); an entry is saved as the
 * owner with the key's badge, on the .0 or the named matter, and a repeated request key answers the same entry; the
 * time rule; which app and skill version used a key; Update skill (the older key works until the new one is used, then is
 * revoked; its owner only); one label for one key; deleting a key with no entries; the hourly limit; the runaway stop; the wipe report and the wipe keeping changed entries.
 *
 * Run: pnpm --dir apps/api exec vitest run src/features/ai-connector/aiConnector.test.ts
 */

import type { DatabaseSync } from 'node:sqlite'
import {
  AI_KEY_HOURLY_LIMIT,
  AI_KEY_MAX_OPEN,
  AI_KEY_RUNAWAY_REFUSALS,
  AiClientSearchData,
  AiConnectorWhoData,
  AiEntryData,
  AiKeyCreatedData,
  AiKeyEntriesData,
  AiKeyRevokedData,
  AiKeysData,
  AiKeySkillDownloadData,
  AiKeyWipeData,
  ErrorEnvelope,
  looksLikeAiKey,
  WorkstreamSavedData,
} from '@krhomebase/contracts'
import { beforeEach, describe, expect, it } from 'vitest'
import { createApp } from '../../app.ts'
import { sha256Hex } from '../../platform/crypto.ts'
import { clearSessionCache } from '../../platform/sessionClient.ts'
import { createTestD1, SIGNED_IN_HEADERS, signedInEnv } from '../../../test/fakes.ts'
import { entryTime, idleMinutesOf, isSignedIn, keptBecause } from './rules.ts'

const app = createApp()

let env: { db: D1Database; sqlite: DatabaseSync }
const run = (sql: string, ...values: Array<string | number | null>) => env.sqlite.prepare(sql).run(...values)
const one = (sql: string, ...values: Array<string | number | null>) => env.sqlite.prepare(sql).get(...values) as Record<string, unknown> | undefined

beforeEach(() => {
  env = createTestD1({ fullSchema: true })
  clearSessionCache()
  run(`INSERT INTO individual (id, first_name, last_name, preferred_name) VALUES ('i-admin', 'Ada', 'Admin', NULL), ('i-dan', 'Daniel', 'Tester', 'Dan'), ('i-ann', 'Ann', 'Client', NULL)`)
  run(
    `INSERT INTO user (id, individual_id, email, password_hash, role) VALUES
       ('u-admin', 'i-admin', 'admin@example.com', 'x', 'super_admin'), ('u-dan', 'i-dan', 'dan@example.com', 'x', 'attorney'),
       ('u-client', 'i-ann', 'ann@example.com', 'x', 'client')`,
  )
  run(`INSERT INTO lookup (id, category, value, label) VALUES ('lk_matter_status_open', 'matter_status', 'open', 'Open'), ('lk_practice_area_miscellaneous', 'practice_area', 'misc', 'Misc'), ('lk_party_role_primary_client', 'party_role', 'pc', 'Primary Client')`)
  run(`INSERT INTO client (id, client_number, client_type, display_name, individual_id) VALUES ('cl-55', '055', 'individual', 'Ann Client', 'i-ann')`)
  run(`INSERT INTO client (id, client_number, client_type, display_name) VALUES ('cl-66', '066', 'group', 'Annex Holdings'), ('cl-77', '077', 'group', 'Closed Family')`)
  run(`UPDATE client SET status = 'inactive' WHERE id = 'cl-77'`)
  run(`INSERT INTO client (id, client_number, client_type, display_name, is_practice, practice_owner_user_id) VALUES ('cl-901', '901', 'group', 'Annie Practice', 1, 'u-admin'), ('cl-304', '304', 'group', 'Santa Practice', 1, NULL)`)
  matter('m55-0', '055.0', 'cl-55')
  matter('m55-1', '055.1', 'cl-55')
  matter('m66-0', '066.0', 'cl-66')
  matter('m901-0', '901.0', 'cl-901')
  matter('m304-0', '304.0', 'cl-304')
  signIn('u-dan')
})

function matter(id: string, number: string, clientId: string) {
  run(`INSERT INTO matter (id, matter_number, title, practice_area_lookup_id, status_lookup_id, created_by_user_id) VALUES (?, ?, ?, 'lk_practice_area_miscellaneous', 'lk_matter_status_open', 'u-admin')`, id, number, `Matter ${number}`)
  run(`INSERT INTO matter_party (id, matter_id, client_id, party_role_lookup_id, is_primary_client) VALUES (?, ?, ?, 'lk_party_role_primary_client', 1)`, `mp-${id}`, id, clientId)
}

/** An open session of the person, seen `minutesAgo`. */
function signIn(userId: string, minutesAgo = 1) {
  const now = Date.now()
  run(
    `INSERT INTO kr_session (id, session_token_hash, user_id, created_at, expires_at, last_seen_at) VALUES (?, ?, ?, ?, ?, ?)`,
    `ses-${userId}-${minutesAgo}`,
    `hash-${userId}-${minutesAgo}`,
    userId,
    new Date(now - 3_600_000).toISOString(),
    new Date(now + 8 * 3_600_000).toISOString(),
    new Date(now - minutesAgo * 60_000).toISOString(),
  )
}

/** An owner route as a signed-in person (Dan, attorney, unless named). */
async function owner(method: 'GET' | 'POST' | 'DELETE', path: string, body?: unknown, role = 'attorney', userId = 'u-dan') {
  clearSessionCache()
  const init: RequestInit = { method, headers: { ...SIGNED_IN_HEADERS, 'content-type': 'application/json' } }
  if (body !== undefined) init.body = JSON.stringify(body)
  return app.request(path, init, signedInEnv(role, { krhomebase: env.db }, userId))
}

/** A connector call as the connector Worker sends it. */
async function connector(method: 'GET' | 'POST', path: string, key: string | null, body?: unknown, gateway: string | null = 'ai-connector') {
  const headers: Record<string, string> = { 'content-type': 'application/json' }
  if (gateway) headers['x-kr-gateway'] = gateway
  if (key) headers.authorization = `Bearer ${key}`
  const init: RequestInit = { method, headers }
  if (body !== undefined) init.body = JSON.stringify(body)
  return app.request(path, init, { krhomebase: env.db } as unknown as Env)
}

async function data<T>(res: Response, schema: { parse: (value: unknown) => T }) {
  expect(res.status).toBe(200)
  return schema.parse(((await res.json()) as { data: unknown }).data)
}

async function errorCode(res: Response, status: number) {
  expect(res.status).toBe(status)
  return ErrorEnvelope.parse(await res.json()).error.code
}

async function newKey(label = "Dan's GPT", role = 'attorney', userId = 'u-dan') {
  return data(await owner('POST', '/v1/ai-keys', { label }, role, userId), AiKeyCreatedData)
}

const entry = (change: Record<string, unknown> = {}) => ({ client: '055', type: 'Emails', subject: 'Sent the draft will', note: 'Emailed Ann the draft will for review.', requestKey: `req-${Math.random().toString(36).slice(2, 10)}`, ...change })

describe('keys', () => {
  it('answers the key once and keeps only its hash, with an audit row naming the label', async () => {
    const created = await newKey()
    expect(looksLikeAiKey(created.token)).toBe(true)
    expect(created.key).toMatchObject({ label: "Dan's GPT", hint: created.token.slice(-4), state: 'active', ownerUserId: 'u-dan', ownerName: 'Dan', entryCount: 0 })
    const row = one('SELECT token_hash FROM ai_connector_key WHERE id = ?', created.key.id)
    expect(row?.token_hash).toBe(await sha256Hex(created.token))
    expect(JSON.stringify(one('SELECT * FROM ai_connector_key WHERE id = ?', created.key.id))).not.toContain(created.token)
    const audit = one("SELECT new_json FROM audit_log WHERE resource = 'ai-connector' AND action = 'CREATE'")
    expect(String(audit?.new_json)).toContain("Dan's GPT")
    expect(String(audit?.new_json)).not.toContain(created.token)
    const listed = await data(await owner('GET', '/v1/ai-keys'), AiKeysData)
    expect(listed.keys.map((key) => key.id)).toEqual([created.key.id])
    expect(JSON.stringify(listed)).not.toContain(created.token)
  })

  it('refuses a long label and more open keys than allowed', async () => {
    expect(await errorCode(await owner('POST', '/v1/ai-keys', { label: 'A label far too long for a badge' }), 422)).toBe('VALIDATION_FAILED')
    for (let i = 0; i < AI_KEY_MAX_OPEN; i += 1) await newKey(`Key ${i}`)
    expect(await errorCode(await owner('POST', '/v1/ai-keys', { label: 'One more' }), 409)).toBe('AI_KEY_TOO_MANY')
  })

  it('lets the owner and a super admin revoke, and hides the key from another staff member', async () => {
    const created = await newKey()
    run(`INSERT INTO user (id, email, password_hash, role) VALUES ('u-sam', 'sam@example.com', 'x', 'staff')`)
    expect(await errorCode(await owner('DELETE', `/v1/ai-keys/${created.key.id}`, undefined, 'staff', 'u-sam'), 404)).toBe('AI_KEY_NOT_FOUND')
    const everyone = await data(await owner('GET', '/v1/ai-keys?all=true', undefined, 'super_admin', 'u-admin'), AiKeysData)
    expect(everyone.keys.map((key) => key.id)).toContain(created.key.id)
    const revoked = (await data(await owner('DELETE', `/v1/ai-keys/${created.key.id}`, undefined, 'super_admin', 'u-admin'), { parse: (value: unknown) => value as { key: { state: string; revokedReason: string } } })).key
    expect(revoked).toMatchObject({ state: 'revoked', revokedReason: 'super_admin' })
    expect(await errorCode(await connector('GET', '/v1/ai/connector', created.token), 401)).toBe('AI_KEY_INVALID')
  })
})

describe('one label for one key, and deleting a key (Dec 12, 2026)', () => {
  it('refuses a label the person already has, revoked keys counted, and lets another person use it', async () => {
    const first = await newKey('Dan API Key_1')
    expect(await errorCode(await owner('POST', '/v1/ai-keys', { label: 'dan  api key_1' }), 409)).toBe('AI_KEY_LABEL_TAKEN')
    await owner('DELETE', `/v1/ai-keys/${first.key.id}`)
    expect(await errorCode(await owner('POST', '/v1/ai-keys', { label: 'Dan API Key_1' }), 409)).toBe('AI_KEY_LABEL_TAKEN')
    await newKey('Dan API Key_1', 'super_admin', 'u-admin')
    // Update skill keeps its own label, and may not take another key's.
    const second = await newKey('Dan API Key_2')
    expect(await errorCode(await owner('POST', '/v1/ai-keys', { label: 'Dan API Key_1', replaces: second.key.id }), 409)).toBe('AI_KEY_LABEL_TAKEN')
    await data(await owner('POST', '/v1/ai-keys', { label: 'Dan API Key_2', replaces: second.key.id }), AiKeyCreatedData)
  })

  it('makes one key when the same label is sent twice at once', async () => {
    const answers = await Promise.all([1, 2].map(() => owner('POST', '/v1/ai-keys', { label: 'Twice' })))
    expect(answers.map((answer) => answer.status).sort()).toEqual([200, 409])
    expect(one("SELECT COUNT(*) AS n FROM ai_connector_key WHERE label = 'Twice'")?.n).toBe(1)
    expect(one("SELECT COUNT(*) AS n FROM audit_log WHERE action = 'CREATE' AND resource = 'ai-connector'")?.n).toBe(1)
  })

  it('deletes a key with no entries, active or revoked, and frees its label', async () => {
    const created = await newKey('Unused')
    run(`INSERT INTO user (id, email, password_hash, role) VALUES ('u-sam', 'sam@example.com', 'x', 'staff')`)
    expect(await errorCode(await owner('DELETE', `/v1/ai-keys/${created.key.id}?permanent=true`, undefined, 'staff', 'u-sam'), 404)).toBe('AI_KEY_NOT_FOUND')
    expect(await data(await owner('DELETE', `/v1/ai-keys/${created.key.id}?permanent=true`), AiKeyRevokedData)).toMatchObject({ deleted: true, key: { label: 'Unused' } })
    expect(await listed()).toHaveLength(0)
    expect(String(one("SELECT new_json FROM audit_log WHERE resource = 'ai-connector' AND action = 'DELETE'")?.new_json)).toContain('Unused')
    expect(await errorCode(await connector('GET', '/v1/ai/connector', created.token), 401)).toBe('AI_KEY_INVALID')
    const again = await newKey('Unused')
    await owner('DELETE', `/v1/ai-keys/${again.key.id}`)
    expect((await owner('DELETE', `/v1/ai-keys/${again.key.id}?permanent=true`)).status).toBe(200)
  })

  it('keeps a key that has an entry, with its entry', async () => {
    const created = await newKey()
    await data(await connector('POST', '/v1/ai/workstream-entries', created.token, entry()), AiEntryData)
    expect(await errorCode(await owner('DELETE', `/v1/ai-keys/${created.key.id}?permanent=true`), 409)).toBe('AI_KEY_HAS_ENTRIES')
    expect((await listed())[0]).toMatchObject({ state: 'active', entryCount: 1 })
    expect(one("SELECT COUNT(*) AS n FROM audit_log WHERE action = 'DELETE'")?.n).toBe(0)
  })

  it('lets an older key be updated again when the new one is deleted unused', async () => {
    const older = await newKey()
    const newer = await data(await owner('POST', '/v1/ai-keys', { label: older.key.label, replaces: older.key.id }), AiKeyCreatedData)
    expect((await owner('DELETE', `/v1/ai-keys/${newer.key.id}?permanent=true`)).status).toBe(200)
    expect(await listed()).toMatchObject([{ id: older.key.id, state: 'active', replacedBy: null }])
  })
})

/** A connector call naming the app and the skill's version, as the connector Worker of repository patch 162 sends it. */
async function callFrom(app_: string | null, skillVersion: string | null, key: string) {
  const headers: Record<string, string> = { 'x-kr-gateway': 'ai-connector', authorization: `Bearer ${key}` }
  if (app_) headers['x-kr-ai-app'] = app_
  if (skillVersion) headers['x-kr-skill-version'] = skillVersion
  return app.request('/v1/ai/connector', { headers }, { krhomebase: env.db } as unknown as Env)
}

const listed = async () => (await data(await owner('GET', '/v1/ai-keys'), AiKeysData)).keys

describe('the skill of a key, and Update skill (migration 162)', () => {
  it('notes the skill downloaded, by the key\'s owner only', async () => {
    const created = await newKey()
    expect(created.key).toMatchObject({ skillDownloaded: null, lastApp: null, lastSkillVersion: null, replacedBy: null })
    const noted = await data(await owner('POST', `/v1/ai-keys/${created.key.id}/skill-download`, { skillVersion: '1.1.1' }), AiKeySkillDownloadData)
    expect(noted.key.skillDownloaded).toBe('1.1.1')
    expect((await listed())[0]).toMatchObject({ skillDownloaded: '1.1.1', lastUsedAt: null })
    expect(await errorCode(await owner('POST', `/v1/ai-keys/${created.key.id}/skill-download`, { skillVersion: '1.1.1' }, 'super_admin', 'u-admin'), 404)).toBe('AI_KEY_NOT_FOUND')
    expect(await errorCode(await owner('POST', `/v1/ai-keys/${created.key.id}/skill-download`, { skillVersion: '<b>' }), 422)).toBe('VALIDATION_FAILED')
  })

  it('saves what used a key on every allowed call, and keeps it when an older connector does not say', async () => {
    const created = await newKey()
    await callFrom('skill', '1.0.0', created.token)
    expect((await listed())[0]).toMatchObject({ lastApp: 'skill', lastSkillVersion: '1.0.0' })
    expect((await listed())[0]!.lastUsedAt).toBeTruthy()
    await callFrom(null, null, created.token)
    expect((await listed())[0]).toMatchObject({ lastApp: 'skill', lastSkillVersion: '1.0.0' })
    await callFrom('mcp', null, created.token)
    expect((await listed())[0]!.lastApp).toBe('mcp')
    // The connector of patch 137 sends only the version.
    await callFrom(null, '1.1.0', created.token)
    expect((await listed())[0]).toMatchObject({ lastApp: 'skill', lastSkillVersion: '1.1.0' })
    // Anything else is not saved, and the call still works.
    expect((await callFrom('robot', 'x', created.token)).status).toBe(200)
    expect((await listed())[0]).toMatchObject({ lastApp: 'skill', lastSkillVersion: '1.1.0' })
  })

  it('replaces a key: the older one works until the new one is first used, at most 7 days', async () => {
    const older = await newKey()
    const newer = await data(await owner('POST', '/v1/ai-keys', { label: older.key.label, days: 90, replaces: older.key.id }), AiKeyCreatedData)
    const waiting = (await listed()).find((key) => key.id === older.key.id)!
    expect(waiting).toMatchObject({ state: 'active', replacedBy: newer.key.id })
    expect(Date.parse(waiting.expiresAt) - Date.now()).toBeLessThanOrEqual(7 * 86_400_000)
    expect((await callFrom('skill', '1.0.0', older.token)).status).toBe(200)
    expect(await errorCode(await owner('POST', '/v1/ai-keys', { label: 'Again', replaces: older.key.id }), 409)).toBe('AI_KEY_REPLACED')

    // A lost file: the new key is replaced too. The newest one's first use ends both older keys.
    const newest = await data(await owner('POST', '/v1/ai-keys', { label: older.key.label, replaces: newer.key.id }), AiKeyCreatedData)
    expect((await callFrom('skill', '1.1.1', newest.token)).status).toBe(200)
    const after = Object.fromEntries((await listed()).map((key) => [key.id, key.state]))
    expect(after).toEqual({ [older.key.id]: 'revoked', [newer.key.id]: 'revoked', [newest.key.id]: 'active' })
    expect(one("SELECT COUNT(*) AS n FROM audit_log WHERE action = 'REPLACED'")?.n).toBe(2)
    const refused = await callFrom('skill', '1.0.0', older.token)
    expect(((await refused.json()) as { error: { message: string } }).error.message).toContain('replaced by a newer one')
  })

  it('leaves the older key to its own end when the new one is revoked unused, and lets it be updated again', async () => {
    const older = await newKey()
    const newer = await data(await owner('POST', '/v1/ai-keys', { label: 'Newer', replaces: older.key.id }), AiKeyCreatedData)
    await owner('DELETE', `/v1/ai-keys/${newer.key.id}`)
    expect((await listed()).find((key) => key.id === older.key.id)).toMatchObject({ state: 'active', replacedBy: null })
    await data(await owner('POST', '/v1/ai-keys', { label: 'Newer still', replaces: older.key.id }), AiKeyCreatedData)
  })

  it('updates only a person\'s own working key, and does not count the one being replaced', async () => {
    const created = await newKey()
    // A super admin may revoke it, but never gets a key in another person's name.
    expect(await errorCode(await owner('POST', '/v1/ai-keys', { label: 'Mine now', replaces: created.key.id }, 'super_admin', 'u-admin'), 404)).toBe('AI_KEY_NOT_FOUND')
    for (let i = 1; i < AI_KEY_MAX_OPEN; i += 1) await newKey(`Key ${i}`)
    const newer = await data(await owner('POST', '/v1/ai-keys', { label: 'At the limit', replaces: created.key.id }), AiKeyCreatedData)
    expect(await errorCode(await owner('POST', '/v1/ai-keys', { label: 'One more' }), 409)).toBe('AI_KEY_TOO_MANY')
    let head = newer.key.id
    for (let open = AI_KEY_MAX_OPEN + 1; open < AI_KEY_MAX_OPEN * 2; open += 1) head = (await data(await owner('POST', '/v1/ai-keys', { label: 'Chain', replaces: head }), AiKeyCreatedData)).key.id
    expect(await errorCode(await owner('POST', '/v1/ai-keys', { label: 'Chain', replaces: head }), 409)).toBe('AI_KEY_TOO_MANY')
    await owner('DELETE', `/v1/ai-keys/${head}`)
    expect(await errorCode(await owner('POST', '/v1/ai-keys', { label: 'Gone', replaces: head }), 409)).toBe('AI_KEY_NOT_ACTIVE')
  })
})

describe('connector calls', () => {
  it('needs the gateway header and a known key', async () => {
    const created = await newKey()
    expect(await errorCode(await connector('GET', '/v1/ai/connector', created.token, undefined, null), 403)).toBe('AI_CONNECTOR_ONLY')
    expect(await errorCode(await connector('GET', '/v1/ai/connector', null), 401)).toBe('AI_KEY_INVALID')
    expect(await errorCode(await connector('GET', '/v1/ai/connector', 'krai_' + 'x'.repeat(43)), 401)).toBe('AI_KEY_INVALID')
    const who = await data(await connector('GET', '/v1/ai/connector', created.token), AiConnectorWhoData)
    expect(who).toMatchObject({ person: 'Dan', label: "Dan's GPT", types: ['Emails', 'PhoneCalls', 'Notes'] })
  })

  it('works only while the owner is signed in, within their idle limit', async () => {
    const created = await newKey()
    run('DELETE FROM kr_session')
    expect(await errorCode(await connector('GET', '/v1/ai/connector', created.token), 403)).toBe('AI_KEY_OWNER_SIGNED_OUT')
    signIn('u-dan', 90)
    expect(await errorCode(await connector('GET', '/v1/ai/connector', created.token), 403)).toBe('AI_KEY_OWNER_SIGNED_OUT')
    run(`INSERT INTO user_preference (user_id, preference_key, value_json, created_at, updated_at) VALUES ('u-dan', 'session', '{"autoLogoutMinutes":120}', '2026-12-10T00:00:00Z', '2026-12-10T00:00:00Z')`)
    await data(await connector('GET', '/v1/ai/connector', created.token), AiConnectorWhoData)
    run(`UPDATE kr_session SET revoked_at = '2026-12-10T00:00:00Z'`)
    expect(await errorCode(await connector('GET', '/v1/ai/connector', created.token), 403)).toBe('AI_KEY_OWNER_SIGNED_OUT')
  })

  it('refuses a key whose owner is no longer active staff', async () => {
    const created = await newKey()
    run(`UPDATE user SET is_active = 0 WHERE id = 'u-dan'`)
    expect(await errorCode(await connector('GET', '/v1/ai/connector', created.token), 403)).toBe('AI_KEY_OWNER_NOT_STAFF')
  })

  it('finds active clients by number or name, with their matters, and every practice account after the real clients', async () => {
    const created = await newKey()
    const byNumber = await data(await connector('GET', '/v1/ai/clients?q=055', created.token), AiClientSearchData)
    expect(byNumber.matches[0]).toMatchObject({ clientId: 'cl-55', clientNumber: '055', name: 'Ann Client' })
    expect(byNumber.matches[0]!.matters.map((m) => m.matterNumber)).toEqual(['055.0', '055.1'])
    const byName = await data(await connector('GET', '/v1/ai/clients?q=Ann', created.token), AiClientSearchData)
    // Annie is the admin's practice account; Dan's key finds it too, last and marked.
    expect(byName.matches.map((m) => m.clientNumber)).toEqual(['055', '066', '901'])
    expect(byName.matches.map((m) => m.practice)).toEqual([undefined, undefined, true])
    // The shared practice account (no owner), by number and by name.
    for (const q of ['304', 'Santa']) {
      const shared = await data(await connector('GET', `/v1/ai/clients?q=${q}`, created.token), AiClientSearchData)
      expect(shared.matches).toMatchObject([{ clientNumber: '304', practice: true, matters: [{ matterNumber: '304.0' }] }])
    }
    const wild = await data(await connector('GET', '/v1/ai/clients?q=%25', created.token), AiClientSearchData)
    expect(wild.matches).toEqual([])
  })
})

describe('entries', () => {
  it('saves an entry as the owner on the .0 matter, with the badge, and answers the same entry for a repeated request key', async () => {
    const created = await newKey()
    const body = entry()
    const saved = await data(await connector('POST', '/v1/ai/workstream-entries', created.token, body), AiEntryData)
    expect(saved).toMatchObject({ created: true, clientNumber: '055', matterNumber: '055.0', label: "Dan's GPT" })
    const row = one('SELECT performed_by_user_id, subgroup, note_format, note_body FROM workstream_activity WHERE wsid = ?', saved.wsid)
    expect(row).toMatchObject({ performed_by_user_id: 'u-dan', subgroup: 'Emails', note_format: 'plain', note_body: 'Emailed Ann the draft will for review.' })
    const audit = one("SELECT actor_user_id, client_id, new_json FROM audit_log WHERE resource = 'workstream' AND action = 'CREATE'")
    expect(audit).toMatchObject({ actor_user_id: 'u-dan', client_id: 'cl-55' })
    expect(String(audit?.new_json)).toContain(created.key.id)
    const again = await data(await connector('POST', '/v1/ai/workstream-entries', created.token, body), AiEntryData)
    expect(again).toMatchObject({ wsid: saved.wsid, created: false })
    expect(one('SELECT COUNT(*) AS n FROM workstream_activity')?.n).toBe(1)
    // The WorkStream read carries the badge.
    clearSessionCache()
    const read = await app.request(`/v1/workstream/${saved.wsid}`, { headers: SIGNED_IN_HEADERS }, signedInEnv('attorney', { krhomebase: env.db }, 'u-dan'))
    const activity = (await data(read, WorkstreamSavedData)).activity
    expect(activity.aiKey).toEqual({ id: created.key.id, label: "Dan's GPT", ownerUserId: 'u-dan' })
    expect(one('SELECT last_used_at FROM ai_connector_key')?.last_used_at).toBeTruthy()
  })

  it('uses a named matter, and refuses an unknown client, a matter of another client and a time out of range', async () => {
    const created = await newKey()
    const saved = await data(await connector('POST', '/v1/ai/workstream-entries', created.token, entry({ client: 'cl-55', matter: '055.1', type: 'PhoneCalls' })), AiEntryData)
    expect(saved.matterNumber).toBe('055.1')
    expect(await errorCode(await connector('POST', '/v1/ai/workstream-entries', created.token, entry({ client: '999' })), 404)).toBe('AI_CLIENT_NOT_FOUND')
    // Another person's practice account and the shared one take entries from anyone's key.
    for (const client of ['901', '304']) {
      const practice = await data(await connector('POST', '/v1/ai/workstream-entries', created.token, entry({ client })), AiEntryData)
      expect(practice).toMatchObject({ created: true, clientNumber: client, matterNumber: `${client}.0` })
    }
    expect(await errorCode(await connector('POST', '/v1/ai/workstream-entries', created.token, entry({ matter: '066.0' })), 404)).toBe('AI_MATTER_NOT_FOUND')
    const future = new Date(Date.now() + 3_600_000).toISOString()
    expect(await errorCode(await connector('POST', '/v1/ai/workstream-entries', created.token, entry({ activityAt: future })), 422)).toBe('AI_ENTRY_TIME_INVALID')
    expect(await errorCode(await connector('POST', '/v1/ai/workstream-entries', created.token, entry({ type: 'Tasks' })), 422)).toBe('VALIDATION_FAILED')
    expect(await errorCode(await connector('POST', '/v1/ai/workstream-entries', created.token, { type: 'Notes', subject: 'x', note: 'y', requestKey: 'abcdef1' }), 422)).toBe('VALIDATION_FAILED')
  })

  it('saves checked links and code chips, answers the entry\'s address, and tells an old skill it is out of date (docs/25)', async () => {
    const created = await newKey()
    const body = entry({
      note: 'About Client 055 & Matter 055.1.\nNot Client 999, Matter 066.9. Practice: Client 901.',
      links: [
        { address: 'https://drive.google.com/file/d/abc/view?usp=sharing', label: 'Signed <b>deed' },
        { address: 'https://www.example.com/page?id=7&utm_source=mail' },
      ],
    })
    const res = await app.request('/v1/ai/workstream-entries', { method: 'POST', headers: { 'content-type': 'application/json', 'x-kr-gateway': 'ai-connector', authorization: `Bearer ${created.token}`, 'x-kr-skill-version': '1.0.0' }, body: JSON.stringify(body) }, { krhomebase: env.db, KR_APP_BASE_URL: 'http://localhost:3011/' } as unknown as Env)
    const saved = await data(res, AiEntryData)
    expect(saved).toMatchObject({ created: true, linkCount: 2, openUrl: `http://localhost:3011/?go=workstream&goId=${saved.wsid}` })
    expect(saved.skillNotice).toContain('1.0.0')
    const row = one('SELECT note_format, note_body FROM workstream_activity WHERE wsid = ?', saved.wsid)
    expect(row?.note_format).toBe('html')
    const html = String(row?.note_body)
    expect(html).toContain('data-ws-tag="client" data-ws-code="055"')
    expect(html).toContain('data-ws-tag="matter" data-ws-code="m55-1" data-ws-client="cl-55"')
    // A number with no record stays words; another person's practice account is a chip.
    expect(html).toContain('Not Client 999, Matter 066.9. Practice: ')
    expect(html).toContain('data-ws-tag="client" data-ws-code="901"')
    clearSessionCache()
    const read = await app.request(`/v1/workstream/${saved.wsid}`, { headers: SIGNED_IN_HEADERS }, signedInEnv('attorney', { krhomebase: env.db }, 'u-dan'))
    expect((await data(read, WorkstreamSavedData)).activity.aiLinks).toEqual([
      { kind: 'drive', address: 'https://drive.google.com/file/d/abc/view?usp=sharing', host: 'drive.google.com', label: 'Signed b deed' },
      { kind: 'web', address: 'https://www.example.com/page?id=7', host: 'www.example.com', label: 'www.example.com' },
    ])
    // The same request key answers the same entry, its links counted.
    expect(await data(await connector('POST', '/v1/ai/workstream-entries', created.token, body), AiEntryData)).toMatchObject({ wsid: saved.wsid, created: false, linkCount: 2, openUrl: `https://krhomebase.com/?go=workstream&goId=${saved.wsid}` })
  })

  it('refuses the whole entry for one link that is not allowed, and more than five links', async () => {
    const created = await newKey()
    const good = { address: 'https://example.com/' }
    expect(await errorCode(await connector('POST', '/v1/ai/workstream-entries', created.token, entry({ links: [good, { address: 'https://bit.ly/abc' }] })), 422)).toBe('AI_LINK_NOT_ALLOWED')
    expect(await errorCode(await connector('POST', '/v1/ai/workstream-entries', created.token, entry({ links: Array(6).fill(good) })), 422)).toBe('VALIDATION_FAILED')
    expect(one('SELECT COUNT(*) AS n FROM workstream_activity')?.n).toBe(0)
  })

  it('stops at the hourly limit', async () => {
    const created = await newKey()
    for (let i = 0; i < AI_KEY_HOURLY_LIMIT; i += 1) await data(await connector('POST', '/v1/ai/workstream-entries', created.token, entry()), AiEntryData)
    expect(await errorCode(await connector('POST', '/v1/ai/workstream-entries', created.token, entry()), 429)).toBe('AI_KEY_LIMIT')
  })

  it('revokes a key after too many refused calls in an hour', async () => {
    const created = await newKey()
    for (let i = 0; i < AI_KEY_RUNAWAY_REFUSALS - 1; i += 1) {
      expect(await errorCode(await connector('POST', '/v1/ai/workstream-entries', created.token, entry({ client: '999' })), 404)).toBe('AI_CLIENT_NOT_FOUND')
    }
    expect(await errorCode(await connector('POST', '/v1/ai/workstream-entries', created.token, entry({ client: '999' })), 401)).toBe('AI_KEY_INVALID')
    expect(one('SELECT revoked_reason FROM ai_connector_key')?.revoked_reason).toBe('runaway')
    expect(one("SELECT COUNT(*) AS n FROM audit_log WHERE action = 'RUNAWAY_STOP'")?.n).toBe(1)
  })
})

describe('wipe', () => {
  it('reports, then removes only the entries no person changed, each with its audit row', async () => {
    const created = await newKey()
    const first = await data(await connector('POST', '/v1/ai/workstream-entries', created.token, entry()), AiEntryData)
    const second = await data(await connector('POST', '/v1/ai/workstream-entries', created.token, entry()), AiEntryData)
    const third = await data(await connector('POST', '/v1/ai/workstream-entries', created.token, entry()), AiEntryData)
    run(`UPDATE workstream_activity SET updated_at = '2099-01-01T00:00:00.000Z' WHERE wsid = ?`, second.wsid)
    const activity = one('SELECT id FROM workstream_activity WHERE wsid = ?', third.wsid)!.id as string
    run(`INSERT INTO workstream_activity_comment (id, workstream_activity_id, user_id, note_body, created_at) VALUES ('wsc-1', ?, 'u-dan', 'Looks right', '2026-12-10T00:00:00Z')`, activity)

    const listed = await data(await owner('GET', `/v1/ai-keys/${created.key.id}/entries`), AiKeyEntriesData)
    expect(listed.entries).toHaveLength(3)
    const report = await data(await owner('POST', `/v1/ai-keys/${created.key.id}/wipe`, { confirm: false }), AiKeyWipeData)
    expect(report.confirmed).toBe(false)
    expect(report.removed.map((e) => e.wsid)).toEqual([first.wsid])
    expect(Object.fromEntries(report.kept.map((e) => [e.wsid, e.keptBecause]))).toEqual({ [second.wsid]: ['edited'], [third.wsid]: ['comments'] })
    expect(one('SELECT COUNT(*) AS n FROM workstream_activity')?.n).toBe(3)

    const done = await data(await owner('POST', `/v1/ai-keys/${created.key.id}/wipe`, { confirm: true }), AiKeyWipeData)
    expect(done.confirmed).toBe(true)
    expect(done.removed.map((e) => e.wsid)).toEqual([first.wsid])
    expect(one('SELECT COUNT(*) AS n FROM workstream_activity WHERE wsid = ?', first.wsid)?.n).toBe(0)
    expect(one('SELECT COUNT(*) AS n FROM workstream_activity')?.n).toBe(2)
    expect(one("SELECT COUNT(*) AS n FROM audit_log WHERE resource = 'workstream' AND action = 'DELETE'")?.n).toBe(1)
    expect(one("SELECT COUNT(*) AS n FROM audit_log WHERE action = 'AI_WIPE'")?.n).toBe(1)
  })

  it('reaches only the last 30 days, and a revoked key only for 7 days after it stopped', async () => {
    const created = await newKey()
    const recent = await data(await connector('POST', '/v1/ai/workstream-entries', created.token, entry()), AiEntryData)
    const old = await data(await connector('POST', '/v1/ai/workstream-entries', created.token, entry()), AiEntryData)
    const oldId = one('SELECT id FROM workstream_activity WHERE wsid = ?', old.wsid)!.id as string
    run(`UPDATE ai_connector_entry SET created_at = ? WHERE activity_id = ?`, new Date(Date.now() - 40 * 86_400_000).toISOString(), oldId)

    const listed = await data(await owner('GET', '/v1/ai-keys'), AiKeysData)
    expect(listed.keys[0]).toMatchObject({ wipeOpen: true, wipeClosesAt: null })
    // Dan (preferred name) has one key labeled "Dan's GPT": the next suggestion starts at _1.
    expect(listed.suggestedLabel).toBe('Dan API Key_1')
    const report = await data(await owner('POST', `/v1/ai-keys/${created.key.id}/wipe`, { confirm: false }), AiKeyWipeData)
    expect(report.removed.map((e) => e.wsid)).toEqual([recent.wsid])

    // Revoked 3 days ago: still open, until 7 days after the revoke.
    run(`UPDATE ai_connector_key SET revoked_at = ?, revoked_reason = 'owner'`, new Date(Date.now() - 3 * 86_400_000).toISOString())
    const revoked = (await data(await owner('GET', '/v1/ai-keys'), AiKeysData)).keys[0]!
    expect(revoked.wipeOpen).toBe(true)
    expect(Date.parse(revoked.wipeClosesAt!)).toBeGreaterThan(Date.now())
    const done = await data(await owner('POST', `/v1/ai-keys/${created.key.id}/wipe`, { confirm: true }), AiKeyWipeData)
    expect(done.removed.map((e) => e.wsid)).toEqual([recent.wsid])
    expect(one('SELECT COUNT(*) AS n FROM workstream_activity WHERE wsid = ?', old.wsid)?.n).toBe(1)

    // Revoked 8 days ago: closed.
    run(`UPDATE ai_connector_key SET revoked_at = ?`, new Date(Date.now() - 8 * 86_400_000).toISOString())
    expect((await data(await owner('GET', '/v1/ai-keys'), AiKeysData)).keys[0]!.wipeOpen).toBe(false)
    expect(await errorCode(await owner('POST', `/v1/ai-keys/${created.key.id}/wipe`, { confirm: false }), 409)).toBe('AI_KEY_WIPE_CLOSED')
  })

  it('is refused for another person\'s key', async () => {
    const created = await newKey()
    run(`INSERT INTO user (id, email, password_hash, role) VALUES ('u-sam', 'sam@example.com', 'x', 'staff')`)
    expect(await errorCode(await owner('POST', `/v1/ai-keys/${created.key.id}/wipe`, { confirm: true }, 'staff', 'u-sam'), 404)).toBe('AI_KEY_NOT_FOUND')
  })
})

describe('rules', () => {
  it('reads the idle limit and the signed-in rule', () => {
    expect(idleMinutesOf(null)).toBe(60)
    expect(idleMinutesOf('{"autoLogoutMinutes":15}')).toBe(15)
    expect(idleMinutesOf('not json')).toBe(60)
    const now = new Date('2026-12-10T12:00:00Z')
    expect(isSignedIn([{ last_seen_at: '2026-12-10T11:30:00Z', session_preference: null }], now)).toBe(true)
    expect(isSignedIn([{ last_seen_at: '2026-12-10T11:30:00Z', session_preference: '{"autoLogoutMinutes":15}' }], now)).toBe(false)
    expect(isSignedIn([], now)).toBe(false)
  })

  it('takes a time up to 7 days back and not in the future', () => {
    const now = new Date('2026-12-10T12:00:00Z')
    expect(entryTime(undefined, now)).toBe('2026-12-10T12:00:00.000Z')
    expect(entryTime('2026-12-04T12:00:00Z', now)).toBe('2026-12-04T12:00:00.000Z')
    expect(entryTime('2026-12-01T12:00:00Z', now)).toBeNull()
    expect(entryTime('2026-12-10T13:00:00Z', now)).toBeNull()
  })

  it('names why a wipe keeps an entry', () => {
    const base = { activity_id: 'a', wsid: 'W', client_id: null, client_number: null, client_name: null, subgroup: 'Notes', subject: 's', created_at: 't1', updated_at: 't1', comment_count: 0, time_entry_count: 0, task_count: 0 }
    expect(keptBecause(base)).toEqual([])
    expect(keptBecause({ ...base, updated_at: 't2', time_entry_count: 1, task_count: 1 })).toEqual(['edited', 'time-entry', 'task'])
  })
})
