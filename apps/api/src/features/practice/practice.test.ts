// file: apps/api/src/features/practice/practice.test.ts
/**
 * Practice accounts (docs/19; migration 155), against an in-memory Schema 9.0 with foreign keys on. Made-up people only.
 * Checks: the mark route (super admin only, the owner rules, the history refusal), a user's new practice account (the
 * reindeer name, 901 and on, its General Matter, one per user), the next real client number ignoring practice
 * accounts, the users list's practice account, the WorkStream email rule (staff only, the dialog's staff list), the
 * firm feed leaving practice entries out unless asked, and the Stripe sandbox for a practice account.
 *
 * Run: pnpm --dir apps/api exec vitest run src/features/practice/practice.test.ts
 */

import type { DatabaseSync } from 'node:sqlite'
import { ClientPracticeData, ErrorEnvelope, UserPracticeAccountData, UsersData, WorkstreamEmailRecipientsData } from '@krhomebase/contracts'
import { beforeEach, describe, expect, it } from 'vitest'
import { createApp } from '../../app.ts'
import { clearSessionCache } from '../../platform/sessionClient.ts'
import { createTestD1, SIGNED_IN_HEADERS, signedInEnv } from '../../../test/fakes.ts'
import { billingStripeEnvironment } from '../card-payments/rules.ts'
import { clearPermissionCache } from '../permissions/rules.ts'

const app = createApp()
const OLD = '2026-01-01T00:00:00.000Z'

function seed(sqlite: DatabaseSync) {
  const run = (sql: string, ...values: Array<string | number | null>) => sqlite.prepare(sql).run(...values)
  for (const id of ['lk_practice_area_miscellaneous', 'lk_matter_status_open', 'lk_party_role_primary_client', 'lk_payment_type_check']) run("INSERT INTO lookup (id, category, value, label) VALUES (?1, 'test', ?1, ?1)", id)
  run(
    `INSERT INTO individual (id, icid, first_name, last_name, created_at, updated_at) VALUES
       ('ind-admin', 'IC1', 'Dana', 'Admin', ?1, ?1), ('ind-ann', 'IC2', 'Ann', 'Staff', ?1, ?1), ('ind-bo', 'IC3', 'Bo', 'Staff', ?1, ?1),
       ('ind-cat', 'IC4', 'Cat', 'Client', ?1, ?1), ('ind-santa', 'IC5', 'Santa', 'Clause', ?1, ?1)`,
    OLD,
  )
  run(`INSERT INTO individual_contact_method (id, individual_id, contact_type, value, is_primary) VALUES ('icm-cat', 'ind-cat', 'email', 'cat@example.com', 1)`)
  run(
    `INSERT INTO user (id, individual_id, email, password_hash, role, is_active) VALUES
       ('user-admin', 'ind-admin', 'admin@example.com', 'x', 'super_admin', 1), ('user-ann', 'ind-ann', 'ann@example.com', 'x', 'staff', 1),
       ('user-bo', 'ind-bo', 'bo@example.com', 'x', 'staff', 1), ('user-old', NULL, 'old@example.com', 'x', 'staff', 0)`,
  )
  // The super admin reads contacts through a role set (there is no implicit super admin for permissions).
  run(`INSERT INTO role_set (id, role_key, label, is_system) VALUES ('rs-admin', 'test_admin', 'Admin', 0)`)
  run(`INSERT INTO role_set_permission (id, role_set_id, permission_key, permission_label, permission_group, can_create, can_read, can_update) VALUES ('p1', 'rs-admin', 'contacts', 'Contacts', 'People', 1, 1, 1)`)
  run(`INSERT INTO user_role_set (id, user_id, role_set_id) VALUES ('urs-1', 'user-admin', 'rs-admin')`)
  run(`INSERT INTO client (id, client_number, client_type, individual_id, display_name, status, created_at, updated_at) VALUES ('cl-cat', '042', 'individual', 'ind-cat', 'Cat Client', 'active', ?1, ?1)`, OLD)
  run(
    `INSERT INTO client (id, client_number, client_type, individual_id, display_name, status, created_at, updated_at, is_practice, practice_owner_user_id)
     VALUES ('cl-santa', '304', 'individual', 'ind-santa', 'Santa Clause', 'active', ?1, ?1, 1, 'user-admin')`,
    OLD,
  )
  for (const [matter, number, client] of [['m-cat-0', '042.0', 'cl-cat'], ['m-santa-0', '304.0', 'cl-santa']] as const) {
    run(`INSERT INTO matter (id, matter_number, title, practice_area_lookup_id, status_lookup_id, created_by_user_id, created_at) VALUES (?1, ?2, 'General', 'lk_practice_area_miscellaneous', 'lk_matter_status_open', 'user-admin', ?3)`, matter, number, OLD)
    run(`INSERT INTO matter_party (id, matter_id, client_id, party_role_lookup_id, is_primary_client) VALUES (?1, ?2, ?3, 'lk_party_role_primary_client', 1)`, `mp-${matter}`, matter, client)
  }
  for (const [id, wsid, client, matter] of [['wsa-cat', 'WSCAT01', 'cl-cat', 'm-cat-0'], ['wsa-santa', 'WSSAN01', 'cl-santa', 'm-santa-0']] as const) {
    run(
      `INSERT INTO workstream_activity (id, wsid, client_id, matter_id, subgroup, activity_at, subject, note_body, note_format, next_steps_json, assignee_user_id, performed_by_user_id, created_at, updated_at)
       VALUES (?1, ?2, ?3, ?4, 'Notes', ?5, 'Note', 'Words', 'plain', '[]', 'user-admin', 'user-admin', ?5, ?5)`,
      id,
      wsid,
      client,
      matter,
      OLD,
    )
  }
}

