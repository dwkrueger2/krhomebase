/**
 * What other people changed (API patch 119): `GET /v1/changes` against an in-memory Schema 9.0 with audit rows, and
 * the mapping from resources to areas.
 *
 * Run: pnpm --dir apps/api exec vitest run src/features/changes/changes.test.ts
 */

import type { DatabaseSync } from 'node:sqlite'
import { ChangesData, ErrorEnvelope } from '@krhomebase/contracts'
import { beforeEach, describe, expect, it } from 'vitest'
import { createApp } from '../../app.ts'
import { clearSessionCache } from '../../platform/sessionClient.ts'
import { createTestD1, SIGNED_IN_HEADERS, signedInEnv } from '../../../test/fakes.ts'
import { changesFromRows, readChanges } from './rules.ts'

const app = createApp()

let env: { db: D1Database; sqlite: DatabaseSync }

beforeEach(() => {
  env = createTestD1({ fullSchema: true })
  clearSessionCache()
})

/** One audit row; `at` is an ISO time. */
function audit(resource: string, at: string, clientId: string | null = null, success = 1) {
  if (clientId) env.sqlite.prepare(`INSERT OR IGNORE INTO client (id, client_number, display_name, client_type, status) VALUES (?, ?, ?, 'group', 'active')`).run(clientId, clientId.replace(/\D/g, '') || '999', clientId)
  env.sqlite
    .prepare(`INSERT INTO audit_log (id, action, target_table, target_id, client_id, resource, success, created_at) VALUES (?, 'UPDATE', 't', 'x', ?, ?, ?, ?)`)
    .run(crypto.randomUUID(), clientId, resource, success, at)
}

async function ask(since?: string, role = 'staff') {
  clearSessionCache()
  const path = since ? `/v1/changes?since=${encodeURIComponent(since)}` : '/v1/changes'
  return app.request(path, { headers: SIGNED_IN_HEADERS }, signedInEnv(role, { krhomebase: env.db }))
}

async function dataOf(res: Response) {
  expect(res.status).toBe(200)
  return ChangesData.parse(((await res.json()) as { data: unknown }).data)
}

describe('changes', () => {
  it('answers only now to the first question', async () => {
    audit('contacts', new Date().toISOString())
    const data = await dataOf(await ask())
    expect(data.changes).toEqual([])
    expect(data.more).toBe(false)
    expect(Date.parse(data.now)).toBeGreaterThan(0)
  })

  it('names the areas changed since, one item each, billing per client', async () => {
    const since = new Date(Date.now() - 60_000).toISOString()
    const recent = (seconds: number) => new Date(Date.now() - seconds * 1000).toISOString()
    const latest101 = recent(20)
    audit('billing', recent(30), 'cl-101')
    audit('billing', latest101, 'cl-101')
    audit('billing', recent(10), 'cl-202')
    audit('leads', recent(5))
    audit('preferences', recent(4))
    audit('contacts', recent(3), null, 0)
    audit('contacts', recent(600))
    const data = await dataOf(await ask(since))
    expect(data.more).toBe(false)
    expect(data.changes.map((item) => [item.area, item.clientId])).toEqual([
      ['leads', null],
      ['contacts', null],
      ['billing', 'cl-202'],
      ['billing', 'cl-101'],
    ])
    expect(data.changes.find((item) => item.clientId === 'cl-101')?.at).toBe(latest101)
  })

  it('answers more for a question that reaches too far back, or is not a time', async () => {
    expect((await dataOf(await ask(new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString()))).more).toBe(true)
    expect((await dataOf(await ask('yesterday'))).more).toBe(true)
  })

  it('refuses a client (403) and someone signed out (401)', async () => {
    expect((await ask(undefined, 'client')).status).toBe(403)
    const res = await app.request('/v1/changes', {}, signedInEnv('staff', { krhomebase: env.db }))
    expect(res.status).toBe(401)
    expect(ErrorEnvelope.safeParse(await res.json()).success).toBe(true)
  })

  it('maps account people and matters to contacts and that client\'s billing, and drops billing without a client', () => {
    const items = changesFromRows([
      { resource: 'clients', client_id: 'cl-1', at: '2026-12-07T10:00:02.000Z' },
      { resource: 'matters', client_id: 'cl-1', at: '2026-12-07T10:00:01.000Z' },
      { resource: 'billing', client_id: null, at: '2026-12-07T10:00:03.000Z' },
      { resource: 'gpt', client_id: null, at: '2026-12-07T10:00:04.000Z' },
    ])
    expect(items).toEqual([
      { area: 'contacts', clientId: null, at: '2026-12-07T10:00:02.000Z' },
      { area: 'billing', clientId: 'cl-1', at: '2026-12-07T10:00:02.000Z' },
    ])
  })

  it('maps WorkStream and tasks to the WorkStream with their client, and users and role sets to the users (API patch 126)', () => {
    const items = changesFromRows([
      { resource: 'workstream', client_id: 'cl-1', at: '2026-12-09T10:00:04.000Z' },
      { resource: 'workstream', client_id: null, at: '2026-12-09T10:00:03.000Z' },
      { resource: 'tasks', client_id: 'cl-2', at: '2026-12-09T10:00:02.000Z' },
      { resource: 'role-sets', client_id: null, at: '2026-12-09T10:00:01.000Z' },
      { resource: 'users', client_id: null, at: '2026-12-09T10:00:00.000Z' },
    ])
    expect(items).toEqual([
      { area: 'workstream', clientId: 'cl-1', at: '2026-12-09T10:00:04.000Z' },
      { area: 'workstream', clientId: null, at: '2026-12-09T10:00:03.000Z' },
      { area: 'tasks', clientId: null, at: '2026-12-09T10:00:02.000Z' },
      { area: 'workstream', clientId: 'cl-2', at: '2026-12-09T10:00:02.000Z' },
      { area: 'users', clientId: null, at: '2026-12-09T10:00:01.000Z' },
      { area: 'contacts', clientId: null, at: '2026-12-09T10:00:00.000Z' },
    ])
  })

  it("tells a person of their own timer saves only, never another person's", async () => {
    const since = new Date(Date.now() - 60_000).toISOString()
    const at = new Date(Date.now() - 5_000).toISOString()
    const own = (userId: string) =>
      env.sqlite
        .prepare(`INSERT INTO audit_log (id, action, target_table, target_id, actor_user_id, resource, success, created_at) VALUES (?, 'SAVE', 'user_timer', ?, ?, 'timers', 1, ?)`)
        .run(crypto.randomUUID(), userId, userId, at)
    env.sqlite.exec(`INSERT INTO user (id, email, password_hash, role) VALUES ('someone-else', 'else@example.com', 'x', 'staff'), ('user-test-1', 'test.person@example.com', 'x', 'staff')`)
    own('someone-else')
    expect((await dataOf(await ask(since))).changes).toEqual([])
    own('user-test-1')
    expect((await dataOf(await ask(since))).changes).toEqual([{ area: 'timers', clientId: null, at }])
  })

  it('says more when the changes are over the limit', async () => {
    const queries = { latestSince: async (_since: string, _resources: readonly string[], limit: number) => Array.from({ length: limit }, (_, index) => ({ resource: 'billing', client_id: `cl-${index}`, at: '2026-12-07T10:00:00.000Z' })) }
    const answer = await readChanges(queries, '2026-12-07T09:59:00.000Z', new Date('2026-12-07T10:00:10.000Z'))
    expect(answer.more).toBe(true)
    expect(answer.changes).toHaveLength(200)
  })
})
