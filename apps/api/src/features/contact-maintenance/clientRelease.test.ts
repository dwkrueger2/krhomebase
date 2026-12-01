// file: apps/api/src/features/contact-maintenance/clientRelease.test.ts
/**
 * Releasing a client account made by mistake (FB-0028, API patch 65), against an in-memory copy of the real Schema
 * 8.0. Made-up people only. Checks: super admin only; an account with only its General Matter has no history and is
 * released (account, matter, party and member rows gone, its earlier audit rows kept with the links cleared, a
 * `client_release` audit row, the number free again); the confirmation phrase; an account with WorkStream activity,
 * another matter or another member lists that history and is refused; a contact with no account.
 *
 * Run: pnpm --dir apps/api exec vitest run src/features/contact-maintenance/clientRelease.test.ts
 */

import type { DatabaseSync } from 'node:sqlite'
import { ClientReleaseData, ClientReleasePreflightData, ErrorEnvelope } from '@krhomebase/contracts'
import { beforeEach, describe, expect, it } from 'vitest'
import { createApp } from '../../app.ts'
import { clearSessionCache } from '../../platform/sessionClient.ts'
import { createTestD1, SIGNED_IN_HEADERS, signedInEnv } from '../../../test/fakes.ts'

const app = createApp()
const OLD = '2026-01-01T00:00:00.000Z'

function seed(sqlite: DatabaseSync) {
  const run = (sql: string, ...values: Array<string | number | null>) => sqlite.prepare(sql).run(...values)
  run(`INSERT INTO user (id, email, password_hash, role) VALUES ('user-admin', 'admin@example.com', 'x', 'super_admin')`)
  run(`INSERT INTO lookup (id, category, value, label) VALUES ('lk_matter_status_open', 'matter_status', 'open', 'Open'), ('lk_practice_area_miscellaneous', 'practice_area', 'misc', 'Misc'), ('lk_party_role_primary_client', 'party_role', 'pc', 'Primary Client')`)
  const client = (person: string, clientId: string, number: string) => {
    run(`INSERT INTO individual (id, first_name, last_name, created_at, updated_at) VALUES (?1, 'Sam', ?2, ?3, ?3)`, person, person, OLD)
    run(`INSERT INTO client (id, client_number, client_type, individual_id, display_name, status, created_at) VALUES (?1, ?2, 'individual', ?3, ?4, 'inactive', ?5)`, clientId, number, person, `Sam ${person}`, OLD)
    matter(clientId, `${clientId}-0`, `${number}.0`)
  }
  const matter = (clientId: string, id: string, number: string) => {
    run(`INSERT INTO matter (id, matter_number, title, practice_area_lookup_id, status_lookup_id, created_by_user_id) VALUES (?1, ?2, ?3, 'lk_practice_area_miscellaneous', 'lk_matter_status_open', 'user-admin')`, id, number, number.endsWith('.0') ? 'Client General Matters' : 'Estate plan')
    run(`INSERT INTO matter_party (id, matter_id, client_id, party_role_lookup_id, is_primary_client) VALUES (?1, ?2, ?3, 'lk_party_role_primary_client', 1)`, `mp-${id}`, id, clientId)
  }
  // 308: made by mistake, nothing but its General Matter and the audit rows its creation wrote.
  client('ind-mistake', 'cl-308', '308')
  run(`INSERT INTO client_member (id, client_id, individual_id, member_role, is_primary) VALUES ('cm-308', 'cl-308', 'ind-mistake', 'primary', 1)`)
  run(`INSERT INTO audit_log (id, action, target_table, target_id, actor_user_id, source, resource, client_id, matter_id, success, created_at) VALUES ('aud-old', 'CREATE', 'client', 'cl-308', 'user-admin', 'krhomebase-api', 'contacts', 'cl-308', 'cl-308-0', 1, ?1)`, OLD)
  // 309: real work on it.
  client('ind-worked', 'cl-309', '309')
  matter('cl-309', 'cl-309-1', '309.1')
  run(`INSERT INTO workstream_activity (id, wsid, client_id, matter_id, subgroup, activity_at, subject, note_body, note_format, performed_by_user_id, created_at) VALUES ('wa-1', 'WS00001', 'cl-309', 'cl-309-0', 'Notes', ?1, 'Call', 'Called', 'plain', 'user-admin', ?1)`, OLD)
  run(`INSERT INTO individual (id, first_name, last_name, created_at, updated_at) VALUES ('ind-spouse', 'Pat', 'Spouse', ?1, ?1), ('ind-none', 'No', 'Account', ?1, ?1)`, OLD)
  run(`INSERT INTO client_member (id, client_id, individual_id, member_role) VALUES ('cm-309', 'cl-309', 'ind-spouse', 'spouse')`)
}

