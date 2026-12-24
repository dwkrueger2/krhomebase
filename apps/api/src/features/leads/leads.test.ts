// file: apps/api/src/features/leads/leads.test.ts
/**
 * Leads (plan 10, stage 3) against an in-memory Schema 9.0 with foreign keys on. Made-up people only. Checks: the
 * summary and LCID rules; the list (newest first, current email and phone, converted leads left out, paging, the
 * viewer); create for an existing person, for a new person (with email and phone), the one-lead-per-person and
 * public-inquiry repeats; change (only the fields sent, clearing, the assignee check); conversion (client account
 * with its .0, the lead Won and linked, its entries left on it and one entry on the client; a second conversion refused); permissions and roles.
 * API patch 120: a new lead for a person whose lead is closed; a client's lead converted into their own account or one
 * they are a member of, into a chosen matter, with no new account and no rename.
 *
 * Run: pnpm --dir apps/api exec vitest run src/features/leads/leads.test.ts
 */

import type { DatabaseSync } from 'node:sqlite'
import { ErrorEnvelope, LeadConvertedData, LeadsData, LeadSavedData } from '@krhomebase/contracts'
import { beforeEach, describe, expect, it } from 'vitest'
import { createApp } from '../../app.ts'
import { clearPermissionCache } from '../permissions/rules.ts'
import { clearSessionCache } from '../../platform/sessionClient.ts'
import { createTestD1, SIGNED_IN_HEADERS, signedInEnv } from '../../../test/fakes.ts'
import { createContactEditQueries } from '../contact-edits/queries.ts'
import { createContact, type ContactCreateExtra } from '../contact-edits/rules.ts'
import { isLcidClash } from './queries.ts'
import { lcidFor, leadSummary } from './rules.ts'

const app = createApp()
let env: { db: D1Database; sqlite: DatabaseSync }
const run = (sql: string, ...values: Array<string | number | null>) => env.sqlite.prepare(sql).run(...values)
const one = (sql: string, ...values: Array<string | number | null>) => env.sqlite.prepare(sql).get(...values) as Record<string, unknown> | undefined

beforeEach(() => {
  env = createTestD1({ fullSchema: true })
  clearSessionCache()
  clearPermissionCache()
  run(`INSERT INTO individual (id, first_name, last_name, preferred_name) VALUES ('i-staff', 'Sam', 'Staff', NULL), ('i-ann', 'Ann', 'Lead', NULL), ('i-bo', 'Robert', 'Old', 'Bo'), ('i-cy', 'Cy', 'Plain', NULL)`)
  run(`INSERT INTO user (id, individual_id, email, password_hash, role) VALUES ('u-staff', 'i-staff', 'sam@example.com', 'x', 'staff'), ('u-billing', NULL, 'bill@example.com', 'x', 'billing')`)
  run(`INSERT INTO role_set (id, role_key, label, is_system) VALUES ('rs-editor', 'test_editor', 'Editor', 0)`)
  run(`INSERT INTO role_set_permission (id, role_set_id, permission_key, permission_label, permission_group, can_create, can_read, can_update) VALUES ('p1', 'rs-editor', 'contacts', 'Contacts', 'People', 1, 1, 1)`)
  run(`INSERT INTO user_role_set (id, user_id, role_set_id) VALUES ('urs-1', 'u-staff', 'rs-editor')`)
  run(`INSERT INTO lookup (id, category, value, label) VALUES ('lk_matter_status_open', 'matter_status', 'open', 'Open'), ('lk_practice_area_miscellaneous', 'practice_area', 'misc', 'Misc'), ('lk_party_role_primary_client', 'party_role', 'pc', 'Primary Client')`)
  run(`INSERT INTO individual_contact_method (id, individual_id, contact_type, value, is_primary, created_at) VALUES
        ('m1', 'i-ann', 'email', 'old@example.com', 0, '2026-01-01'), ('m2', 'i-ann', 'email', 'ann@example.com', 1, '2026-02-01'), ('m3', 'i-ann', 'phone', '(555) 010-0001', 1, '2026-02-01')`)
  run(`INSERT INTO lead (id, lcid, individual_id, source, status, urgency, received_at) VALUES ('lead-ann', 'L007', 'i-ann', 'manual', 'new', 'normal', '2026-11-02T00:00:00Z'), ('lead-bo', 'L008', 'i-bo', 'referral', 'contacted', 'high', '2026-11-03T00:00:00Z')`)
})

