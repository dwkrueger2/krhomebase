// file: apps/api/src/features/contact-edits/contact-edits.test.ts
/**
 * Contact edits (plan stage 1d-3), against an in-memory copy of the real Schema 9.0 with foreign keys on.
 * Made-up people only. Checks: who may create and edit, the one-batch create (with and without a client account and
 * General Matter), the edit card's writes (names, methods, address, related contacts), the optimistic-save conflict,
 * the login-email rules, and the client-account routes (lookup, next number, close, renumber).
 *
 * Run: pnpm --dir apps/api exec vitest run src/features/contact-edits/contact-edits.test.ts
 */

import type { DatabaseSync } from 'node:sqlite'
import { ClientStatusData, ContactCreateData, ContactDetailData, ContactDuplicateDetails, ContactNotesData, ContactUpdateData, DEFAULT_FIRM_PROFILE, ErrorEnvelope } from '@krhomebase/contracts'
import { beforeEach, describe, expect, it } from 'vitest'
import { createApp } from '../../app.ts'
import { clearSessionCache } from '../../platform/sessionClient.ts'
import { clearPermissionCache } from '../permissions/rules.ts'
import { createTestD1, SIGNED_IN_HEADERS, signedInEnv } from '../../../test/fakes.ts'
import { FIRM_PROFILE_LOOKUP_ID } from '../firm/queries.ts'
import { profileToSave } from '../firm/rules.ts'
import { generatePublicCode, nextClientNumber, normalizeClientNumber, normalizePhone } from './rules.ts'

const app = createApp()
const OLD = '2026-01-01T00:00:00.000Z'

function seed(sqlite: DatabaseSync) {
  const run = (sql: string, ...values: Array<string | number | null>) => sqlite.prepare(sql).run(...values)
  for (const id of [
    'lk_relationship_spouse',
    'lk_relationship_related_contact',
    'lk_entity_contact_role_principal',
    'lk_entity_contact_role_registered_agent',
    'lk_entity_contact_role_related_contact',
    'lk_practice_area_miscellaneous',
    'lk_matter_status_open',
    'lk_party_role_primary_client',
    'lk_address_type_home',
    'lk_address_type_mailing',
    'lk_address_type_business',
  ]) {
    run("INSERT INTO lookup (id, category, value, label) VALUES (?1, 'test', ?1, ?1)", id)
  }
  run(`INSERT INTO individual (id, icid, first_name, last_name, created_at, updated_at) VALUES ('ind-ann', 'IC1', 'Ann', 'Example', ?1, ?1)`, OLD)
  run(`INSERT INTO individual (id, icid, first_name, last_name, created_at, updated_at) VALUES ('ind-bob', 'IC2', 'Bob', 'Example', ?1, ?1)`, OLD)
  run(`INSERT INTO individual (id, icid, first_name, last_name, created_at, updated_at) VALUES ('ind-cat', 'IC3', 'Cat', 'Other', ?1, ?1)`, OLD)
  run(`INSERT INTO entity (id, ecid, legal_name, entity_subtype_legacy, entity_subtype, created_at, updated_at) VALUES ('ent-acme', 'EC1', 'Acme Test LLC', 'llc', 'llc', ?1, ?1)`, OLD)
  run(`INSERT INTO individual_contact_method (id, individual_id, contact_type, value, is_primary, created_at, updated_at) VALUES ('m1', 'ind-ann', 'email', 'ann@example.com', 1, ?1, ?1)`, OLD)
  run(`INSERT INTO client (id, client_number, client_type, individual_id, display_name, status, created_at, updated_at) VALUES ('cl-ann', '042', 'individual', 'ind-ann', 'Ann Example', 'active', ?1, ?1)`, OLD)
  // Ann and Bob are spouses (a current relationship whose label must survive a save).
  run(`INSERT INTO individual_relationship (id, individual_a_id, individual_b_id, a_to_b_relationship_lookup_id, b_to_a_relationship_lookup_id, created_at, updated_at) VALUES ('rel-1', 'ind-ann', 'ind-bob', 'lk_relationship_spouse', 'lk_relationship_spouse', ?1, ?1)`, OLD)
  // Role sets: "editor" may create, read and update contacts; "nothing" grants nothing.
  run(`INSERT INTO role_set (id, role_key, label, is_system) VALUES ('rs-editor', 'test_editor', 'Editor', 0), ('rs-nothing', 'test_nothing', 'Nothing', 0)`)
  run(`INSERT INTO role_set_permission (id, role_set_id, permission_key, permission_label, permission_group, can_create, can_read, can_update) VALUES ('p1', 'rs-editor', 'contacts', 'Contacts', 'People', 1, 1, 1)`)
  run(`INSERT INTO user (id, individual_id, email, password_hash, role) VALUES ('user-editor', NULL, 'editor@example.com', 'x', 'staff')`)
  run(`INSERT INTO user (id, individual_id, email, password_hash, role) VALUES ('user-bob', 'ind-bob', 'bob.login@example.com', 'x', 'client')`)
  run(`INSERT INTO user (id, individual_id, email, password_hash, role) VALUES ('user-admin', NULL, 'admin@example.com', 'x', 'super_admin')`)
  run(`INSERT INTO user_role_set (id, user_id, role_set_id) VALUES ('urs-1', 'user-editor', 'rs-editor'), ('urs-2', 'user-bob', 'rs-nothing'), ('urs-3', 'user-admin', 'rs-editor')`)
  run(`INSERT INTO kr_session (id, session_token_hash, user_id, created_at, expires_at) VALUES ('s-bob', 'hash-bob', 'user-bob', ?1, '2099-01-01T00:00:00Z')`, OLD)
}

let env: { db: D1Database; sqlite: DatabaseSync }

beforeEach(() => {
  env = createTestD1({ fullSchema: true })
  seed(env.sqlite)
  clearSessionCache()
  clearPermissionCache()
})

