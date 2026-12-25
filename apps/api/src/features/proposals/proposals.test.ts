// file: apps/api/src/features/proposals/proposals.test.ts
/**
 * Proposal Sent (docs/28) against an in-memory Schema 9.0 with foreign keys on. Made-up people only. Checks: sending to
 * a lead, a person and a business; the account's stage; refusals; accepting; and declining, which voids only the
 * proposal's own fee invoice and closes the account only when nothing is open.
 *
 * Run: pnpm --dir apps/api exec vitest run src/features/proposals
 */

import type { DatabaseSync } from 'node:sqlite'
import { ErrorEnvelope, LeadConvertedData, ProposalCheckData, ProposalData, ProposalDeclinedData } from '@krhomebase/contracts'
import { beforeEach, describe, expect, it } from 'vitest'
import { createApp } from '../../app.ts'
import { clearPermissionCache } from '../permissions/rules.ts'
import { clearSessionCache } from '../../platform/sessionClient.ts'
import { createTestD1, SIGNED_IN_HEADERS, signedInEnv } from '../../../test/fakes.ts'

const app = createApp()
let env: { db: D1Database; sqlite: DatabaseSync }
const run = (sql: string, ...values: Array<string | number | null>) => env.sqlite.prepare(sql).run(...values)
const one = (sql: string, ...values: Array<string | number | null>) => env.sqlite.prepare(sql).get(...values) as Record<string, unknown> | undefined

beforeEach(() => {
  env = createTestD1({ fullSchema: true })
  clearSessionCache()
  clearPermissionCache()
  run(`INSERT INTO individual (id, first_name, last_name) VALUES ('i-staff', 'Sam', 'Staff'), ('i-ann', 'Ann', 'Lead'), ('i-bo', 'Bo', 'Old')`)
  run(`INSERT INTO entity (id, legal_name, entity_subtype_legacy) VALUES ('e-acme', 'Acme LLC', 'llc')`)
  run(`INSERT INTO user (id, individual_id, email, password_hash, role) VALUES ('u-staff', 'i-staff', 'sam@example.com', 'x', 'staff'), ('u-billing', NULL, 'bill@example.com', 'x', 'billing')`)
  run(`INSERT INTO role_set (id, role_key, label, is_system) VALUES ('rs-editor', 'test_editor', 'Editor', 0)`)
  run(`INSERT INTO role_set_permission (id, role_set_id, permission_key, permission_label, permission_group, can_create, can_read, can_update) VALUES ('p1', 'rs-editor', 'contacts', 'Contacts', 'People', 1, 1, 1)`)
  run(`INSERT INTO user_role_set (id, user_id, role_set_id) VALUES ('urs-1', 'u-staff', 'rs-editor')`)
  run(`INSERT INTO lookup (id, category, value, label) VALUES ('lk_matter_status_open', 'matter_status', 'open', 'Open'), ('lk_practice_area_miscellaneous', 'practice_area', 'misc', 'Misc'), ('lk_party_role_primary_client', 'party_role', 'pc', 'Primary Client')`)
  run(`INSERT INTO lead (id, lcid, individual_id, source, status, urgency, received_at) VALUES ('lead-ann', 'L007', 'i-ann', 'manual', 'qualified', 'normal', '2026-11-02T00:00:00Z')`)
})

async function call(method: 'GET' | 'POST' | 'PATCH', path: string, body?: unknown, role = 'staff', userId = 'u-staff') {
  clearSessionCache()
  const init: RequestInit = { method, headers: { ...SIGNED_IN_HEADERS, 'content-type': 'application/json' } }
  if (body !== undefined) init.body = JSON.stringify(body)
  return app.request(path, init, signedInEnv(role, { krhomebase: env.db }, userId))
}
async function data<T>(res: Response, schema: { parse: (value: unknown) => T }) {
  const reply = (await res.json()) as { data: unknown }
  expect([res.status, res.status === 200 ? '' : JSON.stringify(reply)]).toEqual([200, ''])
  return schema.parse(reply.data)
}
async function errorCode(res: Response, status: number) {
  expect(res.status).toBe(status)
  return ErrorEnvelope.parse(await res.json()).error.code
}