async function call(method: 'GET' | 'POST' | 'PATCH', path: string, body?: unknown, role = 'staff', userId = 'u-staff') {
  clearSessionCache()
  const init: RequestInit = { method, headers: { ...SIGNED_IN_HEADERS, 'content-type': 'application/json' } }
  if (body !== undefined) init.body = JSON.stringify(body)
  return app.request(path, init, signedInEnv(role, { krhomebase: env.db }, userId))
}

async function data<T>(res: Response, schema: { parse: (value: unknown) => T }) {
  expect(res.status).toBe(200)
  return schema.parse(((await res.json()) as { data: unknown }).data)
}

async function errorCode(res: Response, status: number) {
  expect(res.status).toBe(status)
  return ErrorEnvelope.parse(await res.json()).error.code
}

describe('lead rules', () => {
  it('puts "Source detail" first once, and pads the LCID to three digits', () => {
    expect(leadSummary('Wants a will', 'Google ad')).toBe('Source detail: Google ad\nWants a will')
    expect(leadSummary('Source detail: Google ad\nWants a will', 'Google ad')).toBe('Source detail: Google ad\nWants a will')
    expect(leadSummary(undefined, undefined)).toBeNull()
    expect([lcidFor(9), lcidFor(1234)]).toEqual(['L009', 'L1234'])
  })
})

describe('GET /v1/leads', () => {
  it('lists newest first with the current primary email and phone, and the viewer', async () => {
    const result = await data(await call('GET', '/v1/leads'), LeadsData)
    expect(result.leads.map((lead) => lead.lcid)).toEqual(['L008', 'L007'])
    expect(result.leads[1]).toMatchObject({ displayName: 'Ann Lead', email: 'ann@example.com', phone: '(555) 010-0001' })
    expect(result.leads[0]).toMatchObject({ displayName: 'Bo', source: 'referral', urgency: 'high' })
    expect(result.viewer).toEqual({ canWrite: true, canCreate: true })
    const paged = await data(await call('GET', '/v1/leads?limit=1'), LeadsData)
    expect(paged.leads).toHaveLength(1)
    const next = await data(await call('GET', `/v1/leads?limit=1&cursor=${paged.nextCursor}`), LeadsData)
    expect(next.leads.map((lead) => lead.lcid)).toEqual(['L007'])
  })

  it('reads one lead by LCID; billing may read but not create', async () => {
    expect((await data(await call('GET', '/v1/leads/L007'), LeadSavedData)).lead.id).toBe('lead-ann')
    expect((await data(await call('GET', '/v1/leads', undefined, 'billing', 'u-billing'), LeadsData)).viewer).toEqual({ canWrite: false, canCreate: false })
    expect((await call('POST', '/v1/leads', { individualId: 'i-cy' }, 'billing', 'u-billing')).status).toBe(403)
  })
})