let env: { db: D1Database; sqlite: DatabaseSync }

beforeEach(() => {
  env = createTestD1({ fullSchema: true })
  seed(env.sqlite)
  clearSessionCache()
})

async function post(path: string, body: unknown, role = 'super_admin') {
  clearSessionCache()
  return app.request(path, { method: 'POST', headers: { ...SIGNED_IN_HEADERS, 'content-type': 'application/json' }, body: JSON.stringify(body) }, signedInEnv(role, { krhomebase: env.db }, 'user-admin'))
}
const data = async (res: Response) => ((await res.json()) as { data: unknown }).data
const code = async (res: Response) => ErrorEnvelope.parse(await res.json()).error.code
const row = <T,>(sql: string, ...values: string[]) => env.sqlite.prepare(sql).get(...values) as T
const mistake = { sourceKind: 'individual', sourceContactId: 'ind-mistake' }
const worked = { sourceKind: 'individual', sourceContactId: 'ind-worked' }

describe('client release (FB-0028)', () => {
  it('is for super admins only', async () => {
    expect((await post('/v1/contact-maintenance/client-release-preflight', mistake, 'admin')).status).toBe(403)
  })

  it('finds no history on an account with only its General Matter, and releases it with the exact phrase', async () => {
    const check = ClientReleasePreflightData.parse(await data(await post('/v1/contact-maintenance/client-release-preflight', mistake)))
    expect(check).toMatchObject({ clientId: 'cl-308', clientNumber: '308', status: 'inactive', history: [], releaseAllowed: true })

    expect(await code(await post('/v1/contact-maintenance/client-release', { ...mistake, confirmationPhrase: 'RELEASE 309' }))).toBe('VALIDATION_MAINTENANCE_CONFIRMATION_MISMATCH')
    const released = ClientReleaseData.parse(await data(await post('/v1/contact-maintenance/client-release', { ...mistake, confirmationPhrase: 'RELEASE 308' })))
    expect(released).toEqual({ released: true, sourceContactId: 'ind-mistake', clientNumber: '308' })

    expect(row("SELECT id FROM client WHERE id = 'cl-308'")).toBeUndefined()
    expect(row("SELECT id FROM matter WHERE id = 'cl-308-0'")).toBeUndefined()
    expect(row("SELECT id FROM matter_party WHERE matter_id = 'cl-308-0'")).toBeUndefined()
    expect(row("SELECT id FROM client_member WHERE id = 'cm-308'")).toBeUndefined()
    // The earlier audit row stays, without its links; the release is recorded.
    expect(row("SELECT client_id, matter_id, target_id FROM audit_log WHERE id = 'aud-old'")).toEqual({ client_id: null, matter_id: null, target_id: 'cl-308' })
    expect(JSON.parse(row<{ new_json: string }>("SELECT new_json FROM audit_log WHERE action = 'client_release'").new_json)).toMatchObject({ clientNumber: '308', generalMatters: ['308.0'] })
    // The person stays; the number is free.
    expect(row("SELECT id FROM individual WHERE id = 'ind-mistake'")).toBeTruthy()
    expect(row("SELECT id FROM client WHERE client_number = '308'")).toBeUndefined()
    expect(await code(await post('/v1/contact-maintenance/client-release-preflight', mistake))).toBe('CONTACT_MAINTENANCE_CLIENT_NOT_FOUND')
  })

  it('lists the history of an account with work on it, and refuses to release it', async () => {
    const check = ClientReleasePreflightData.parse(await data(await post('/v1/contact-maintenance/client-release-preflight', worked)))
    expect(check.releaseAllowed).toBe(false)
    expect(check.history).toEqual(expect.arrayContaining([
      { code: 'matter', label: 'Matter 309.1 Estate plan', count: 1 },
      { code: 'workstream_activity', label: 'WorkStream activity', count: 1 },
      { code: 'client_member_others', label: 'Other members of the account', count: 1 },
    ]))
    expect(await code(await post('/v1/contact-maintenance/client-release', { ...worked, confirmationPhrase: 'RELEASE 309' }))).toBe('CONTACT_MAINTENANCE_CLIENT_RELEASE_BLOCKED')
    expect(row("SELECT id FROM client WHERE id = 'cl-309'")).toBeTruthy()
  })

  it('says when the contact has no client account, or does not exist', async () => {
    expect(await code(await post('/v1/contact-maintenance/client-release-preflight', { sourceKind: 'individual', sourceContactId: 'ind-none' }))).toBe('CONTACT_MAINTENANCE_CLIENT_NOT_FOUND')
    expect(await code(await post('/v1/contact-maintenance/client-release-preflight', { sourceKind: 'individual', sourceContactId: 'ind-nobody' }))).toBe('CONTACT_MAINTENANCE_SOURCE_NOT_FOUND')
  })
})