async function send(method: string, path: string, userId: string, role: string, body?: unknown) {
  clearSessionCache()
  return app.request(
    path,
    { method, headers: { ...SIGNED_IN_HEADERS, 'content-type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) },
    signedInEnv(role, { krhomebase: env.db }, userId),
  )
}
const row = <T,>(sql: string, ...values: string[]) => env.sqlite.prepare(sql).get(...values) as T
const rows = <T,>(sql: string, ...values: string[]) => env.sqlite.prepare(sql).all(...values) as T[]

describe('rules', () => {
  it('formats phones, client numbers and public codes as before', () => {
    expect(normalizePhone('555 010 0000')).toBe('(555) 010-0000')
    expect(normalizePhone('15550100000')).toBe('+1 (555) 010-0000')
    expect(normalizePhone('ext. only')).toBeNull()
    expect(normalizeClientNumber('7')).toBe('007')
    expect(normalizeClientNumber('0')).toBeNull()
    expect(normalizeClientNumber('12a')).toBeNull()
    expect(nextClientNumber(['042', '0099', 'x'])).toBe('100')
    expect(nextClientNumber([])).toBe('001')
    const code = generatePublicCode()
    expect(code).toMatch(/^[A-Z0-9]{7}$/)
    expect(code).toMatch(/[A-Z]/)
    expect(code).toMatch(/\d/)
  })
})

describe('POST /v1/contacts', () => {
  it('refuses a role outside the office and a person without contacts.create', async () => {
    expect((await send('POST', '/v1/contacts', 'user-bob', 'client', { kind: 'individual', firstName: 'A', lastName: 'B' })).status).toBe(403)
    const res = await send('POST', '/v1/contacts', 'user-bob', 'staff', { kind: 'individual', firstName: 'A', lastName: 'B' })
    expect(ErrorEnvelope.parse(await res.json()).error.code).toBe('PERMISSION_REQUIRED')
  })

  it('requires the last name', async () => {
    const res = await send('POST', '/v1/contacts', 'user-editor', 'staff', { kind: 'individual', firstName: 'Dee' })
    expect(res.status).toBe(422)
    expect(ErrorEnvelope.parse(await res.json()).error.code).toBe('VALIDATION_MISSING_LAST_NAME')
  })

  it('creates a person with email and phone in one batch, with audit rows', async () => {
    const res = await send('POST', '/v1/contacts', 'user-editor', 'staff', { kind: 'individual', firstName: 'Dee', lastName: 'New', email: 'DEE@Example.com', phone: '5550100000' })
    expect(res.status).toBe(201)
    const data = ContactCreateData.parse(((await res.json()) as { data: unknown }).data)
    expect(data).toMatchObject({ kind: 'individual', displayName: 'Dee New', contactMethodCount: 2, clientId: null })
    expect(row<{ icid: string }>('SELECT icid FROM individual WHERE id = ?', data.contactId).icid).toBe(data.recordCode)
    expect(rows<{ value: string }>('SELECT value FROM individual_contact_method WHERE individual_id = ? ORDER BY contact_type', data.contactId).map((r) => r.value)).toEqual([
      'dee@example.com',
      '(555) 010-0000',
    ])
    expect(rows('SELECT id FROM audit_log WHERE request_id IS NOT NULL').length).toBe(3)
  })

  it('creates a client account with the next number, its General Matter and primary client party', async () => {
    const res = await send('POST', '/v1/contacts', 'user-editor', 'staff', { kind: 'entity', legalName: 'Zed Holdings LLC', createClient: true })
    const data = ContactCreateData.parse(((await res.json()) as { data: unknown }).data)
    expect(data).toMatchObject({ clientNumber: '043', generalMatterNumber: '043.0' })
    const matter = row<{ id: string; title: string }>("SELECT id, title FROM matter WHERE matter_number = '043.0'")
    expect(matter.title).toBe('Client General Matters')
    expect(row<{ client_id: string }>('SELECT client_id FROM matter_party WHERE matter_id = ?', matter.id).client_id).toBe(data.clientId)
  })

  it('refuses a client number already in use', async () => {
    const res = await send('POST', '/v1/contacts', 'user-editor', 'staff', { kind: 'individual', firstName: 'Dee', lastName: 'New', createClient: true, clientNumber: '42' })
    expect(ErrorEnvelope.parse(await res.json()).error.code).toBe('VALIDATION_CLIENT_NUMBER_ALREADY_ASSIGNED')
    expect(rows("SELECT id FROM individual WHERE first_name = 'Dee'").length).toBe(0) // nothing half-saved
  })

  it('saves the address with a new person or business, and none when every field is empty (API patch 86)', async () => {
    const person = await send('POST', '/v1/contacts', 'user-editor', 'staff', { kind: 'individual', firstName: 'Dee', lastName: 'New', addressLine1: '9 New Rd', city: 'Testville', state: 'tx', postalCode: '75001' })
    const { contactId } = ContactCreateData.parse(((await person.json()) as { data: unknown }).data)
    expect(row("SELECT a.street1, a.city, a.state, a.postal_code, l.is_primary, l.use_context FROM individual_address l JOIN address a ON a.id = l.address_id WHERE l.individual_id = ?", contactId)).toEqual({ street1: '9 New Rd', city: 'Testville', state: 'TX', postal_code: '75001', is_primary: 1, use_context: 'client_contact' })
    const business = await send('POST', '/v1/contacts', 'user-editor', 'staff', { kind: 'entity', legalName: 'Zed Holdings LLC', entitySubtype: 'unknown', city: 'Testville' })
    const entityId = ContactCreateData.parse(((await business.json()) as { data: unknown }).data).contactId
    expect(row<{ use_context: string }>('SELECT use_context FROM entity_address WHERE entity_id = ?', entityId).use_context).toBe('business')
    const before = rows('SELECT id FROM address').length
    await send('POST', '/v1/contacts', 'user-editor', 'staff', { kind: 'individual', firstName: 'No', lastName: 'Address', addressLine1: ' ', city: null })
    expect(rows('SELECT id FROM address').length).toBe(before)
  })
})

describe('website and second phone (API patch 86)', () => {
  type Saved = { website?: string | null; phone: string | null; phoneSecondary: string | null }
  const read = async (id: string) => ((await (await send('GET', `/v1/contacts/${id}`, 'user-editor', 'staff')).json()) as { data: { contacts: Saved[] } }).data.contacts[0]

  it('saves both with a new contact and reads them back', async () => {
    const res = await send('POST', '/v1/contacts', 'user-editor', 'staff', { kind: 'entity', legalName: 'Sample Electric', phone: '5550100001', phoneSecondary: '5550100002', website: 'www.example.com/', notes: 'No email found.' })
    const { contactId, contactMethodCount } = ContactCreateData.parse(((await res.json()) as { data: unknown }).data)
    expect(contactMethodCount).toBe(3)
    expect(await read(contactId)).toMatchObject({ phone: '(555) 010-0001', phoneSecondary: '(555) 010-0002', website: 'https://www.example.com', notes: 'No email found.' })
  })

  // API patch 110: the kinds go with a new contact too.
  it('saves the phone kinds and the address type with a new contact', async () => {
    const res = await send('POST', '/v1/contacts', 'user-editor', 'staff', { kind: 'individual', firstName: 'Dee', lastName: 'New', phone: '5550100003', phoneKind: 'office', phoneSecondary: '5550100004', phoneSecondaryKind: 'home', addressLine1: '3 Oak St', city: 'Ridge', state: 'KS', addressType: 'mailing' })
    const { contactId } = ContactCreateData.parse(((await res.json()) as { data: unknown }).data)
    expect(await read(contactId)).toMatchObject({ phoneKind: 'office', phoneSecondaryKind: 'home', addressType: 'mailing' })
    // Without kinds: the labels as before, read as no kind.
    const plain = await send('POST', '/v1/contacts', 'user-editor', 'staff', { kind: 'individual', firstName: 'Eve', lastName: 'New', phone: '5550100005', phoneSecondary: '5550100006' })
    const second = ContactCreateData.parse(((await plain.json()) as { data: unknown }).data)
    expect(await read(second.contactId)).toMatchObject({ phoneKind: null, phoneSecondaryKind: null, addressType: null })
  })

  // API patch 128: more phones with a new contact, in the order sent.
  it('saves more phones with a new contact, in order, and refuses an id', async () => {
    const res = await send('POST', '/v1/contacts', 'user-editor', 'staff', { kind: 'entity', legalName: 'Many Lines LLC', phone: '5550100011', phoneSecondary: '5550100012', otherPhones: [{ phone: '5550100013', phoneKind: 'office' }, { phone: '5550100014' }] })
    const { contactId, contactMethodCount } = ContactCreateData.parse(((await res.json()) as { data: unknown }).data)
    expect(contactMethodCount).toBe(4)
    const saved = (await read(contactId)) as Saved & { otherPhones?: Array<{ phone: string; phoneKind: string | null }> }
    expect(saved.otherPhones).toEqual([expect.objectContaining({ phone: '(555) 010-0013', phoneKind: 'office' }), expect.objectContaining({ phone: '(555) 010-0014', phoneKind: null })])
    const refused = await send('POST', '/v1/contacts', 'user-editor', 'staff', { kind: 'entity', legalName: 'Other Lines LLC', otherPhones: [{ id: 'icm-x', phone: '5550100015' }] })
    expect(refused.status).toBe(422)
  })

  it('refuses what is not a web address, saving nothing', async () => {
    const before = rows('SELECT id FROM individual').length
    const res = await send('POST', '/v1/contacts', 'user-editor', 'staff', { kind: 'individual', firstName: 'Dee', lastName: 'New', website: 'javascript:alert(1)' })
    expect(res.status).toBe(422)
    expect(ErrorEnvelope.parse(await res.json()).error.code).toBe('VALIDATION_INVALID_WEBSITE')
    expect(rows('SELECT id FROM individual').length).toBe(before)
  })

  it('the edit card saves, keeps (left out) and removes (empty) the website', async () => {
    const save = async (over: object) => {
      const res = await send('PATCH', '/v1/contacts/ind-ann', 'user-editor', 'staff', { kind: 'individual', firstName: 'Ann', lastName: 'Example', ...over })
      return ContactUpdateData.parse(((await res.json()) as { data: unknown }).data).contact?.website ?? null
    }
    expect(await save({ website: 'example.com' })).toBe('https://example.com')
    expect(await save({})).toBe('https://example.com')
    expect(await save({ website: null })).toBeNull()
  })

  it('the second phone counts in the duplicate check', async () => {
    await send('POST', '/v1/contacts', 'user-editor', 'staff', { kind: 'entity', legalName: 'Sample Electric', phone: '5550100777' })
    const res = await send('POST', '/v1/contacts', 'user-editor', 'staff', { kind: 'entity', legalName: 'Other Name', phoneSecondary: '5550100777', duplicateCheck: { approvedContactIds: [] } })
    expect(ErrorEnvelope.parse(await res.json()).error.code).toBe('CONTACT_POSSIBLE_DUPLICATE')
  })
})

describe('POST /v1/contacts: a whole new contact in one save (API patch 111)', () => {
  const created = async (res: Response) => {
    expect(res.status).toBe(201)
    return ContactCreateData.parse(((await res.json()) as { data: unknown }).data)
  }
  const refusal = async (res: Response, status: number) => {
    expect(res.status).toBe(status)
    return ErrorEnvelope.parse(await res.json()).error.code
  }
  const count = (table: string) => (row<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table}`)).n

  it('saves a person with every field of the edit card: title, date of birth, SSN, fax, related contacts and more addresses', async () => {
    const data = await created(
      await send('POST', '/v1/contacts', 'user-editor', 'staff', {
        kind: 'individual',
        titlePrefix: 'Dr.',
        firstName: 'Dee',
        lastName: 'Whole',
        dob: '1980-02-03',
        ssn: '123-45-6789',
        fax: '5550100009',
        relatedContactIds: ['ind-ann'],
        addressLine1: '1 First St',
        city: 'Plano',
        state: 'tx',
        addressType: 'home',
        otherAddresses: [{ addressLine1: '2 Second St', city: 'Pratt', state: 'KS', addressType: 'mailing' }, { addressLine1: '' }],
      }),
    )
    expect(row('SELECT title_prefix, dob, ssn, ssn_last4 FROM individual WHERE id = ?', data.contactId)).toEqual({ title_prefix: 'Dr.', dob: '1980-02-03', ssn: '123-45-6789', ssn_last4: '6789' })
    expect(row("SELECT value, label FROM individual_contact_method WHERE individual_id = ? AND contact_type = 'fax'", data.contactId)).toEqual({ value: '(555) 010-0009', label: 'Primary fax' })
    expect(data.contactMethodCount).toBe(1)
    // Both people show each other (one relationship row).
    expect(row('SELECT individual_a_id, individual_b_id, a_to_b_relationship_lookup_id FROM individual_relationship WHERE individual_a_id = ?', data.contactId)).toEqual({ individual_a_id: data.contactId, individual_b_id: 'ind-ann', a_to_b_relationship_lookup_id: 'lk_relationship_related_contact' })
    // The first address is the primary one; the empty one is left out.
    expect(rows('SELECT a.street1, a.state, l.is_primary, l.address_type_lookup_id FROM individual_address l JOIN address a ON a.id = l.address_id WHERE l.individual_id = ? ORDER BY l.is_primary DESC', data.contactId)).toEqual([
      { street1: '1 First St', state: 'TX', is_primary: 1, address_type_lookup_id: 'lk_address_type_home' },
      { street1: '2 Second St', state: 'KS', is_primary: 0, address_type_lookup_id: 'lk_address_type_mailing' },
    ])
    // The audit row never carries the SSN or the date of birth.
    const audit = row<{ new_json: string }>("SELECT new_json FROM audit_log WHERE target_table = 'individual' AND target_id = ?", data.contactId)
    expect(audit.new_json).not.toMatch(/6789|1980/)
    // The read shows them as the edit card does.
    const read = (await (await send('GET', `/v1/contacts/${data.contactId}`, 'user-editor', 'staff')).json()) as { data: { contacts: Array<{ fax: string | null; otherAddresses?: unknown[] }> } }
    expect(read.data.contacts[0]).toMatchObject({ fax: '(555) 010-0009' })
    expect(read.data.contacts[0]!.otherAddresses).toHaveLength(1)
  })

  // API patch 129 (B001, the requester, Dec 9, 2026): a primary and a secondary email; no migration.
  it('saves a second email as not primary on create, and not when it repeats the first', async () => {
    const data = await created(await send('POST', '/v1/contacts', 'user-editor', 'staff', { kind: 'individual', firstName: 'Eve', lastName: 'Two', email: 'Eve@Example.com', emailSecondary: ' eve.home@example.com ' }))
    expect(rows("SELECT value, label, is_primary FROM individual_contact_method WHERE individual_id = ? AND contact_type = 'email' ORDER BY is_primary DESC", data.contactId)).toEqual([
      { value: 'eve@example.com', label: 'Primary email', is_primary: 1 },
      { value: 'eve.home@example.com', label: 'Secondary email', is_primary: 0 },
    ])
    expect(data.contactMethodCount).toBe(2)
    const read = (await (await send('GET', `/v1/contacts/${data.contactId}`, 'user-editor', 'staff')).json()) as { data: { contacts: Array<{ email: string | null; emailSecondary?: string | null }> } }
    expect(read.data.contacts[0]).toMatchObject({ email: 'eve@example.com', emailSecondary: 'eve.home@example.com' })
    const same = await created(await send('POST', '/v1/contacts', 'user-editor', 'staff', { kind: 'individual', firstName: 'Fay', lastName: 'One', email: 'fay@example.com', emailSecondary: 'FAY@example.com' }))
    expect(rows("SELECT value FROM individual_contact_method WHERE individual_id = ? AND contact_type = 'email'", same.contactId)).toHaveLength(1)
  })

  // API patch 129 (B001: "we can add multiple emails"): ten emails in all, the first two in their slots.
  it('saves more emails with a new contact, in order, without repeats, counts them for duplicates and refuses an id', async () => {
    const data = await created(await send('POST', '/v1/contacts', 'user-editor', 'staff', { kind: 'individual', firstName: 'Gil', lastName: 'Many', email: 'gil@example.com', emailSecondary: 'gil.2@example.com', otherEmails: [{ email: 'Gil.3@example.com' }, { email: 'GIL@example.com' }, { email: ' ' }, { email: 'gil.4@example.com' }] }))
    expect(data.contactMethodCount).toBe(4)
    const read = (await (await send('GET', `/v1/contacts/${data.contactId}`, 'user-editor', 'staff')).json()) as { data: { contacts: Array<{ email: string | null; emailSecondary?: string | null; otherEmails?: Array<{ email: string }> }> } }
    expect(read.data.contacts[0]).toMatchObject({ email: 'gil@example.com', emailSecondary: 'gil.2@example.com' })
    expect(read.data.contacts[0]!.otherEmails!.map((each) => each.email)).toEqual(['gil.3@example.com', 'gil.4@example.com'])
    expect(rows("SELECT label FROM individual_contact_method WHERE individual_id = ? AND value = 'gil.4@example.com'", data.contactId)).toEqual([{ label: 'Additional email' }])
    const duplicate = await send('POST', '/v1/contacts', 'user-editor', 'staff', { kind: 'individual', firstName: 'Hal', lastName: 'Other', otherEmails: [{ email: 'gil.4@example.com' }], duplicateCheck: { approvedContactIds: [] } })
    expect(duplicate.status).toBe(409)
    const refused = await send('POST', '/v1/contacts', 'user-editor', 'staff', { kind: 'individual', firstName: 'Ivy', lastName: 'Id', otherEmails: [{ id: 'icm-x', email: 'ivy@example.com' }] })
    expect(refused.status).toBe(422)
    expect(ErrorEnvelope.parse(await refused.json()).error.code).toBe('VALIDATION_EMAIL_NOT_FOUND')
  })

  it('makes the first of the more addresses the primary one when no first address is given', async () => {
    const data = await created(await send('POST', '/v1/contacts', 'user-editor', 'staff', { kind: 'individual', firstName: 'Ed', lastName: 'Only', otherAddresses: [{ addressLine1: '5 Fifth St' }, { addressLine1: '6 Sixth St' }] }))
    expect(rows('SELECT a.street1, l.is_primary FROM individual_address l JOIN address a ON a.id = l.address_id WHERE l.individual_id = ? ORDER BY l.is_primary DESC', data.contactId)).toEqual([
      { street1: '5 Fifth St', is_primary: 1 },
      { street1: '6 Sixth St', is_primary: 0 },
    ])
  })

  it('saves a business with its EIN, compliance fields, point of contact, registered agent and related people', async () => {
    const data = await created(
      await send('POST', '/v1/contacts', 'user-editor', 'staff', {
        kind: 'entity',
        legalName: 'Whole Test LLC',
        entitySubtype: 'partnership',
        partnershipType: 'llp',
        managementStructure: 'manager_managed',
        ein: '12-3456789',
        stateOfFormation: 'tx',
        formationDate: '2020-01-02',
        entityStatus: 'pending',
        sosFileNumber: 'SOS-1',
        stateTaxpayerNumber: 'TAX-1',
        xtNumber: 'XT-1',
        registeredAgentName: 'Agent Co',
        boiStatus: 'filed',
        boiConfirmationNumber: 'BOI-1',
        pointOfContactId: 'ind-ann',
        registeredAgentId: 'ind-bob',
        relatedContactIds: ['ind-cat'],
      }),
    )
    expect(
      row(
        `SELECT entity_subtype, partnership_type, management_structure, ein, ein_last4, state_of_formation, formation_date, entity_status, sos_file_number,
           state_taxpayer_number, xt_number, registered_agent_name, boi_status, boi_confirmation_number FROM entity WHERE id = ?`,
        data.contactId,
      ),
    ).toEqual({
      entity_subtype: 'partnership',
      partnership_type: 'llp',
      management_structure: 'manager_managed',
      ein: '12-3456789',
      ein_last4: '6789',
      state_of_formation: 'TX',
      formation_date: '2020-01-02',
      entity_status: 'pending',
      sos_file_number: 'SOS-1',
      state_taxpayer_number: 'TAX-1',
      xt_number: 'XT-1',
      registered_agent_name: 'Agent Co',
      boi_status: 'filed',
      boi_confirmation_number: 'BOI-1',
    })
    expect(rows('SELECT individual_id, role_lookup_id, is_primary FROM entity_contact WHERE entity_id = ? ORDER BY individual_id', data.contactId)).toEqual([
      { individual_id: 'ind-ann', role_lookup_id: 'lk_entity_contact_role_principal', is_primary: 1 },
      { individual_id: 'ind-bob', role_lookup_id: 'lk_entity_contact_role_registered_agent', is_primary: 0 },
      { individual_id: 'ind-cat', role_lookup_id: 'lk_entity_contact_role_related_contact', is_primary: 0 },
    ])
  })

  it('saves the new client account with its Default office, checked against the firm profile', async () => {
    const profile = profileToSave({
      ...DEFAULT_FIRM_PROFILE,
      locations: [{ id: 'office-ks', name: 'Kansas Office', addressLine1: '2 Main St', addressLine2: '', city: 'Pratt', state: 'KS', postalCode: '67000', phone: '', email: '', isPrimary: true, badgeLabel: '' }],
    }).json
    env.sqlite.prepare("INSERT INTO lookup (id, category, value, label, description, is_active) VALUES (?1, 'kr_firm_locations', 'profile', 'Firm profile', ?2, 1)").run(FIRM_PROFILE_LOOKUP_ID, profile)
    const data = await created(await send('POST', '/v1/contacts', 'user-editor', 'staff', { kind: 'individual', firstName: 'Fay', lastName: 'Client', createClient: true, officeId: 'office-ks' }))
    expect(row('SELECT office_location_id FROM client WHERE id = ?', data.clientId!)).toEqual({ office_location_id: 'office-ks' })

    const before = count('individual')
    expect(await refusal(await send('POST', '/v1/contacts', 'user-editor', 'staff', { kind: 'individual', firstName: 'Gus', lastName: 'Client', createClient: true, officeId: 'office-nowhere' }), 422)).toBe('VALIDATION_OFFICE_UNKNOWN')
    expect(await refusal(await send('POST', '/v1/contacts', 'user-editor', 'staff', { kind: 'individual', firstName: 'Gus', lastName: 'Client', officeId: 'office-ks' }), 422)).toBe('VALIDATION_OFFICE_NEEDS_CLIENT')
    expect(count('individual')).toBe(before)
  })

  it('makes the person a lead in the same save, with the next LCID', async () => {
    env.sqlite.prepare("INSERT INTO lead (id, lcid, individual_id, source, status, urgency, received_at) VALUES ('lead-old', 'L041', 'ind-ann', 'manual', 'new', 'normal', '2026-11-02T00:00:00Z')").run()
    const data = await created(
      await send('POST', '/v1/contacts', 'user-editor', 'staff', { kind: 'individual', firstName: 'Hal', lastName: 'Lead', email: 'hal@example.com', lead: { source: 'referral', urgency: 'high', sourceDetail: 'Friend', inquirySummary: 'Probate' } }),
    )
    expect(data).toMatchObject({ lcid: 'L042' })
    expect(row('SELECT id, individual_id, source, status, urgency, summary FROM lead WHERE lcid = ?', 'L042')).toEqual({
      id: data.leadId,
      individual_id: data.contactId,
      source: 'referral',
      status: 'new',
      urgency: 'high',
      summary: 'Source detail: Friend\nProbate',
    })
    expect(row("SELECT resource, action FROM audit_log WHERE target_table = 'lead' AND target_id = ?", data.leadId!)).toEqual({ resource: 'leads', action: 'CREATE' })
    // API patch 113: the person's notes point to the lead, which holds the inquiry.
    expect(row('SELECT notes FROM individual WHERE id = ?', data.contactId)).toEqual({ notes: 'See Lead L042' })
    const withNotes = await created(await send('POST', '/v1/contacts', 'user-editor', 'staff', { kind: 'individual', firstName: 'Ivy', lastName: 'Lead', notes: 'Met at the fair.', lead: {} }))
    expect(row('SELECT notes FROM individual WHERE id = ?', withNotes.contactId)).toEqual({ notes: `Met at the fair.\n\nSee Lead ${withNotes.lcid}` })

    // API patch 112: one contact's read says the person is a lead; the list does not.
    const one = (await (await send('GET', `/v1/contacts/${data.contactId}`, 'user-editor', 'staff')).json()) as { data: { contacts: Array<{ leadLcid?: string | null }> } }
    expect(one.data.contacts[0]?.leadLcid).toBe('L042')
    const list = (await (await send('GET', '/v1/contacts', 'user-editor', 'staff')).json()) as { data: { contacts: Array<{ id: string; leadLcid?: string | null }> } }
    expect(list.data.contacts.find((contact) => contact.id === data.contactId)?.leadLcid ?? null).toBeNull()
  })

  it('refuses a lead for a business, and saves nothing when a part of the save is refused', async () => {
    const before = { individuals: count('individual'), entities: count('entity'), leads: count('lead'), addresses: count('address') }
    expect(await refusal(await send('POST', '/v1/contacts', 'user-editor', 'staff', { kind: 'entity', legalName: 'No Lead LLC', lead: {} }), 422)).toBe('VALIDATION_LEAD_NEEDS_PERSON')
    expect(await refusal(await send('POST', '/v1/contacts', 'user-editor', 'staff', { kind: 'individual', firstName: 'Ida', lastName: 'Gone', addressLine1: '7 Main', relatedContactIds: ['ind-nobody'], lead: {} }), 422)).toBe(
      'VALIDATION_RELATIONSHIP_INDIVIDUAL_NOT_FOUND',
    )
    expect(await refusal(await send('POST', '/v1/contacts', 'user-editor', 'staff', { kind: 'individual', firstName: 'Ida', lastName: 'Gone', otherAddresses: [{ id: 'addr-other', addressLine1: '8 Main' }] }), 422)).toBe('VALIDATION_ADDRESS_NOT_FOUND')
    expect({ individuals: count('individual'), entities: count('entity'), leads: count('lead'), addresses: count('address') }).toEqual(before)
  })
})

describe('POST /v1/contacts with duplicateCheck (API patch 86)', () => {
  const check = (approvedContactIds: string[] = []) => ({ duplicateCheck: { approvedContactIds } })
  const matchesOf = async (res: Response) => {
    expect(res.status).toBe(409)
    const { error } = ErrorEnvelope.parse(await res.json())
    expect(error.code).toBe('CONTACT_POSSIBLE_DUPLICATE')
    return ContactDuplicateDetails.parse(error.details).matches
  }

  it('refuses the same email or name with the ids and reasons only, and saves nothing', async () => {
    const res = await send('POST', '/v1/contacts', 'user-editor', 'staff', { kind: 'individual', firstName: 'BOB', lastName: 'Example', email: 'Ann@Example.com', ...check() })
    const matches = await matchesOf(res)
    expect(matches).toHaveLength(2)
    expect(matches).toEqual(expect.arrayContaining([{ contactId: 'ind-ann', reasons: ['email'] }, { contactId: 'ind-bob', reasons: ['name'] }]))
    expect(rows("SELECT id FROM individual WHERE first_name = 'BOB'").length).toBe(0)
  })

  it('matches a business by name however it is punctuated, and a phone on either kind', async () => {
    expect(await matchesOf(await send('POST', '/v1/contacts', 'user-editor', 'staff', { kind: 'entity', legalName: 'ACME Test, L.L.C.', ...check() }))).toEqual([{ contactId: 'ent-acme', reasons: ['name'] }])
    env.sqlite.prepare("INSERT INTO entity_contact_method (id, entity_id, contact_type, value, use_context, is_primary) VALUES ('em1', 'ent-acme', 'phone', '(555) 010-0009', 'general', 1)").run()
    expect(await matchesOf(await send('POST', '/v1/contacts', 'user-editor', 'staff', { kind: 'individual', firstName: 'Dee', lastName: 'New', phone: '1-555-010-0009', ...check() }))).toEqual([{ contactId: 'ent-acme', reasons: ['phone'] }])
  })

  it('saves when every match was approved, and still refuses one that was not', async () => {
    const body = { kind: 'individual', firstName: 'Bob', lastName: 'Example', email: 'ann@example.com' }
    expect(await matchesOf(await send('POST', '/v1/contacts', 'user-editor', 'staff', { ...body, ...check(['ind-ann']) }))).toEqual([{ contactId: 'ind-bob', reasons: ['name'] }])
    expect((await send('POST', '/v1/contacts', 'user-editor', 'staff', { ...body, ...check(['ind-ann', 'ind-bob']) })).status).toBe(201)
  })

  it('leaves out merged contacts and ended emails, and does not check when it is not asked', async () => {
    env.sqlite.prepare("INSERT INTO contact_resolution (id, source_kind, source_contact_id, target_kind, target_contact_id, operation) VALUES ('res-1', 'individual', 'ind-bob', 'individual', 'ind-ann', 'merge')").run()
    env.sqlite.prepare("UPDATE individual_contact_method SET valid_to = '2026-02-01' WHERE id = 'm1'").run()
    expect((await send('POST', '/v1/contacts', 'user-editor', 'staff', { kind: 'individual', firstName: 'Bob', lastName: 'Example', email: 'ann@example.com', ...check() })).status).toBe(201)
    expect((await send('POST', '/v1/contacts', 'user-editor', 'staff', { kind: 'individual', firstName: 'Ann', lastName: 'Example' })).status).toBe(201)
  })
})

describe('PATCH /v1/contacts/{contactId}', () => {
  const annEdit = { kind: 'individual', firstName: 'Ann', lastName: 'Example', email: 'ann.new@example.com', phone: '5550100001', addressLine1: '9 New Rd', city: 'Testville', state: 'tx', postalCode: '75001', relatedContactIds: ['ind-bob', 'ind-cat'] }

  it('refuses a person without contacts.update who does not own the contact', async () => {
    const res = await send('PATCH', '/v1/contacts/ind-ann', 'user-bob', 'client', annEdit)
    expect(res.status).toBe(403)
  })

  it('saves the edit card: methods, address, related contacts, and keeps the spouse label', async () => {
    const res = await send('PATCH', '/v1/contacts/ind-ann', 'user-editor', 'staff', { ...annEdit, expectedUpdatedAt: OLD })
    expect(res.status).toBe(200)
    const data = ContactUpdateData.parse(((await res.json()) as { data: unknown }).data)
    expect(data.contact).toMatchObject({ email: 'ann.new@example.com', phone: '(555) 010-0001', addressLine1: '9 New Rd', state: 'TX' })
    expect(row<{ a_to_b_relationship_lookup_id: string }>("SELECT a_to_b_relationship_lookup_id FROM individual_relationship WHERE id = 'rel-1'").a_to_b_relationship_lookup_id).toBe('lk_relationship_spouse')
    expect(rows("SELECT id FROM individual_relationship WHERE individual_b_id = 'ind-cat' AND valid_to IS NULL").length).toBe(1)
    // Clearing the related list ends both rows.
    await send('PATCH', '/v1/contacts/ind-ann', 'user-editor', 'staff', { ...annEdit, relatedContactIds: [] })
    expect(rows("SELECT id FROM individual_relationship WHERE (individual_a_id = 'ind-ann' OR individual_b_id = 'ind-ann') AND valid_to IS NULL").length).toBe(0)
  })

  // API patch 108 (the requester, Dec 6, 2026): more than one address.
  it('adds, changes and takes off the addresses after the primary one, and leaves them alone when not sent', async () => {
    const first = await send('PATCH', '/v1/contacts/ind-ann', 'user-editor', 'staff', { ...annEdit, otherAddresses: [{ addressLine1: '1 Lake Rd', city: 'Shore', state: 'ok', postalCode: '74001' }, { addressLine1: ' ', city: '' }] })
    expect(first.status).toBe(200)
    const saved = ContactUpdateData.parse(((await first.json()) as { data: unknown }).data)
    expect(saved.contact).toMatchObject({ addressLine1: '9 New Rd', otherAddresses: [{ addressLine1: '1 Lake Rd', city: 'Shore', state: 'OK', postalCode: '74001' }] })
    const lake = saved.contact!.otherAddresses![0]!.id
    expect(row('SELECT is_primary, valid_to FROM individual_address WHERE address_id = ?', lake)).toEqual({ is_primary: 0, valid_to: null })
    // Left out: unchanged. Sent with its id: changed. A new one beside it: added.
    await send('PATCH', '/v1/contacts/ind-ann', 'user-editor', 'staff', annEdit)
    const second = await send('PATCH', '/v1/contacts/ind-ann', 'user-editor', 'staff', { ...annEdit, otherAddresses: [{ id: lake, addressLine1: '2 Lake Rd', city: 'Shore', state: 'OK' }, { addressLine1: '5 Hill St', city: 'Ridge', state: 'KS' }] })
    const again = ContactUpdateData.parse(((await second.json()) as { data: unknown }).data)
    expect(again.contact!.otherAddresses!.map((address) => address.addressLine1)).toEqual(['2 Lake Rd', '5 Hill St'])
    expect(again.contact!.otherAddresses![0]!.id).toBe(lake)
    // Left out of a sent list: taken off (the link ends; the address row stays). The primary is never touched.
    const third = await send('PATCH', '/v1/contacts/ind-ann', 'user-editor', 'staff', { ...annEdit, otherAddresses: [] })
    const none = ContactUpdateData.parse(((await third.json()) as { data: unknown }).data)
    expect(none.contact).toMatchObject({ addressLine1: '9 New Rd', otherAddresses: [] })
    expect(row<{ valid_to: string | null }>('SELECT valid_to FROM individual_address WHERE address_id = ?', lake).valid_to).not.toBeNull()
    expect(row<{ street1: string }>('SELECT street1 FROM address WHERE id = ?', lake).street1).toBe('2 Lake Rd')
  })

  // API patch 110 (the requester, Dec 6, 2026: "Yes build the phone and address kind API"): no migration.
  it('saves each phone kind in its label and each address type on its link, and reads them back', async () => {
    const res = await send('PATCH', '/v1/contacts/ind-ann', 'user-editor', 'staff', {
      ...annEdit,
      phoneKind: 'home',
      phoneSecondary: '5550100002',
      phoneSecondaryKind: 'cell',
      addressType: 'home',
      otherAddresses: [{ addressLine1: '1 Lake Rd', city: 'Shore', state: 'OK', addressType: 'mailing' }],
    })
    expect(res.status).toBe(200)
    const saved = ContactUpdateData.parse(((await res.json()) as { data: unknown }).data)
    expect(saved.contact).toMatchObject({ phoneKind: 'home', phoneSecondaryKind: 'cell', addressType: 'home', otherAddresses: [{ addressLine1: '1 Lake Rd', addressType: 'mailing' }] })
    expect(rows<{ label: string }>("SELECT label FROM individual_contact_method WHERE individual_id = 'ind-ann' AND contact_type = 'phone' ORDER BY is_primary DESC").map((method) => method.label)).toEqual(['Home phone', 'Mobile phone'])
    expect(row<{ address_type_lookup_id: string }>("SELECT address_type_lookup_id FROM individual_address WHERE individual_id = 'ind-ann' AND is_primary = 1").address_type_lookup_id).toBe('lk_address_type_home')
    // A new kind relabels the same row; left out, the label and the type stay.
    const lake = saved.contact!.otherAddresses![0]!.id
    const changed = await send('PATCH', '/v1/contacts/ind-ann', 'user-editor', 'staff', { ...annEdit, phoneKind: 'office', phoneSecondary: '5550100002', otherAddresses: [{ id: lake, addressLine1: '1 Lake Rd', city: 'Shore', state: 'OK', addressType: 'business' }] })
    const again = ContactUpdateData.parse(((await changed.json()) as { data: unknown }).data)
    expect(again.contact).toMatchObject({ phoneKind: 'office', phoneSecondaryKind: 'cell', addressType: 'home', otherAddresses: [{ id: lake, addressType: 'business' }] })
    expect(rows("SELECT id FROM individual_contact_method WHERE individual_id = 'ind-ann' AND contact_type = 'phone' AND valid_to IS NULL").length).toBe(2)
  })

  it('reads no kind when a label does not say one, and keeps an imported label that already says it', async () => {
    env.sqlite.prepare("INSERT INTO individual_contact_method (id, individual_id, contact_type, value, label, is_primary, created_at, updated_at) VALUES ('m-ph', 'ind-ann', 'phone', '(555) 010-0001', 'Mobile', 1, ?1, ?1)").run(OLD)
    const res = await send('PATCH', '/v1/contacts/ind-ann', 'user-editor', 'staff', { ...annEdit, phoneKind: 'cell' })
    const saved = ContactUpdateData.parse(((await res.json()) as { data: unknown }).data)
    expect(saved.contact).toMatchObject({ phoneKind: 'cell', phoneSecondaryKind: null, addressType: null })
    expect(row<{ label: string }>("SELECT label FROM individual_contact_method WHERE id = 'm-ph'").label).toBe('Mobile')
  })

  // API patch 128 (the requester, Dec 9, 2026: "add up to 10 separate phone number"): no migration.
  it('adds, changes, keeps the order of and takes off the phones after the first two, two of the same kind too', async () => {
    const first = await send('PATCH', '/v1/contacts/ind-ann', 'user-editor', 'staff', {
      ...annEdit,
      phoneKind: 'office',
      phoneSecondary: '5550100002',
      phoneSecondaryKind: 'cell',
      otherPhones: [{ phone: '5550100003', phoneKind: 'office' }, { phone: '5550100004' }, { phone: ' ' }, { phone: '5550100005', phoneKind: 'home' }],
    })
    expect(first.status).toBe(200)
    const saved = ContactUpdateData.parse(((await first.json()) as { data: unknown }).data).contact!
    expect(saved).toMatchObject({ phone: '(555) 010-0001', phoneSecondary: '(555) 010-0002' })
    expect(saved.otherPhones!.map((phone) => [phone.phone, phone.phoneKind])).toEqual([['(555) 010-0003', 'office'], ['(555) 010-0004', null], ['(555) 010-0005', 'home']])
    const [office2, plain, home] = saved.otherPhones!.map((phone) => phone.id)
    // Left out: unchanged.
    const kept = ContactUpdateData.parse(((await (await send('PATCH', '/v1/contacts/ind-ann', 'user-editor', 'staff', { ...annEdit, phoneSecondary: '5550100002' })).json()) as { data: unknown }).data).contact!
    expect(kept.otherPhones).toHaveLength(3)
    // Sent: one changed with its kind, one emptied (ended), one left out (ended), one added at the end.
    const second = await send('PATCH', '/v1/contacts/ind-ann', 'user-editor', 'staff', { ...annEdit, phoneSecondary: '5550100002', otherPhones: [{ id: office2, phone: '5550100009', phoneKind: 'other' }, { id: plain, phone: '' }, { phone: '5550100006', phoneKind: 'cell' }] })
    const again = ContactUpdateData.parse(((await second.json()) as { data: unknown }).data).contact!
    expect(again.otherPhones!.map((phone) => [phone.id === office2, phone.phone, phone.phoneKind])).toEqual([[true, '(555) 010-0009', 'other'], [false, '(555) 010-0006', 'cell']])
    expect(rows<{ id: string }>("SELECT id FROM individual_contact_method WHERE contact_type = 'phone' AND valid_to IS NOT NULL AND id IN (?1, ?2)", plain!, home!)).toHaveLength(2)
    expect(again).toMatchObject({ phone: '(555) 010-0001', phoneSecondary: '(555) 010-0002' })
  })

  it("refuses a phone id that is not one of the contact's extra phones, and a list longer than eight, saving nothing", async () => {
    const res = await send('PATCH', '/v1/contacts/ind-ann', 'user-editor', 'staff', { ...annEdit, firstName: 'Anne', otherPhones: [{ id: 'icm-someone-else', phone: '5550100003' }] })
    expect(res.status).toBe(422)
    expect(ErrorEnvelope.parse(await res.json()).error.code).toBe('VALIDATION_PHONE_NOT_FOUND')
    const tooMany = await send('PATCH', '/v1/contacts/ind-ann', 'user-editor', 'staff', { ...annEdit, firstName: 'Anne', otherPhones: Array.from({ length: 9 }, (_, at) => ({ phone: `555010010${at}` })) })
    expect(tooMany.status).toBe(422)
    expect(row<{ first_name: string }>("SELECT first_name FROM individual WHERE id = 'ind-ann'").first_name).toBe('Ann')
  })

  it('refuses an address id the contact does not hold, saving nothing', async () => {
    const res = await send('PATCH', '/v1/contacts/ind-ann', 'user-editor', 'staff', { ...annEdit, firstName: 'Anne', otherAddresses: [{ id: 'addr-someone-else', addressLine1: '1 Elsewhere' }] })
    expect(res.status).toBe(422)
    expect(ErrorEnvelope.parse(await res.json()).error.code).toBe('VALIDATION_ADDRESS_NOT_FOUND')
    expect(row<{ first_name: string }>("SELECT first_name FROM individual WHERE id = 'ind-ann'").first_name).toBe('Ann')
  })

  // FB-0023 (API patch 57, migration 077): one shared row; removing from one list only marks that direction.
  // A super admin edits, since Bob is linked to a sign-in account.
  it('removes a related contact from one list only, puts it back, and ends the row when both lists drop it', async () => {
    const bobEdit = { kind: 'individual', firstName: 'Bob', lastName: 'Example', email: 'bob.login@example.com' }
    const sides = () => row<{ a: string; b: string; valid_to: string | null }>("SELECT a_to_b_relationship_lookup_id AS a, b_to_a_relationship_lookup_id AS b, valid_to FROM individual_relationship WHERE id = 'rel-1'")
    const relatedOf = async (id: string) => ContactUpdateData.parse(((await (await send('PATCH', `/v1/contacts/${id}`, 'user-admin', 'super_admin', id === 'ind-bob' ? { ...bobEdit, relatedContactIds: (await currentIds(id)) } : { kind: 'individual', firstName: 'Ann', lastName: 'Example', relatedContactIds: await currentIds(id) })).json()) as { data: unknown }).data).contact?.relatedContacts.map((related) => related.id) ?? null
    const currentIds = async (id: string) => rows<{ other: string }>(
      `SELECT CASE WHEN individual_a_id = ?1 THEN individual_b_id ELSE individual_a_id END AS other FROM individual_relationship
        WHERE (individual_a_id = ?1 AND a_to_b_relationship_lookup_id <> 'lk_relationship_side_removed' OR individual_b_id = ?1 AND b_to_a_relationship_lookup_id <> 'lk_relationship_side_removed') AND valid_to IS NULL`,
      id,
    ).map((item) => item.other)

    // Bob takes Ann off his list only: Bob's direction (b_to_a) is marked, Ann still lists Bob as her spouse.
    expect((await send('PATCH', '/v1/contacts/ind-bob', 'user-admin', 'super_admin', { ...bobEdit, relatedContactIds: [], relatedContactsRemovedHereOnly: ['ind-ann'] })).status).toBe(200)
    expect(sides()).toEqual({ a: 'lk_relationship_spouse', b: 'lk_relationship_side_removed', valid_to: null })
    expect(await relatedOf('ind-bob')).toEqual([])
    expect(await relatedOf('ind-ann')).toEqual(['ind-bob'])
    expect(sides().valid_to).toBeNull() // saving Bob again without Ann does not end Ann's side

    // Bob adds Ann back: his direction takes Ann's label again.
    await send('PATCH', '/v1/contacts/ind-bob', 'user-admin', 'super_admin', { ...bobEdit, relatedContactIds: ['ind-ann'] })
    expect(sides()).toEqual({ a: 'lk_relationship_spouse', b: 'lk_relationship_spouse', valid_to: null })

    // Ann drops Bob from her list only, then Bob drops Ann from his only: both directions gone, so the row ends.
    await send('PATCH', '/v1/contacts/ind-ann', 'user-admin', 'super_admin', { kind: 'individual', firstName: 'Ann', lastName: 'Example', relatedContactIds: [], relatedContactsRemovedHereOnly: ['ind-bob'] })
    expect(sides()).toMatchObject({ a: 'lk_relationship_side_removed', valid_to: null })
    await send('PATCH', '/v1/contacts/ind-bob', 'user-admin', 'super_admin', { ...bobEdit, relatedContactIds: [], relatedContactsRemovedHereOnly: ['ind-ann'] })
    expect(sides().valid_to).not.toBeNull()
  })

  it('removes a related contact from both lists when no "this list only" choice is sent', async () => {
    await send('PATCH', '/v1/contacts/ind-bob', 'user-admin', 'super_admin', { kind: 'individual', firstName: 'Bob', lastName: 'Example', email: 'bob.login@example.com', relatedContactIds: [] })
    expect(row<{ valid_to: string | null }>("SELECT valid_to FROM individual_relationship WHERE id = 'rel-1'").valid_to).not.toBeNull()
  })

  // API patch 129 (B001): the second email is its own row, changed in place, left alone when left out, ended when emptied.
  it('adds, changes, keeps and takes off the second email, and reads an older second row in that slot', async () => {
    const email = () => rows<{ value: string; label: string; is_primary: number; valid_to: string | null }>("SELECT value, label, is_primary, valid_to FROM individual_contact_method WHERE individual_id = 'ind-ann' AND contact_type = 'email' ORDER BY is_primary DESC, created_at")
    const first = await send('PATCH', '/v1/contacts/ind-ann', 'user-editor', 'staff', { ...annEdit, emailSecondary: 'Ann.Home@example.com' })
    expect(first.status).toBe(200)
    expect(ContactUpdateData.parse(((await first.json()) as { data: unknown }).data).contact).toMatchObject({ email: 'ann.new@example.com', emailSecondary: 'ann.home@example.com' })
    expect(email().filter((method) => !method.valid_to).map((method) => [method.value, method.label, method.is_primary])).toEqual([
      ['ann.new@example.com', null, 1],
      ['ann.home@example.com', 'Secondary email', 0],
    ])
    // Left out: unchanged. The first email sent again as the second: the second is taken off.
    const kept = await send('PATCH', '/v1/contacts/ind-ann', 'user-editor', 'staff', annEdit)
    expect(ContactUpdateData.parse(((await kept.json()) as { data: unknown }).data).contact).toMatchObject({ emailSecondary: 'ann.home@example.com' })
    const changed = await send('PATCH', '/v1/contacts/ind-ann', 'user-editor', 'staff', { ...annEdit, emailSecondary: 'ann.work@example.com' })
    expect(ContactUpdateData.parse(((await changed.json()) as { data: unknown }).data).contact).toMatchObject({ emailSecondary: 'ann.work@example.com' })
    expect(email().filter((method) => !method.valid_to)).toHaveLength(2)
    const emptied = await send('PATCH', '/v1/contacts/ind-ann', 'user-editor', 'staff', { ...annEdit, emailSecondary: 'ANN.NEW@example.com' })
    expect(ContactUpdateData.parse(((await emptied.json()) as { data: unknown }).data).contact).toMatchObject({ email: 'ann.new@example.com', emailSecondary: null })
    expect(email().filter((method) => !method.valid_to)).toHaveLength(1)
    // An older second row (imported as "Primary email", not marked primary) is read as the second email.
    env.sqlite.prepare("INSERT INTO individual_contact_method (id, individual_id, contact_type, value, label, is_primary, created_at, updated_at) VALUES ('m-em2', 'ind-ann', 'email', 'old@example.com', 'Primary email', 0, ?1, ?1)").run(OLD)
    const again = await send('PATCH', '/v1/contacts/ind-ann', 'user-editor', 'staff', annEdit)
    expect(ContactUpdateData.parse(((await again.json()) as { data: unknown }).data).contact).toMatchObject({ emailSecondary: 'old@example.com' })
  })

  // API patch 129 (B001: "we can add multiple emails"): the emails after the first two, as the phones after theirs.
  it('adds, changes, keeps the order of and takes off the emails after the first two, and refuses a foreign id', async () => {
    const first = await send('PATCH', '/v1/contacts/ind-ann', 'user-editor', 'staff', { ...annEdit, emailSecondary: 'ann.2@example.com', otherEmails: [{ email: 'ann.3@example.com' }, { email: 'ANN.2@example.com' }, { email: 'ann.4@example.com' }, { email: 'ann.5@example.com' }] })
    expect(first.status).toBe(200)
    const saved = ContactUpdateData.parse(((await first.json()) as { data: unknown }).data).contact!
    expect(saved.otherEmails!.map((each) => each.email)).toEqual(['ann.3@example.com', 'ann.4@example.com', 'ann.5@example.com'])
    const [third, fourth, fifth] = saved.otherEmails!.map((each) => each.id)
    // Left out: unchanged.
    const kept = ContactUpdateData.parse(((await (await send('PATCH', '/v1/contacts/ind-ann', 'user-editor', 'staff', annEdit)).json()) as { data: unknown }).data).contact!
    expect(kept.otherEmails).toHaveLength(3)
    // Sent: one changed, one emptied (ended), one left out (ended), one added at the end.
    const second = await send('PATCH', '/v1/contacts/ind-ann', 'user-editor', 'staff', { ...annEdit, otherEmails: [{ id: third, email: 'Ann.Three@example.com' }, { id: fourth, email: '' }, { email: 'ann.6@example.com' }] })
    const again = ContactUpdateData.parse(((await second.json()) as { data: unknown }).data).contact!
    expect(again.otherEmails!.map((each) => [each.id === third, each.email])).toEqual([[true, 'ann.three@example.com'], [false, 'ann.6@example.com']])
    expect(again).toMatchObject({ email: 'ann.new@example.com', emailSecondary: 'ann.2@example.com' })
    expect(rows<{ id: string }>("SELECT id FROM individual_contact_method WHERE contact_type = 'email' AND valid_to IS NOT NULL AND id IN (?1, ?2)", fourth!, fifth!)).toHaveLength(2)
    const res = await send('PATCH', '/v1/contacts/ind-ann', 'user-editor', 'staff', { ...annEdit, firstName: 'Anne', otherEmails: [{ id: 'icm-someone-else', email: 'x@example.com' }] })
    expect(res.status).toBe(422)
    expect(ErrorEnvelope.parse(await res.json()).error.code).toBe('VALIDATION_EMAIL_NOT_FOUND')
    expect(row<{ first_name: string }>("SELECT first_name FROM individual WHERE id = 'ind-ann'").first_name).toBe('Ann')
  })

  // FB-0012 (API 1.2.0 patch 0): the Cell phone (phoneSecondary) is saved as not primary and read back as the Cell phone.
  it('saves the Cell phone as an additional phone, reads it back, and does not add a copy on the next save', async () => {
    const first = await send('PATCH', '/v1/contacts/ind-ann', 'user-editor', 'staff', { ...annEdit, phoneSecondary: '5550100002' })
    expect(first.status).toBe(200)
    const saved = ContactUpdateData.parse(((await first.json()) as { data: unknown }).data)
    expect(saved.contact).toMatchObject({ phone: '(555) 010-0001', phoneSecondary: '(555) 010-0002' })
    const phones = () => rows<{ label: string; is_primary: number }>("SELECT label, is_primary FROM individual_contact_method WHERE individual_id = 'ind-ann' AND contact_type = 'phone' AND valid_to IS NULL ORDER BY created_at, label")
    expect(phones()).toEqual([
      { label: 'Additional phone', is_primary: 0 },
      { label: 'Primary phone', is_primary: 1 },
    ])
    // The same save again changes nothing; a new Cell number changes the same row.
    await send('PATCH', '/v1/contacts/ind-ann', 'user-editor', 'staff', { ...annEdit, phoneSecondary: '5550100002' })
    const third = await send('PATCH', '/v1/contacts/ind-ann', 'user-editor', 'staff', { ...annEdit, phoneSecondary: '5550100003' })
    expect(ContactUpdateData.parse(((await third.json()) as { data: unknown }).data).contact).toMatchObject({ phoneSecondary: '(555) 010-0003' })
    expect(phones()).toHaveLength(2)
  })

  it('shows a lone phone without a primary mark only as the Office phone, and a Cell number saved beside it as the Cell phone', async () => {
    env.sqlite
      .prepare(`INSERT INTO individual_contact_method (id, individual_id, contact_type, value, label, is_primary, created_at, updated_at) VALUES ('m-old', 'ind-ann', 'phone', '5550100009', 'Phone', 0, ?1, ?1)`)
      .run(OLD)
    const res = await send('PATCH', '/v1/contacts/ind-ann', 'user-editor', 'staff', { ...annEdit, phone: '5550100009', phoneSecondary: '5550100004' })
    const data = ContactUpdateData.parse(((await res.json()) as { data: unknown }).data)
    expect(data.contact).toMatchObject({ phone: '(555) 010-0009', phoneSecondary: '(555) 010-0004' })
    expect(row<{ is_primary: number }>("SELECT is_primary FROM individual_contact_method WHERE id = 'm-old'").is_primary).toBe(1)
  })

  it('shows a contact with only a Cell number with no Office phone', async () => {
    const res = await send('PATCH', '/v1/contacts/ind-ann', 'user-editor', 'staff', { ...annEdit, phone: '', phoneSecondary: '5550100005' })
    const data = ContactUpdateData.parse(((await res.json()) as { data: unknown }).data)
    expect(data.contact).toMatchObject({ phone: null, phoneSecondary: '(555) 010-0005' })
  })

  // API patch 130 (B005, the requester, Dec 9, 2026): the Detail tab's inline notes save the notes alone.
  it('saves the notes alone, clears them, refuses a stale save and never audits the text', async () => {
    const before = ContactDetailData.parse(((await (await send('GET', '/v1/contacts/ind-ann', 'user-editor', 'staff')).json()) as { data: unknown }).data)
    const nameBefore = row<{ first_name: string }>("SELECT first_name FROM individual WHERE id = 'ind-ann'").first_name
    const saved = await send('PATCH', '/v1/contacts/ind-ann/notes', 'user-editor', 'staff', { kind: 'individual', notes: '  Prefers calls after 3pm.  ', expectedUpdatedAt: before.contacts[0]!.updatedAt })
    expect(saved.status).toBe(200)
    const data = ContactNotesData.parse(((await saved.json()) as { data: unknown }).data)
    expect(data.notes).toBe('Prefers calls after 3pm.')
    expect(data.contact).toMatchObject({ id: 'ind-ann', notes: 'Prefers calls after 3pm.' })
    expect(row<{ notes: string; first_name: string }>("SELECT notes, first_name FROM individual WHERE id = 'ind-ann'")).toEqual({ notes: 'Prefers calls after 3pm.', first_name: nameBefore })
    const audit = row<{ new_json: string }>("SELECT new_json FROM audit_log WHERE target_table = 'individual' AND target_id = 'ind-ann' ORDER BY rowid DESC LIMIT 1")
    expect(audit.new_json).not.toContain('Prefers')
    // The earlier updatedAt is stale now.
    const stale = await send('PATCH', '/v1/contacts/ind-ann/notes', 'user-editor', 'staff', { kind: 'individual', notes: 'Other words', expectedUpdatedAt: before.contacts[0]!.updatedAt })
    expect(stale.status).toBe(409)
    expect(ErrorEnvelope.parse(await stale.json()).error.code).toBe('CONTACT_CONFLICT')
    // Empty clears them.
    const cleared = await send('PATCH', '/v1/contacts/ind-ann/notes', 'user-editor', 'staff', { kind: 'individual', notes: '', expectedUpdatedAt: data.updatedAt })
    expect(ContactNotesData.parse(((await cleared.json()) as { data: unknown }).data).notes).toBeNull()
    expect(row<{ notes: string | null }>("SELECT notes FROM individual WHERE id = 'ind-ann'").notes).toBeNull()
  })

  it('refuses a stale save with CONTACT_CONFLICT', async () => {
    const res = await send('PATCH', '/v1/contacts/ind-ann', 'user-editor', 'staff', { ...annEdit, expectedUpdatedAt: '2025-01-01T00:00:00.000Z' })
    expect(res.status).toBe(409)
    expect(ErrorEnvelope.parse(await res.json()).error.code).toBe('CONTACT_CONFLICT')
  })

  // API patch 127 (the requester, Dec 9, 2026): a person's Related Entities, the same entity_contact row the business's
  // own Related contacts writes.
  it('links a business from the person, ends and restores it, and leaves other roles and an omitted list alone', async () => {
    const links = () => rows<{ id: string; role_lookup_id: string; end_date: string | null }>("SELECT id, role_lookup_id, end_date FROM entity_contact WHERE individual_id = 'ind-ann' AND entity_id = 'ent-acme' ORDER BY role_lookup_id")
    env.sqlite.prepare("INSERT INTO entity_contact (id, entity_id, individual_id, role_lookup_id, is_primary) VALUES ('ect-poc', 'ent-acme', 'ind-ann', 'lk_entity_contact_role_principal', 1)").run()
    expect((await send('PATCH', '/v1/contacts/ind-ann', 'user-editor', 'staff', { ...annEdit, relatedEntityIds: ['ent-acme'] })).status).toBe(200)
    const added = links().find((link) => link.role_lookup_id === 'lk_entity_contact_role_related_contact')
    expect(added).toMatchObject({ end_date: null })
    // Left out: unchanged.
    await send('PATCH', '/v1/contacts/ind-ann', 'user-editor', 'staff', annEdit)
    expect(links().filter((link) => !link.end_date).length).toBe(2)
    // Taken off: the Related Contact row ends; the point of contact stays.
    await send('PATCH', '/v1/contacts/ind-ann', 'user-editor', 'staff', { ...annEdit, relatedEntityIds: [] })
    expect(links()).toEqual([
      { id: 'ect-poc', role_lookup_id: 'lk_entity_contact_role_principal', end_date: null },
      { id: added!.id, role_lookup_id: 'lk_entity_contact_role_related_contact', end_date: expect.any(String) },
    ])
    // Added back: the same row again, no second row.
    await send('PATCH', '/v1/contacts/ind-ann', 'user-editor', 'staff', { ...annEdit, relatedEntityIds: ['ent-acme'] })
    expect(links().filter((link) => link.role_lookup_id === 'lk_entity_contact_role_related_contact')).toEqual([{ id: added!.id, role_lookup_id: 'lk_entity_contact_role_related_contact', end_date: null }])
    // The person's card lists the business.
    const read = await send('GET', '/v1/contacts/ind-ann', 'user-editor', 'staff')
    expect(JSON.stringify(await read.json())).toContain('Acme Test LLC')
  })

  it('refuses a business that does not exist, saving nothing, and saves a new person with their business', async () => {
    const res = await send('PATCH', '/v1/contacts/ind-ann', 'user-editor', 'staff', { ...annEdit, relatedEntityIds: ['ent-missing'] })
    expect(ErrorEnvelope.parse(await res.json()).error.code).toBe('VALIDATION_RELATED_ENTITY_NOT_FOUND')
    expect(row<{ value: string }>("SELECT value FROM individual_contact_method WHERE id = 'm1'").value).toBe('ann@example.com')
    const created = await send('POST', '/v1/contacts', 'user-editor', 'staff', { kind: 'individual', firstName: 'Dee', lastName: 'Worker', relatedEntityIds: ['ent-acme'] })
    expect(created.status).toBe(201)
    const data = ContactCreateData.parse(((await created.json()) as { data: unknown }).data)
    expect(rows("SELECT id FROM entity_contact WHERE individual_id = ? AND entity_id = 'ent-acme' AND role_lookup_id = 'lk_entity_contact_role_related_contact' AND end_date IS NULL", data.contactId).length).toBe(1)
  })

  it('refuses a related person who does not exist, saving nothing', async () => {
    const res = await send('PATCH', '/v1/contacts/ind-ann', 'user-editor', 'staff', { ...annEdit, relatedContactIds: ['ind-missing'] })
    expect(ErrorEnvelope.parse(await res.json()).error.code).toBe('VALIDATION_RELATIONSHIP_INDIVIDUAL_NOT_FOUND')
    expect(row<{ value: string }>("SELECT value FROM individual_contact_method WHERE id = 'm1'").value).toBe('ann@example.com')
  })

  it('lets a person edit their own contact; changing their login email needs confirmation and ends their sessions', async () => {
    const bobEdit = { kind: 'individual', firstName: 'Bob', lastName: 'Example', email: 'bob.new@example.com' }
    const first = await send('PATCH', '/v1/contacts/ind-bob', 'user-bob', 'client', bobEdit)
    expect(ErrorEnvelope.parse(await first.json()).error.code).toBe('LOGIN_EMAIL_CHANGE_CONFIRMATION_REQUIRED')
    const second = await send('PATCH', '/v1/contacts/ind-bob', 'user-bob', 'client', { ...bobEdit, confirmLoginEmailChange: true })
    expect(second.status).toBe(200)
    expect(ContactUpdateData.parse(((await second.json()) as { data: unknown }).data).requiresLogin).toBe(true)
    expect(row<{ email: string }>("SELECT email FROM user WHERE id = 'user-bob'").email).toBe('bob.new@example.com')
    expect(row<{ revoked_at: string | null }>("SELECT revoked_at FROM kr_session WHERE id = 's-bob'").revoked_at).not.toBeNull()
  })

  it('closes the open invitations of an account whose login email changes, and no others (API patch 95)', async () => {
    const oldEmail = row<{ email: string }>("SELECT email FROM user WHERE id = 'user-bob'").email
    const add = (id: string, email: string, userId: string | null, status: string) =>
      env.sqlite
        .prepare(`INSERT INTO user_invite (id, email, role, invited_user_id, invite_token_hash, status, expires_at) VALUES (?, ?, 'staff', ?, ?, ?, '2099-01-01T00:00:00.000Z')`)
        .run(id, email, userId, `hash-${id}`, status)
    add('inv-own', 'bob@alias.example.com', 'user-bob', 'pending')
    add('inv-email', oldEmail, null, 'pending')
    add('inv-done', oldEmail, 'user-bob', 'accepted')
    add('inv-other', 'someone@example.com', null, 'pending')
    const status = (id: string) => row<{ status: string }>(`SELECT status FROM user_invite WHERE id = '${id}'`).status
    const bobEdit = { kind: 'individual', firstName: 'Bob', lastName: 'Example' }
    // A save that keeps the email closes nothing.
    expect((await send('PATCH', '/v1/contacts/ind-bob', 'user-admin', 'super_admin', { ...bobEdit, email: oldEmail })).status).toBe(200)
    expect(status('inv-own')).toBe('pending')
    expect((await send('PATCH', '/v1/contacts/ind-bob', 'user-admin', 'super_admin', { ...bobEdit, email: 'bob.main@example.com' })).status).toBe(200)
    expect(['inv-own', 'inv-email', 'inv-done', 'inv-other'].map(status)).toEqual(['revoked', 'revoked', 'accepted', 'pending'])
  })

  it('refuses another person changing a login email unless super admin', async () => {
    const res = await send('PATCH', '/v1/contacts/ind-bob', 'user-editor', 'staff', { kind: 'individual', firstName: 'Bob', lastName: 'Example', email: 'other@example.com' })
    expect(ErrorEnvelope.parse(await res.json()).error.code).toBe('LOGIN_EMAIL_CHANGE_FORBIDDEN')
    const admin = await send('PATCH', '/v1/contacts/ind-bob', 'user-admin', 'super_admin', { kind: 'individual', firstName: 'Bob', lastName: 'Example', email: 'admin.set@example.com' })
    expect(admin.status).toBe(200)
  })
})

describe('client accounts', () => {
  it('looks a number up, ignoring leading zeros, and suggests the next one', async () => {
    const lookup = await send('GET', '/v1/clients?clientNumber=42', 'user-editor', 'staff')
    expect(((await lookup.json()) as { data: { clients: Array<{ id: string }> } }).data.clients.map((client) => client.id)).toEqual(['cl-ann'])
    const next = await send('GET', '/v1/clients/next-number', 'user-editor', 'staff')
    expect(((await next.json()) as { data: { suggestedClientNumber: string } }).data.suggestedClientNumber).toBe('043')
  })

  it('opens an account for a contact, renumbers it with its General Matter, and closes it', async () => {
    const opened = ClientStatusData.parse(((await (await send('PATCH', '/v1/clients/status', 'user-editor', 'staff', { contactId: 'ind-cat', kind: 'individual', isClient: true, displayName: 'Cat Other' })).json()) as { data: unknown }).data)
    expect(opened).toMatchObject({ clientNumber: '043', status: 'active', generalMatterNumber: '043.0' })
    const renumbered = await send('PATCH', '/v1/clients/status', 'user-editor', 'staff', { contactId: 'ind-cat', kind: 'individual', isClient: true, clientNumber: '50' })
    expect(ClientStatusData.parse(((await renumbered.json()) as { data: unknown }).data).clientNumber).toBe('050')
    expect(rows("SELECT id FROM matter WHERE matter_number = '050.0'").length).toBe(1)
    const taken = await send('PATCH', '/v1/clients/status', 'user-editor', 'staff', { contactId: 'ind-cat', kind: 'individual', isClient: true, clientNumber: '042' })
    expect(ErrorEnvelope.parse(await taken.json()).error.code).toBe('VALIDATION_CLIENT_NUMBER_ALREADY_ASSIGNED')
    const closed = await send('PATCH', '/v1/clients/status', 'user-editor', 'staff', { contactId: 'ind-cat', kind: 'individual', isClient: false })
    expect(ClientStatusData.parse(((await closed.json()) as { data: unknown }).data).status).toBe('inactive')
  })

  it('refuses an account that belongs to someone else', async () => {
    const res = await send('PATCH', '/v1/clients/status', 'user-editor', 'staff', { contactId: 'ind-cat', kind: 'individual', isClient: false, clientId: 'cl-ann' })
    expect(ErrorEnvelope.parse(await res.json()).error.code).toBe('VALIDATION_CLIENT_NOT_LINKED')
  })
})

describe('GET /v1/contact-capabilities', () => {
  it('answers from the permissions and the role', async () => {
    const editor = await send('GET', '/v1/contact-capabilities', 'user-editor', 'staff')
    expect(((await editor.json()) as { data: unknown }).data).toEqual({ canCreate: true, canUpdate: true, canMaintain: false })
    const bob = await send('GET', '/v1/contact-capabilities', 'user-bob', 'client')
    expect(((await bob.json()) as { data: unknown }).data).toEqual({ canCreate: false, canUpdate: false, canMaintain: false })
    const admin = await send('GET', '/v1/contact-capabilities', 'user-admin', 'super_admin')
    expect(((await admin.json()) as { data: unknown }).data).toEqual({ canCreate: true, canUpdate: true, canMaintain: true })
  })
})