/** An invoice with one entry on it, saved after the proposal unless `createdAt` says otherwise. */
function invoice(clientId: string, id: string, entry: { mode: 'flat_fee_billable' | 'hourly_billable'; kind?: string; includedWork?: boolean }, options: { createdAt?: string; paid?: number } = {}) {
  const matterId = one('SELECT matter_id FROM matter_party WHERE client_id = ?', clientId)!.matter_id as string
  const createdAt = options.createdAt ?? new Date(Date.now() + 1000).toISOString()
  const paid = options.paid ?? 0
  run(`INSERT INTO invoice (id, matter_id, billed_to_client_id, invoice_number, invoice_date, total_amount, amount_paid, balance_due, status, created_at) VALUES (?, ?, ?, ?, '2026-12-24', 500, ?, ?, ?, ?)`, id, matterId, clientId, id, paid, 500 - paid, paid ? 'partially_paid' : 'sent', createdAt)
  run(`INSERT INTO time_entry (id, user_id, matter_id, entry_date, hours, rate, amount_inc_tax, billing_mode, billing_status, description, invoice_id) VALUES (?, 'u-staff', ?, '2026-12-24', 1, 500, 500, ?, 'billed', 'Work', ?)`, `te-${id}`, matterId, entry.mode, id)
  run(`INSERT INTO invoice_line_item (id, invoice_id, matter_id, time_entry_id, description, total_amount) VALUES (?, ?, ?, ?, 'Work', 500)`, `li-${id}`, id, matterId, `te-${id}`)
  if (entry.includedWork) {
    run(`INSERT INTO time_entry (id, user_id, matter_id, entry_date, hours, rate, amount_inc_tax, billing_mode, billing_status, description, included_in_entry_id) VALUES (?, 'u-staff', ?, '2026-12-24', 2, 300, 0, 'non_billable', 'not_billable', 'Drafting', ?)`, `tw-${id}`, matterId, `te-${id}`)
  }
}

const send = async (body: unknown = { leadId: 'L007' }) => data(await call('POST', '/v1/proposals', body), ProposalData)

describe('POST /v1/proposals', () => {
  it('opens the account of a lead, marks both Proposal Sent, and writes the first entry with the follow-up task on it', async () => {
    run(`INSERT INTO workstream_activity (id, wsid, lead_id, subgroup, subject) VALUES ('wsa-1', 'AB12CD3', 'lead-ann', 'Notes', 'First call')`)
    const sent = await send({ leadId: 'L007', clientNumber: '501', followUpDueDate: '2027-01-07' })
    expect(sent).toMatchObject({ clientNumber: '501', stage: 'proposal_sent', newAccount: true, taskError: null, lead: { status: 'proposal', proposalClientNumber: '501', convertedClientId: null } })
    expect(sent.lead!.proposalSentAt).toBeTruthy()
    const entry = one('SELECT id, subject, matter_id, note_body FROM workstream_activity WHERE client_id = ?', sent.clientId)!
    expect(entry).toMatchObject({ subject: 'Proposal sent to lead L007' })
    expect(entry.note_body).toContain('data-ws-code="L007"')
    expect(one('SELECT due_date, client_id, workstream_activity_id FROM task')).toEqual({ due_date: '2027-01-07', client_id: sent.clientId, workstream_activity_id: entry.id })
    // The lead's own entry stays its own, and the account's LeadStream shows it.
    const list = (await (await call('GET', `/v1/workstream?clientId=${sent.clientId}&leadStream=true`)).json()) as { data: { activities: unknown[] } }
    expect(list.data.activities).toHaveLength(2)
    // The status is locked while the proposal is out, and the account is not closed by hand.
    expect(await errorCode(await call('PATCH', '/v1/leads/L007', { status: 'lost' }), 409)).toBe('LEAD_PROPOSAL_OPEN')
    expect(await errorCode(await call('PATCH', '/v1/clients/status', { contactId: 'i-ann', kind: 'individual', isClient: false }), 409)).toBe('CLIENT_PROPOSAL_OPEN')
    expect(await errorCode(await call('POST', '/v1/proposals', { leadId: 'L007' }), 409)).toBe('PROPOSAL_ALREADY_SENT')
  })

  it('gives a person without an open lead one, and a business none', async () => {
    const person = await send({ kind: 'individual', contactId: 'i-bo' })
    expect(person).toMatchObject({ stage: 'proposal_sent', lead: { lcid: 'L008', status: 'proposal' } })
    const business = await send({ kind: 'entity', contactId: 'e-acme' })
    expect(business).toMatchObject({ stage: 'proposal_sent', lead: null })
    expect(one('SELECT client_type, entity_id, display_name FROM client WHERE id = ?', business.clientId)).toEqual({ client_type: 'entity', entity_id: 'e-acme', display_name: 'Acme LLC' })
    expect(await data(await call('POST', `/v1/proposals/${business.clientId}/acceptance`), ProposalData)).toMatchObject({ stage: 'client', lead: null })
  })

  it('refuses a closed lead, a client without a lead, a practice account and people who may not convert a lead', async () => {
    run(`INSERT INTO client (id, client_number, client_type, individual_id, display_name, prospect_status) VALUES ('cl-bo', '601', 'individual', 'i-bo', 'Bo Old', 'proposed')`)
    // An account saved as 'proposed' by the old default is a client, not a proposal.
    expect(await errorCode(await call('POST', '/v1/proposals', { kind: 'individual', contactId: 'i-bo' }), 409)).toBe('PROPOSAL_ALREADY_CLIENT')
    run("UPDATE client SET is_practice = 1 WHERE id = 'cl-bo'")
    expect(await errorCode(await call('POST', '/v1/proposals', { kind: 'individual', contactId: 'i-bo' }), 409)).toBe('PROPOSAL_PRACTICE_ACCOUNT')
    run("UPDATE lead SET status = 'lost' WHERE id = 'lead-ann'")
    expect(await errorCode(await call('POST', '/v1/proposals', { leadId: 'L007' }), 409)).toBe('PROPOSAL_LEAD_CLOSED')
    expect(await errorCode(await call('POST', '/v1/proposals', { kind: 'entity', contactId: 'e-none' }), 404)).toBe('PROPOSAL_CONTACT_NOT_FOUND')
    expect((await call('POST', '/v1/proposals', { leadId: 'L007' }, 'billing', 'u-billing')).status).toBe(403)
  })
})

