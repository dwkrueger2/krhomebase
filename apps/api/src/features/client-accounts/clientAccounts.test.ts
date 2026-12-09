// file: apps/api/src/features/client-accounts/clientAccounts.test.ts
/**
 * Client accounts and their people (API patch 116), against an in-memory copy of Schema 9.0 (migration 137 included) with
 * foreign keys on. Made-up people only. Checks: the shared list rule, reading an account, saving its people (added,
 * changed, ended), making a person's account joint (the number and matters stay), an estate's executor, the refusals
 * (a deceased person receiving bills, a missing person, two Primaries, a stale save), a new joint account with its
 * General Matter, the contact list's memberships and date of death, and the recipients that follow "receives bills".
 *
 * Run: pnpm --dir apps/api exec vitest run src/features/client-accounts/clientAccounts.test.ts
 */

import type { DatabaseSync } from 'node:sqlite'
import { ClientAccountData, clientMembersProblems, ContactListData, ErrorEnvelope, WorkstreamEmailRecipientsData } from '@krhomebase/contracts'
import { beforeEach, describe, expect, it } from 'vitest'
import { createApp } from '../../app.ts'
import { clearSessionCache } from '../../platform/sessionClient.ts'
import { clearPermissionCache } from '../permissions/rules.ts'
import { createTestD1, SIGNED_IN_HEADERS, signedInEnv } from '../../../test/fakes.ts'
import { dateOfDeathValue } from '../contact-edits/rules.ts'

const app = createApp()
const OLD = '2026-01-01T00:00:00.000Z'

function seed(sqlite: DatabaseSync) {
  const run = (sql: string, ...values: Array<string | number | null>) => sqlite.prepare(sql).run(...values)
  for (const id of ['lk_practice_area_miscellaneous', 'lk_matter_status_open', 'lk_party_role_primary_client']) run("INSERT INTO lookup (id, category, value, label) VALUES (?1, 'test', ?1, ?1)", id)
  run(`INSERT INTO individual (id, icid, first_name, last_name, created_at, updated_at) VALUES ('ind-ann', 'IC1', 'Ann', 'Example', ?1, ?1), ('ind-bob', 'IC2', 'Bob', 'Example', ?1, ?1), ('ind-gus', 'IC3', 'Gus', 'Example', ?1, ?1), ('ind-cat', 'IC4', 'Cat', 'Other', ?1, ?1)`, OLD)
  run(`UPDATE individual SET date_of_death = '2024-05-01' WHERE id = 'ind-gus'`)
  run(`INSERT INTO individual_contact_method (id, individual_id, contact_type, value, is_primary, created_at, updated_at) VALUES ('m1', 'ind-ann', 'email', 'ann@example.com', 1, ?1, ?1), ('m2', 'ind-bob', 'email', 'bob@example.com', 1, ?1, ?1), ('m3', 'ind-gus', 'email', 'gus@example.com', 1, ?1, ?1), ('m4', 'ind-cat', 'email', 'cat@example.com', 1, ?1, ?1)`, OLD)
  run(`INSERT INTO entity (id, ecid, legal_name, entity_subtype_legacy, entity_subtype, created_at, updated_at) VALUES ('ent-estate', 'EC1', 'Estate of Gus Example, Deceased', 'estate', 'estate', ?1, ?1)`, OLD)
  run(`INSERT INTO client (id, client_number, client_type, individual_id, display_name, status, created_at, updated_at) VALUES ('cl-ann', '042', 'individual', 'ind-ann', 'Ann Example', 'active', ?1, ?1)`, OLD)
  run(`INSERT INTO client (id, client_number, client_type, entity_id, display_name, status, created_at, updated_at) VALUES ('cl-estate', '050', 'entity', 'ent-estate', 'Estate of Gus Example, Deceased', 'active', ?1, ?1)`, OLD)
  run(`INSERT INTO role_set (id, role_key, label, is_system) VALUES ('rs-editor', 'test_editor', 'Editor', 0)`)
  run(`INSERT INTO role_set_permission (id, role_set_id, permission_key, permission_label, permission_group, can_create, can_read, can_update) VALUES ('p1', 'rs-editor', 'contacts', 'Contacts', 'People', 1, 1, 1)`)
  run(`INSERT INTO user (id, individual_id, email, password_hash, role) VALUES ('user-editor', NULL, 'editor@example.com', 'x', 'staff')`)
  run(`INSERT INTO user_role_set (id, user_id, role_set_id) VALUES ('urs-1', 'user-editor', 'rs-editor')`)
}

let env: { db: D1Database; sqlite: DatabaseSync }

beforeEach(() => {
  env = createTestD1({ fullSchema: true })
  seed(env.sqlite)
  clearSessionCache()
  clearPermissionCache()
})