describe('POST /v1/leads', () => {
  it('creates a lead for an existing person with the next LCID', async () => {
    const saved = await data(await call('POST', '/v1/leads', { individualId: 'i-cy', inquirySummary: 'Probate', sourceDetail: 'Friend', urgency: 'urgent' }), LeadSavedData)
    expect(saved).toMatchObject({ created: true, lead: { lcid: 'L009', individualId: 'i-cy', urgency: 'urgent', summary: 'Source detail: Friend\nProbate', status: 'new', source: 'manual' } })
    expect(one(`SELECT resource, action FROM audit_log WHERE target_id = ?`, saved.lead.id)).toEqual({ resource: 'leads', action: 'CREATE' })
    // API patch 114: the person's notes point to the new lead, after the notes they had.
    expect(one('SELECT notes FROM individual WHERE id = ?', 'i-cy')).toEqual({ notes: 'See Lead L009' })
    run("UPDATE individual SET notes = 'Old client.' WHERE id = 'i-staff'")
    const second = await data(await call('POST', '/v1/leads', { individualId: 'i-staff' }), LeadSavedData)
    expect(one('SELECT notes FROM individual WHERE id = ?', 'i-staff')).toEqual({ notes: `Old client.\n\nSee Lead ${second.lead.lcid}` })
    // A person who already has a lead gets that lead back, and no second line.
    run("UPDATE individual SET notes = 'Old client.' WHERE id = 'i-bo'")
    expect((await data(await call('POST', '/v1/leads', { individualId: 'i-bo' }), LeadSavedData)).created).toBe(false)
    expect(one('SELECT notes FROM individual WHERE id = ?', 'i-bo')).toEqual({ notes: 'Old client.' })
  })

  it('creates a new person with email and phone', async () => {
    const saved = await data(await call('POST', '/v1/leads', { person: { firstName: 'Dee', lastName: 'New', email: 'Dee@Example.com', phone: '5550100002' } }), LeadSavedData)
    expect(saved.lead).toMatchObject({ displayName: 'Dee New', email: 'dee@example.com' })
    expect(saved.lead.icid).toMatch(/^[A-Z0-9]{7}$/)
    // API patch 113: the new person's notes point to the lead.
    expect(one('SELECT notes FROM individual WHERE id = (SELECT individual_id FROM lead WHERE id = ?)', saved.lead.id)).toEqual({ notes: `See Lead ${saved.lead.lcid}` })
  })

  it('saves the new person\'s address, and with duplicateCheck refuses one that looks the same until approved (API patch 86)', async () => {
    const person = { firstName: 'Ann', lastName: 'Lead', website: 'example.com', phoneSecondary: '5550100003', addressLine1: '9 New Rd', city: 'Testville', state: 'TX', postalCode: '75001', duplicateCheck: { approvedContactIds: [] as string[] } }
    const refused = await call('POST', '/v1/leads', { person })
    expect(refused.status).toBe(409)
    const { error } = ErrorEnvelope.parse(await refused.json())
    expect([error.code, error.details]).toEqual(['CONTACT_POSSIBLE_DUPLICATE', { matches: [{ contactId: 'i-ann', reasons: ['name'] }] }])
    expect(one("SELECT COUNT(*) AS n FROM lead")!.n).toBe(2)
    const saved = await data(await call('POST', '/v1/leads', { person: { ...person, duplicateCheck: { approvedContactIds: ['i-ann'] } } }), LeadSavedData)
    expect(one('SELECT a.street1, a.state FROM individual_address l JOIN address a ON a.id = l.address_id WHERE l.individual_id = ?', saved.lead.individualId)).toEqual({ street1: '9 New Rd', state: 'TX' })
  })

  it('saves a new person and their lead together or not at all, trying a taken LCID again (API patch 111)', async () => {
    const people = () => Number(one('SELECT COUNT(*) AS n FROM individual')!.n)
    const before = people()
    let tries = 0
    // A lead whose LCID is always taken: every try clashes, and the person is never saved without it.
    const clashing: ContactCreateExtra = {
      async statements(individualId) {
        tries += 1
        return [env.db.prepare(`INSERT INTO lead (id, lcid, individual_id, source, status, urgency, received_at) VALUES (?1, 'L007', ?2, 'manual', 'new', 'normal', '2026-12-06')`).bind(`lead-try-${tries}`, individualId)]
      },
      retryOn: isLcidClash,
      exhausted: () => new Error('no free LCID'),
    }
    const actor = { userId: 'u-staff', email: 'sam@example.com', role: 'staff', requestId: 'req-test' }
    await expect(createContact(createContactEditQueries(env.db), { kind: 'individual', firstName: 'Ivy', lastName: 'Clash' }, actor, clashing)).rejects.toThrow('no free LCID')
    expect(tries).toBe(8)
    expect(people()).toBe(before)

    // Through the route: the person and the lead are both saved.
    const saved = await data(await call('POST', '/v1/leads', { person: { firstName: 'Jo', lastName: 'Whole' }, urgency: 'high' }), LeadSavedData)
    expect(saved).toMatchObject({ created: true, lead: { lcid: 'L009', displayName: 'Jo Whole', urgency: 'high' } })
    expect(people()).toBe(before + 1)
  })

  it('gives a new lead to a person whose lead is Lost, Archived or converted, and returns an open one (API patch 120)', async () => {
    expect((await data(await call('POST', '/v1/leads', { individualId: 'i-ann' }), LeadSavedData)).created).toBe(false)
    await data(await call('PATCH', '/v1/leads/L007', { status: 'lost' }), LeadSavedData)
    const fresh = await data(await call('POST', '/v1/leads', { individualId: 'i-ann', inquirySummary: 'Came back about a trust' }), LeadSavedData)
    expect(fresh).toMatchObject({ created: true, lead: { lcid: 'L009', status: 'new', individualId: 'i-ann' } })
    // The new lead is now the open one; asking again returns it.
    expect(await data(await call('POST', '/v1/leads', { individualId: 'i-ann' }), LeadSavedData)).toMatchObject({ created: false, lead: { id: fresh.lead.id } })
    await data(await call('PATCH', '/v1/leads/L008', { status: 'archived' }), LeadSavedData)
    expect((await data(await call('POST', '/v1/leads', { individualId: 'i-bo' }), LeadSavedData)).lead.lcid).toBe('L010')
  })

  it('returns the existing lead for the same person or public inquiry, and checks the source', async () => {
    expect(await data(await call('POST', '/v1/leads', { individualId: 'i-ann' }), LeadSavedData)).toMatchObject({ created: false, lead: { id: 'lead-ann' } })
    expect(await errorCode(await call('POST', '/v1/leads', { individualId: 'i-cy', publicInquiryId: 'pi-1' }), 422)).toBe('LEAD_PUBLIC_INQUIRY_SOURCE')
    const first = await data(await call('POST', '/v1/leads', { individualId: 'i-cy', publicInquiryId: 'pi-1', source: 'public_inquiry' }), LeadSavedData)
    expect(await data(await call('POST', '/v1/leads', { person: { firstName: 'X', lastName: 'Y' }, publicInquiryId: 'pi-1', source: 'public_inquiry' }), LeadSavedData)).toMatchObject({ created: false, lead: { id: first.lead.id } })
    expect(await errorCode(await call('POST', '/v1/leads', { individualId: 'i-none' }), 404)).toBe('LEAD_INDIVIDUAL_NOT_FOUND')
    expect(await errorCode(await call('POST', '/v1/leads', { individualId: 'i-cy', status: 'bogus' }), 422)).toBe('VALIDATION_FAILED')
  })
})