describe('accepting', () => {
  it('converts the lead into the same account; converting the lead itself does the same', async () => {
    const sent = await send()
    const done = await data(await call('POST', `/v1/proposals/${sent.clientId}/acceptance`), ProposalData)
    expect(done).toMatchObject({ clientId: sent.clientId, stage: 'client', lead: { status: 'won', convertedClientId: sent.clientId } })
    expect(await errorCode(await call('POST', `/v1/proposals/${sent.clientId}/acceptance`), 409)).toBe('PROPOSAL_NOT_OPEN')
    // Both sides say so (API patch 155): the account names the lead, the lead keeps its own notice.
    expect(one("SELECT subject FROM workstream_activity WHERE client_id = ? AND subject LIKE '%converted to a client'", sent.clientId)).toEqual({ subject: 'Proposal accepted: lead L007 converted to a client' })
    expect(one("SELECT subject, client_id, matter_id FROM workstream_activity WHERE lead_id = 'lead-ann'")).toEqual({ subject: 'Proposal accepted', client_id: null, matter_id: null })

    const other = await send({ kind: 'individual', contactId: 'i-bo' })
    const converted = await data(await call('POST', `/v1/leads/${other.lead!.id}/conversion`, {}), LeadConvertedData)
    expect(converted).toMatchObject({ clientId: other.clientId, newAccount: false })
    expect(one('SELECT prospect_status FROM client WHERE id = ?', other.clientId)).toEqual({ prospect_status: 'engaged' })
  })
})