async function send(method: string, path: string, body?: unknown) {
  clearSessionCache()
  return app.request(
    path,
    { method, headers: { ...SIGNED_IN_HEADERS, 'content-type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) },
    signedInEnv('staff', { krhomebase: env.db }, 'user-editor'),
  )
}
async function account(response: Response, status = 200) {
  expect(response.status).toBe(status)
  return ClientAccountData.parse(((await response.json()) as { data: unknown }).data)
}
async function code(response: Response, status: number) {
  expect(response.status).toBe(status)
  return ErrorEnvelope.parse(await response.json()).error.code
}
const rows = <T,>(sql: string, ...values: string[]) => env.sqlite.prepare(sql).all(...values) as T[]

const ann = { individualId: 'ind-ann', role: 'primary' as const, isPrimary: true, receivesBills: true, signsEngagement: true }
const bob = { individualId: 'ind-bob', role: 'spouse' as const, isPrimary: false, receivesBills: true, signsEngagement: true }

describe('the shared list rule', () => {
  it('asks a joint account for exactly one Primary and never lists a person twice', () => {
    expect(clientMembersProblems([ann, bob], 'group')).toEqual([])
    expect(clientMembersProblems([{ ...ann, isPrimary: false }, bob], 'group')).toEqual(['Mark exactly one person as Primary.'])
    expect(clientMembersProblems([ann, ann], 'group')).toContain('A person is listed twice.')
    expect(clientMembersProblems([ann], 'individual', 'ind-ann')).toEqual(["The account's own contact is not listed as a member."])
    expect(clientMembersProblems([], 'entity')).toEqual([])
  })

  it('takes a date of death only as a real date not after today', () => {
    const now = '2026-12-07T12:00:00.000Z'
    expect(dateOfDeathValue('2024-05-01', now)).toBe('2024-05-01')
    expect(dateOfDeathValue('', now)).toBeNull()
    expect(() => dateOfDeathValue('2024-02-30', now)).toThrow()
    expect(() => dateOfDeathValue('2027-01-01', now)).toThrow()
  })
})

describe('reading and saving the people of an account', () => {
  it("makes a person's account joint, keeping its id and number", async () => {
    const before = await account(await send('GET', '/v1/clients/cl-ann/account'))
    expect(before).toMatchObject({ clientNumber: '042', clientType: 'individual', ownerName: 'Ann Example', members: [] })
    const saved = await account(await send('PUT', '/v1/clients/cl-ann/account', { makeJoint: true, displayName: 'Ann Example and Bob Example', members: [ann, bob], expectedUpdatedAt: before.updatedAt }))
    expect(saved).toMatchObject({ clientNumber: '042', clientType: 'group', typeLabel: 'Joint account', displayName: 'Ann Example and Bob Example', ownerId: null })
    expect(saved.members.map((member) => [member.name, member.roleLabel, member.isPrimary])).toEqual([['Ann Example', 'Primary', true], ['Bob Example', 'Spouse', false]])
    expect(rows<{ action: string }>("SELECT action FROM audit_log WHERE resource = 'clients'")).toEqual([{ action: 'MAKE_JOINT' }])
  })

  it('changes, ends and adds members; an ended member keeps its row', async () => {
    await account(await send('PUT', '/v1/clients/cl-ann/account', { makeJoint: true, members: [ann, bob] }))
    const saved = await account(await send('PUT', '/v1/clients/cl-ann/account', { members: [{ ...ann }, { individualId: 'ind-cat', role: 'co_client', isPrimary: false, receivesBills: false, signsEngagement: false }] }))
    expect(saved.members.map((member) => member.contactId)).toEqual(['ind-ann', 'ind-cat'])
    expect(rows<{ individual_id: string; ended: number }>('SELECT individual_id, end_date IS NOT NULL AS ended FROM client_member ORDER BY individual_id')).toEqual([
      { individual_id: 'ind-ann', ended: 0 },
      { individual_id: 'ind-bob', ended: 1 },
      { individual_id: 'ind-cat', ended: 0 },
    ])
  })

  it("records an estate's executor", async () => {
    const saved = await account(await send('PUT', '/v1/clients/cl-estate/account', { members: [{ individualId: 'ind-bob', role: 'executor', isPrimary: true, receivesBills: true, signsEngagement: true }] }))
    expect(saved).toMatchObject({ clientType: 'entity', ownerName: 'Estate of Gus Example, Deceased' })
    expect(saved.members[0]).toMatchObject({ name: 'Bob Example', roleLabel: 'Executor', receivesBills: true })
  })

  it("records a business's employee (migration 150, API patch 127)", async () => {
    const saved = await account(await send('PUT', '/v1/clients/cl-estate/account', { members: [{ individualId: 'ind-cat', role: 'employee', isPrimary: false, receivesBills: false, signsEngagement: false }] }))
    expect(saved.members[0]).toMatchObject({ name: expect.any(String), role: 'employee', roleLabel: 'Employee' })
    expect(rows<{ member_role: string }>("SELECT member_role FROM client_member WHERE individual_id = 'ind-cat' AND end_date IS NULL")).toEqual([{ member_role: 'employee' }])
  })

  it('refuses two Primaries, a missing person, a deceased person receiving bills, a stale save and a joint account without its person', async () => {
    expect(await code(await send('PUT', '/v1/clients/cl-ann/account', { makeJoint: true, members: [ann, { ...bob, isPrimary: true }] }), 422)).toBe('VALIDATION_CLIENT_MEMBERS')
    expect(await code(await send('PUT', '/v1/clients/cl-ann/account', { makeJoint: true, members: [ann, { ...bob, individualId: 'ind-nobody' }] }), 422)).toBe('CLIENT_MEMBER_NOT_FOUND')
    expect(await code(await send('PUT', '/v1/clients/cl-ann/account', { makeJoint: true, members: [ann, { ...bob, individualId: 'ind-gus' }] }), 422)).toBe('CLIENT_MEMBER_DECEASED')
    expect(await code(await send('PUT', '/v1/clients/cl-ann/account', { makeJoint: true, members: [bob, { ...ann, individualId: 'ind-cat', isPrimary: false }].map((member, index) => ({ ...member, isPrimary: index === 0 })) }), 422)).toBe('CLIENT_ACCOUNT_OWNER_MISSING')
    expect(await code(await send('PUT', '/v1/clients/cl-ann/account', { members: [], expectedUpdatedAt: '2020-01-01T00:00:00.000Z' }), 409)).toBe('CLIENT_ACCOUNT_CONFLICT')
    expect(await code(await send('PUT', '/v1/clients/cl-estate/account', { makeJoint: true, members: [ann] }), 422)).toBe('CLIENT_ACCOUNT_NOT_A_PERSON')
    expect(await code(await send('GET', '/v1/clients/cl-none/account'), 404)).toBe('CLIENT_ACCOUNT_NOT_FOUND')
  })
})

describe('a new joint account', () => {
  it('is the account, its General Matter and its members in one save', async () => {
    const created = await account(await send('POST', '/v1/clients/joint', { displayName: 'Bob Example and Cat Other', clientNumber: '77', members: [{ ...bob, role: 'primary', isPrimary: true }, { individualId: 'ind-cat', role: 'spouse', isPrimary: false, receivesBills: true, signsEngagement: true }] }), 201)
    expect(created).toMatchObject({ clientNumber: '077', clientType: 'group', displayName: 'Bob Example and Cat Other' })
    expect(rows<{ matter_number: string }>("SELECT m.matter_number FROM matter m JOIN matter_party mp ON mp.matter_id = m.id WHERE mp.client_id = ?1", created.id)).toEqual([{ matter_number: '077.0' }])
    expect(await code(await send('POST', '/v1/clients/joint', { displayName: 'Again', clientNumber: '077', members: [{ ...bob, role: 'primary', isPrimary: true }, { ...ann, role: 'spouse', isPrimary: false }] }), 422)).toBe('VALIDATION_CLIENT_NUMBER_ALREADY_ASSIGNED')
  })
})

describe('what the rest of KR Homebase sees', () => {
  it('lists the memberships and the date of death on each contact', async () => {
    await account(await send('PUT', '/v1/clients/cl-estate/account', { members: [{ individualId: 'ind-bob', role: 'executor', isPrimary: true, receivesBills: true, signsEngagement: true }] }))
    const response = await send('GET', '/v1/contacts')
    const contacts = ContactListData.parse(((await response.json()) as { data: unknown }).data).contacts
    const bobContact = contacts.find((contact) => contact.id === 'ind-bob')!
    expect(bobContact.accountMemberships).toMatchObject([{ clientNumber: '050', roleLabel: 'Executor', receivesBills: true }])
    // API patch 119: an Executor is only a membership, never the estate's Client (contacts/rules.ts clientForContact).
    expect(bobContact.clientNumber).toBeNull()
    expect(contacts.find((contact) => contact.id === 'ind-gus')?.dateOfDeath).toBe('2024-05-01')
  })

  it('fills To with the people who receive bills, offers the others and never a person who has died', async () => {
    await account(await send('PUT', '/v1/clients/cl-ann/account', { makeJoint: true, members: [ann, { ...bob, receivesBills: false }] }))
    env.sqlite.prepare(`INSERT INTO client_member (id, client_id, individual_id, member_role, is_primary, receives_bills, signs_engagement, created_at, updated_at) VALUES ('cm-gus', 'cl-ann', 'ind-gus', 'member', 0, 0, 0, ?1, ?1)`).run(OLD)
    const response = await send('GET', '/v1/workstream/email/recipients?clientId=cl-ann')
    const recipients = WorkstreamEmailRecipientsData.parse(((await response.json()) as { data: unknown }).data).recipients
    expect(recipients.map((recipient) => [recipient.email, recipient.primary, recipient.role])).toEqual([
      ['ann@example.com', true, 'Primary'],
      ['bob@example.com', false, 'Spouse'],
    ])
  })
})