describe('PATCH /v1/leads/{leadId}', () => {
  it('changes only the fields sent, can clear, and checks the assignee', async () => {
    run(`UPDATE lead SET summary = 'Old', practice_area = 'Wills' WHERE id = 'lead-ann'`)
    const saved = await data(await call('PATCH', '/v1/leads/L007', { status: 'qualified', summary: null, assignedToUserId: 'u-staff' }), LeadSavedData)
    expect(saved.lead).toMatchObject({ status: 'qualified', summary: null, practiceArea: 'Wills', urgency: 'normal', assignedToUserId: 'u-staff', assignedToLabel: 'Sam Staff' })
    expect(await errorCode(await call('PATCH', '/v1/leads/L007', { assignedToUserId: 'u-none' }), 422)).toBe('LEAD_ASSIGNEE_NOT_FOUND')
    expect(await errorCode(await call('PATCH', '/v1/leads/L999', { status: 'lost' }), 404)).toBe('LEAD_NOT_FOUND')
  })

  it('refuses status proposal typed by hand: only sending a proposal sets it (API patch 154)', async () => {
    expect(await errorCode(await call('PATCH', '/v1/leads/L007', { status: 'proposal' }), 422)).toBe('LEAD_PROPOSAL_STATUS')
    expect(await errorCode(await call('POST', '/v1/leads', { individualId: 'i-cy', status: 'proposal' }), 422)).toBe('LEAD_PROPOSAL_STATUS')
    // An old lead already marked so, with no proposal account, may still be changed.
    run("UPDATE lead SET status = 'proposal' WHERE id = 'lead-ann'")
    expect((await data(await call('PATCH', '/v1/leads/L007', { status: 'proposal', urgency: 'high' }), LeadSavedData)).lead.urgency).toBe('high')
    expect((await data(await call('PATCH', '/v1/leads/L007', { status: 'contacted' }), LeadSavedData)).lead.status).toBe('contacted')
  })
})