describe('declining', () => {
  it("voids the proposal's own fee invoice, frees its fee, marks the lead Lost and closes the account", async () => {
    const sent = await send()
    invoice(sent.clientId, 'inv-fee', { mode: 'flat_fee_billable' })
    const check = await data(await call('GET', `/v1/proposals/${sent.clientId}`), ProposalCheckData)
    expect(check).toMatchObject({ voids: [{ id: 'inv-fee', balance: 500, reason: null }], keeps: [], unbilledWork: 0, closes: true })
    expect(await errorCode(await call('POST', `/v1/proposals/${sent.clientId}/decline`, { voidInvoiceIds: [] }), 409)).toBe('PROPOSAL_CHANGED')
    expect(one("SELECT status FROM invoice WHERE id = 'inv-fee'")).toEqual({ status: 'sent' })
    const done = await data(await call('POST', `/v1/proposals/${sent.clientId}/decline`, { reason: 'Chose <another> firm', voidInvoiceIds: ['inv-fee'] }), ProposalDeclinedData)
    expect(done).toMatchObject({ stage: 'proposal_declined', closed: true, voidedInvoiceNumbers: ['inv-fee'], lead: { status: 'lost' } })
    expect(one("SELECT status FROM invoice WHERE id = 'inv-fee'")).toEqual({ status: 'void' })
    expect(one("SELECT invoice_id FROM time_entry WHERE id = 'te-inv-fee'")).toEqual({ invoice_id: null })
    expect(one('SELECT status FROM client WHERE id = ?', sent.clientId)).toEqual({ status: 'inactive' })
    expect(one("SELECT note_body FROM workstream_activity WHERE subject = 'Proposal declined'")!.note_body).toContain('Chose &lt;another&gt; firm')
    // The lead keeps the decline in its LeadStream (API patch 155), and the account's own list does not show it twice.
    expect(one("SELECT note_body FROM workstream_activity WHERE lead_id = 'lead-ann' AND subject = 'Proposal declined'")!.note_body).toContain('Chose &lt;another&gt; firm')
    const list = (await (await call('GET', `/v1/workstream?clientId=${sent.clientId}&leadStream=true`)).json()) as { data: { activities: Array<{ title: string }> } }
    expect(list.data.activities.map((row) => row.title).sort()).toEqual(['Proposal declined', 'Proposal sent to lead L007'])
    // A later proposal opens the same account again, with its number.
    expect(await send({ kind: 'individual', contactId: 'i-ann' })).toMatchObject({ clientId: sent.clientId, clientNumber: sent.clientNumber, stage: 'proposal_sent', lead: { lcid: 'L008' } })
  })

  it('never voids invoiced work, a fee with work under it, a paid-on invoice or an older one, and leaves the account open', async () => {
    const sent = await send()
    invoice(sent.clientId, 'inv-hours', { mode: 'hourly_billable' })
    invoice(sent.clientId, 'inv-worked-fee', { mode: 'flat_fee_billable', includedWork: true })
    invoice(sent.clientId, 'inv-part-paid', { mode: 'flat_fee_billable' }, { paid: 100 })
    invoice(sent.clientId, 'inv-older', { mode: 'flat_fee_billable' }, { createdAt: '2026-01-02 08:00:00' })
    const check = await data(await call('GET', `/v1/proposals/${sent.clientId}`), ProposalCheckData)
    expect(check.voids).toEqual([])
    expect(check.keeps.map((row) => [row.id, row.reason]).sort()).toEqual([
      ['inv-hours', 'It bills recorded work.'],
      ['inv-older', 'It is older than the proposal.'],
      ['inv-part-paid', 'It has a payment on it.'],
      ['inv-worked-fee', 'It bills recorded work.'],
    ])
    const done = await data(await call('POST', `/v1/proposals/${sent.clientId}/decline`, { voidInvoiceIds: [] }), ProposalDeclinedData)
    expect(done).toMatchObject({ stage: 'proposal_declined', closed: false, voidedInvoiceNumbers: [] })
    expect(one("SELECT COUNT(*) AS n FROM invoice WHERE status = 'void'")).toEqual({ n: 0 })
    expect(one('SELECT status FROM client WHERE id = ?', sent.clientId)).toEqual({ status: 'active' })
  })

  it('counts work not billed yet as open', async () => {
    const sent = await send()
    const matterId = one('SELECT matter_id FROM matter_party WHERE client_id = ?', sent.clientId)!.matter_id as string
    run(`INSERT INTO time_entry (id, user_id, matter_id, entry_date, hours, rate, amount_inc_tax, billing_mode, billing_status, description) VALUES ('te-1', 'u-staff', ?, '2026-12-24', 1, 300, 300, 'hourly_billable', 'billable', 'Call')`, matterId)
    expect(await data(await call('GET', `/v1/proposals/${sent.clientId}`), ProposalCheckData)).toMatchObject({ unbilledWork: 300, closes: false })
  })

  it('puts a past client back to Past Client, and leaves an active client as they were', async () => {
    run(`INSERT INTO client (id, client_number, client_type, individual_id, display_name, prospect_status, status) VALUES ('cl-bo', '601', 'individual', 'i-bo', 'Bo Old', 'engaged', 'inactive'), ('cl-ann', '602', 'individual', 'i-ann', 'Ann Lead', 'engaged', 'active')`)
    for (const [client, number] of [['cl-bo', '601'], ['cl-ann', '602']]) {
      run(`INSERT INTO matter (id, matter_number, title, practice_area_lookup_id, status_lookup_id, created_by_user_id) VALUES (?, ?, 'Client General Matters', 'lk_practice_area_miscellaneous', 'lk_matter_status_open', 'u-staff')`, `m-${client}`, `${number}.0`)
      run(`INSERT INTO matter_party (id, matter_id, client_id, party_role_lookup_id, is_primary_client) VALUES (?, ?, ?, 'lk_party_role_primary_client', 1)`, `mp-${client}`, `m-${client}`, client!)
    }
    expect(await send({ kind: 'individual', contactId: 'i-bo' })).toMatchObject({ clientId: 'cl-bo', stage: 'proposal_sent', newAccount: true })
    expect(await data(await call('POST', '/v1/proposals/cl-bo/decline', { voidInvoiceIds: [] }), ProposalDeclinedData)).toMatchObject({ stage: 'past', closed: true })

    // Ann is a client: only her new lead is Proposal Sent, and her unpaid invoices are never part of it.
    expect(await send()).toMatchObject({ clientId: 'cl-ann', stage: 'client', newAccount: false, lead: { status: 'proposal' } })
    invoice('cl-ann', 'inv-ann', { mode: 'flat_fee_billable' })
    expect(await data(await call('GET', '/v1/proposals/cl-ann'), ProposalCheckData)).toMatchObject({ voids: [], keeps: [], closes: false })
    expect(await data(await call('POST', '/v1/proposals/cl-ann/decline', { voidInvoiceIds: [] }), ProposalDeclinedData)).toMatchObject({ stage: 'client', closed: false, lead: { status: 'lost' } })
  })
})