let env: { db: D1Database; sqlite: DatabaseSync }

beforeEach(() => {
  env = createTestD1({ fullSchema: true })
  seed(env.sqlite)
  clearSessionCache()
  clearPermissionCache()
})

async function send(method: string, path: string, body?: unknown, role = 'super_admin') {
  clearSessionCache()
  return app.request(
    path,
    { method, headers: { ...SIGNED_IN_HEADERS, 'content-type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) },
    signedInEnv(role, { krhomebase: env.db }, role === 'super_admin' ? 'user-admin' : 'user-ann', role === 'super_admin' ? 'admin@example.com' : 'ann@example.com'),
  )
}
const dataOf = async <T,>(response: Response) => ((await response.json()) as { data: T }).data
async function code(response: Response, status: number) {
  expect(response.status).toBe(status)
  return ErrorEnvelope.parse(await response.json()).error.code
}
const one = <T,>(sql: string, ...values: string[]) => env.sqlite.prepare(sql).get(...values) as T

describe('the practice mark', () => {
  it('is set by a super admin only, with its owner and an audit row', async () => {
    expect((await send('PUT', '/v1/clients/cl-cat/practice', { isPractice: true, ownerUserId: 'user-ann' }, 'staff')).status).toBe(403)
    const response = await send('PUT', '/v1/clients/cl-cat/practice', { isPractice: true, ownerUserId: 'user-ann' })
    expect(response.status).toBe(200)
    expect(ClientPracticeData.parse(await dataOf(response))).toEqual({ clientId: 'cl-cat', clientNumber: '042', isPractice: true, ownerUserId: 'user-ann' })
    expect(one('SELECT is_practice, practice_owner_user_id FROM client WHERE id = ?', 'cl-cat')).toEqual({ is_practice: 1, practice_owner_user_id: 'user-ann' })
    expect(one<{ n: number }>("SELECT COUNT(*) AS n FROM audit_log WHERE action = 'PRACTICE' AND target_id = ?", 'cl-cat').n).toBe(1)
  })

  it('refuses an owner who already has one, an inactive owner and a missing account', async () => {
    expect(await code(await send('PUT', '/v1/clients/cl-cat/practice', { isPractice: true, ownerUserId: 'user-admin' }), 409)).toBe('PRACTICE_ACCOUNT_EXISTS')
    expect(await code(await send('PUT', '/v1/clients/cl-cat/practice', { isPractice: true, ownerUserId: 'user-old' }), 422)).toBe('PRACTICE_OWNER_NOT_FOUND')
    expect(await code(await send('PUT', '/v1/clients/cl-none/practice', { isPractice: true, ownerUserId: null }), 404)).toBe('PRACTICE_CLIENT_NOT_FOUND')
  })

  it('never changes on an account with billing history, but its owner may', async () => {
    env.sqlite
      .prepare(`INSERT INTO payment (id, payment_number, matter_id, client_id, received_date, payment_type_lookup_id, amount, unapplied_amount, created_by_user_id, created_at, updated_at) VALUES ('pay-1', 'PAY-1', 'm-santa-0', 'cl-santa', '2026-02-01', 'lk_payment_type_check', 10, 10, 'user-admin', ?1, ?1)`)
      .run(OLD)
    expect(await code(await send('PUT', '/v1/clients/cl-santa/practice', { isPractice: false }), 409)).toBe('PRACTICE_HAS_HISTORY')
    expect(one('SELECT is_practice FROM client WHERE id = ?', 'cl-santa')).toEqual({ is_practice: 1 })
    const moved = await send('PUT', '/v1/clients/cl-santa/practice', { isPractice: true, ownerUserId: 'user-bo' })
    expect(moved.status).toBe(200)
    expect(one('SELECT practice_owner_user_id FROM client WHERE id = ?', 'cl-santa')).toEqual({ practice_owner_user_id: 'user-bo' })
  })
})

describe("a user's practice account", () => {
  it('is named with a reindeer, numbered from 901 and has its General Matter', async () => {
    const response = await send('POST', '/v1/users/user-ann/practice-account', {})
    expect(response.status).toBe(201)
    const made = UserPracticeAccountData.parse(await dataOf(response))
    expect(made).toMatchObject({ clientNumber: '901', displayName: 'Rudolph Ann Clause', userId: 'user-ann' })
    expect(one('SELECT is_practice, practice_owner_user_id, client_type FROM client WHERE id = ?', made.clientId)).toEqual({ is_practice: 1, practice_owner_user_id: 'user-ann', client_type: 'individual' })
    expect(one('SELECT first_name, middle_name, last_name FROM individual WHERE id = ?', made.contactId)).toEqual({ first_name: 'Rudolph', middle_name: 'Ann', last_name: 'Clause' })
    expect(one<{ n: number }>("SELECT COUNT(*) AS n FROM matter m JOIN matter_party p ON p.matter_id = m.id WHERE m.matter_number = '901.0' AND p.client_id = ?", made.clientId).n).toBe(1)
    // The second takes the next reindeer and the next number; a chosen first name is kept.
    const second = UserPracticeAccountData.parse(await dataOf(await send('POST', '/v1/users/user-bo/practice-account', { firstName: 'Comet' })))
    expect(second).toMatchObject({ clientNumber: '902', displayName: 'Comet Bo Clause' })
  })

  it('is one per user, for active users only, and made by a super admin', async () => {
    expect(await code(await send('POST', '/v1/users/user-admin/practice-account', {}), 409)).toBe('PRACTICE_ACCOUNT_EXISTS')
    expect(await code(await send('POST', '/v1/users/user-old/practice-account', {}), 422)).toBe('PRACTICE_OWNER_NOT_FOUND')
    expect((await send('POST', '/v1/users/user-ann/practice-account', {}, 'staff')).status).toBe(403)
  })

  it('leaves the next real client number alone and shows on the users list', async () => {
    await send('POST', '/v1/users/user-ann/practice-account', {})
    expect(await dataOf<{ suggestedClientNumber: string }>(await send('GET', '/v1/clients/next-number'))).toEqual({ suggestedClientNumber: '043' })
    const list = UsersData.parse(await dataOf(await send('GET', '/v1/users')))
    expect(list.users.find((user) => user.id === 'user-ann')?.practiceAccount).toMatchObject({ clientNumber: '901', displayName: 'Rudolph Ann Clause' })
    expect(list.users.find((user) => user.id === 'user-admin')?.practiceAccount).toMatchObject({ clientId: 'cl-santa', clientNumber: '304' })
    expect(list.users.find((user) => user.id === 'user-bo')?.practiceAccount).toBeNull()
  })

  it('names its owner on the contact list, so the card can show whose it is (API patch 133)', async () => {
    const made = UserPracticeAccountData.parse(await dataOf(await send('POST', '/v1/users/user-ann/practice-account', {})))
    const contacts = await dataOf<{ contacts: Array<{ id: string; clientId: string | null; clientIsPractice?: boolean; clientPracticeOwnerUserId?: string | null }> }>(await send('GET', '/v1/contacts'))
    expect(contacts.contacts.find((row) => row.id === made.contactId)).toMatchObject({ clientId: made.clientId, clientIsPractice: true, clientPracticeOwnerUserId: 'user-ann' })
    expect(contacts.contacts.filter((row) => !row.clientIsPractice).every((row) => (row.clientPracticeOwnerUserId ?? null) === null)).toBe(true)
  })
})

describe('WorkStream on a practice account', () => {
  it('offers only staff addresses and refuses any other', async () => {
    const people = WorkstreamEmailRecipientsData.parse(await dataOf(await send('GET', '/v1/workstream/email/recipients?clientId=cl-santa')))
    expect(people.recipients).toEqual([])
    expect(people.practice?.staff.map((person) => person.email).sort()).toEqual(['admin@example.com', 'ann@example.com', 'bo@example.com'])
    // The signed-in person's own address is marked, so the dialog starts with Send to me (web patch 698).
    expect(people.practice?.staff.filter((person) => person.isViewer).map((person) => person.email)).toEqual(['admin@example.com'])
    const refused = await send('POST', '/v1/workstream/email', { clientId: 'cl-santa', to: ['admin@example.com'], cc: ['cat@example.com'], subject: 'Hi', message: 'Body' })
    expect(refused.status).toBe(422)
    const body = ErrorEnvelope.parse(await refused.json())
    expect(body.error.code).toBe('PRACTICE_RECIPIENT_NOT_ALLOWED')
    expect(body.error.details).toMatchObject({ refused: ['cat@example.com'] })
    // A real client is unchanged.
    expect(WorkstreamEmailRecipientsData.parse(await dataOf(await send('GET', '/v1/workstream/email/recipients?clientId=cl-cat'))).practice ?? null).toBeNull()
  })

  it('keeps practice entries out of the firm feed unless asked', async () => {
    const plain = await dataOf<{ activities: Array<{ wsid: string; clientIsPractice?: boolean }> }>(await send('GET', '/v1/workstream/feed'))
    expect(plain.activities.map((item) => item.wsid)).toEqual(['WSCAT01'])
    const all = await dataOf<{ activities: Array<{ wsid: string; clientIsPractice?: boolean }> }>(await send('GET', '/v1/workstream/feed?practice=true'))
    expect(all.activities.map((item) => [item.wsid, item.clientIsPractice]).sort()).toEqual([
      ['WSCAT01', false],
      ['WSSAN01', true],
    ])
  })
})

describe('money on a practice account', () => {
  it('is always the Stripe sandbox', () => {
    const deployed = { KR_APP_BASE_URL: 'https://krhomebase.com' }
    expect(billingStripeEnvironment(deployed as never, 'live', 'super_admin')).toBe('live')
    expect(billingStripeEnvironment(deployed as never, 'live', 'super_admin', true)).toBe('sandbox')
  })
})