describe('POST /v1/leads/{leadId}/conversion', () => {
  it('opens the client account with its .0, marks the lead Won, keeps its entries on it, and writes one entry on the client (API patch 154)', async () => {
    run(`INSERT INTO workstream_activity (id, wsid, lead_id, subgroup, subject) VALUES ('wsa-1', 'AB12CD3', 'lead-ann', 'Notes', 'First call'), ('wsa-2', 'EF45GH6', 'lead-ann', 'PhoneCalls', 'Follow up')`)
    run(`INSERT INTO task (id, title, status, workstream_activity_id, created_by_user_id) VALUES ('TASKOP1', 'Call back', 'open', 'wsa-2', 'u-staff'), ('TASKDN1', 'Sent a brochure', 'completed', 'wsa-2', 'u-staff')`)
    const done = await data(await call('POST', '/v1/leads/lead-ann/conversion', { clientNumber: '501' }), LeadConvertedData)
    expect(done).toMatchObject({ clientNumber: '501', generalMatterNumber: '501.0', movedWorkstreamEntries: 0, lead: { status: 'won', convertedClientNumber: '501' } })
    expect(one(`SELECT client_type, individual_id, display_name FROM client WHERE id = ?`, done.clientId)).toEqual({ client_type: 'individual', individual_id: 'i-ann', display_name: 'Ann Lead' })
    // LeadStream (docs/28): both entries stay on the lead; the client's first entry names the lead, whose chip opens it.
    expect(one("SELECT COUNT(*) AS n FROM workstream_activity WHERE lead_id = 'lead-ann' AND client_id IS NULL")).toEqual({ n: 2 })
    const entry = one('SELECT subject, subgroup, lead_id, matter_id, note_body FROM workstream_activity WHERE client_id = ?', done.clientId)
    expect(entry).toMatchObject({ subject: 'Lead L007 converted to a client', subgroup: 'Notes', lead_id: null, matter_id: done.matterId })
    expect(entry!.note_body).toContain('data-ws-tag="lead" data-ws-code="L007"')
    expect(one("SELECT resource, client_id FROM audit_log WHERE target_table = 'workstream_activity'")).toEqual({ resource: 'workstream', client_id: done.clientId })
    // The open task follows the person to the account; the finished one stays with the lead.
    expect(one("SELECT client_id, matter_id FROM task WHERE id = 'TASKOP1'")).toEqual({ client_id: done.clientId, matter_id: done.matterId })
    expect(one("SELECT client_id FROM task WHERE id = 'TASKDN1'")).toEqual({ client_id: null })
    // The client's list holds its own entry; with leadStream it holds the lead's too, still marked as the lead's.
    const list = async (extra: string) => ((await (await call('GET', `/v1/workstream?clientId=${done.clientId}${extra}`)).json()) as { data: { activities: Array<{ wsid: string; lcid: string | null }> } }).data.activities
    expect(await list('')).toHaveLength(1)
    expect((await list('&leadStream=true')).map((row) => row.lcid).sort()).toEqual(['L007', 'L007', null])
    expect(await list(`&leadStream=true&matterId=${done.matterId}`)).toHaveLength(1)
    expect((await data(await call('GET', '/v1/leads'), LeadsData)).leads.map((lead) => lead.lcid)).toEqual(['L008'])
    expect((await data(await call('GET', '/v1/leads?includeConverted=true'), LeadsData)).leads).toHaveLength(2)
    expect(await errorCode(await call('POST', '/v1/leads/lead-ann/conversion', {}), 409)).toBe('LEAD_ALREADY_CONVERTED')
  })

  it("converts a client's new lead into their own account and a chosen matter, opening nothing (API patch 120)", async () => {
    const first = await data(await call('POST', '/v1/leads/lead-ann/conversion', { clientNumber: '501', displayName: 'Ann Lead Family' }), LeadConvertedData)
    expect(first.newAccount).toBe(true)
    // Ann is client 501; her new inquiry becomes a lead, then work won on a new matter.
    const lead = await data(await call('POST', '/v1/leads', { individualId: 'i-ann', inquirySummary: 'New trust' }), LeadSavedData)
    expect(lead.created).toBe(true)
    run(`INSERT INTO workstream_activity (id, wsid, lead_id, subgroup, subject) VALUES ('wsa-3', 'JK78LM9', ?, 'Notes', 'Trust call')`, lead.lead.id)
    const matterRes = await call('POST', `/v1/clients/${first.clientId}/matters`, { title: 'Trust' })
    expect(matterRes.status).toBe(200)
    const matter = ((await matterRes.json()) as { data: { matter: { id: string; matterNumber: string } } }).data.matter
    expect(await errorCode(await call('POST', `/v1/leads/${lead.lead.id}/conversion`, { matterId: 'mat-none' }), 422)).toBe('LEAD_CONVERSION_MATTER_MISMATCH')
    expect(await errorCode(await call('POST', `/v1/leads/${lead.lead.id}/conversion`, { clientId: first.clientId, clientNumber: '777' }), 422)).toBe('VALIDATION_FAILED')
    const done = await data(await call('POST', `/v1/leads/${lead.lead.id}/conversion`, { matterId: matter.id }), LeadConvertedData)
    expect(done).toMatchObject({ clientId: first.clientId, clientNumber: '501', newAccount: false, matterId: matter.id, matterNumber: matter.matterNumber, movedWorkstreamEntries: 0, lead: { status: 'won', convertedClientNumber: '501' } })
    expect(one('SELECT matter_id, client_id, lead_id FROM workstream_activity WHERE id = ?', 'wsa-3')).toEqual({ matter_id: null, client_id: null, lead_id: lead.lead.id })
    expect(one('SELECT subject FROM workstream_activity WHERE matter_id = ?', matter.id)).toEqual({ subject: `Lead ${lead.lead.lcid} converted to a client` })
    // No second account, and the account kept its name.
    expect(one('SELECT COUNT(*) AS n, MAX(display_name) AS name FROM client WHERE individual_id = ?', 'i-ann')).toEqual({ n: 1, name: 'Ann Lead Family' })
  })

  it("converts into an account the person is a member of, and refuses someone else's (API patch 120)", async () => {
    run(`INSERT INTO client (id, client_number, client_type, individual_id, display_name) VALUES ('cl-bo', '601', 'individual', 'i-bo', 'Bo Old')`)
    run(`INSERT INTO client (id, client_number, client_type, display_name) VALUES ('cl-joint', '602', 'group', 'Lead and Plain'), ('cl-other', '603', 'group', 'Other')`)
    run(`INSERT INTO client_member (id, client_id, individual_id, member_role) VALUES ('cm-1', 'cl-joint', 'i-ann', 'spouse')`)
    run(`INSERT INTO matter (id, matter_number, title, practice_area_lookup_id, status_lookup_id, created_by_user_id) VALUES ('mat-602', '602.0', 'Client General Matters', 'lk_practice_area_miscellaneous', 'lk_matter_status_open', 'u-staff')`)
    run(`INSERT INTO matter_party (id, matter_id, client_id, party_role_lookup_id, is_primary_client) VALUES ('mp-602', 'mat-602', 'cl-joint', 'lk_party_role_primary_client', 1)`)
    expect(await errorCode(await call('POST', '/v1/leads/lead-ann/conversion', { clientId: 'cl-other' }), 422)).toBe('LEAD_CONVERSION_CLIENT_MISMATCH')
    expect(await errorCode(await call('POST', '/v1/leads/lead-ann/conversion', { clientId: 'cl-bo' }), 422)).toBe('LEAD_CONVERSION_CLIENT_MISMATCH')
    const done = await data(await call('POST', '/v1/leads/lead-ann/conversion', { clientId: 'cl-joint' }), LeadConvertedData)
    expect(done).toMatchObject({ clientId: 'cl-joint', clientNumber: '602', newAccount: false, matterId: 'mat-602', matterNumber: '602.0' })
    expect(one('SELECT COUNT(*) AS n FROM client WHERE individual_id = ?', 'i-ann')).toEqual({ n: 0 })
  })

  it('refuses a taken client number and a person without the permission', async () => {
    run(`INSERT INTO client (id, client_number, client_type, display_name) VALUES ('cl-taken', '501', 'group', 'Taken')`)
    expect(await errorCode(await call('POST', '/v1/leads/lead-bo/conversion', { clientNumber: '501' }), 422)).toBe('VALIDATION_CLIENT_NUMBER_ALREADY_ASSIGNED')
    run(`DELETE FROM user_role_set`)
    clearPermissionCache()
    expect((await call('POST', '/v1/leads/lead-bo/conversion', {})).status).toBe(403)
  })
})
