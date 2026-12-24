// file: apps/api/src/features/billing/flatFeeWork.test.ts
/**
 * Flat Fee Work (docs/26_Flat_Fee_Work_Plan.md, stage A1; the requester, Dec 21, 2026: "I like the concept of marking
 * time under work part of flat fee"), against an in-memory copy of the real Schema 9.0 with migration 169. Made-up
 * people and amounts only. Checks: an included entry is 0.00 whatever its hours and rate, on save and on read, and keeps
 * its rate as value; the fee carries the hours and value of its work; every refusal (no fee, another matter's fee, a
 * fee that is not a flat fee, a flat fee as work, no hours, an amount); the fee is never turned into time, moved or
 * deleted while work is under it; work is never put on an invoice and the fee's invoice total is unchanged; making the
 * work ordinary again; and an outside tool may not send it by id (stage A4: it sends includedInRef).
 *
 * Run: pnpm --dir apps/api exec vitest run src/features/billing/flatFeeWork.test.ts
 */

import type { DatabaseSync } from 'node:sqlite'
import { BillingRecord, ErrorEnvelope, toolTimeEntryProblem, type TimeEntryCreateBody } from '@krhomebase/contracts'
import { beforeEach, describe, expect, it } from 'vitest'
import { createApp } from '../../app.ts'
import { clearSessionCache } from '../../platform/sessionClient.ts'
import { createTestD1, SIGNED_IN_HEADERS, signedInEnv } from '../../../test/fakes.ts'
import { entryAmount } from './rules.ts'

const app = createApp()
const OLD = '2026-01-01T00:00:00.000Z'

function seed(sqlite: DatabaseSync) {
  const run = (sql: string, ...values: Array<string | number | null>) => sqlite.prepare(sql).run(...values)
  for (const id of ['lk_practice_area_miscellaneous', 'lk_matter_status_open', 'lk_party_role_primary_client']) {
    run("INSERT INTO lookup (id, category, value, label) VALUES (?1, 'test', ?1, ?1)", id)
  }
  run(`INSERT INTO individual (id, first_name, last_name, created_at, updated_at) VALUES ('ind-pat', 'Pat', 'Sample', ?1, ?1)`, OLD)
  run(`INSERT INTO individual (id, first_name, last_name, created_at, updated_at) VALUES ('ind-staff', 'Sam', 'Staffer', ?1, ?1)`, OLD)
  run(`INSERT INTO user (id, individual_id, email, password_hash, role) VALUES ('user-staff', 'ind-staff', 'sam@example.com', 'x', 'staff')`)
  run(`INSERT INTO user (id, email, password_hash, role) VALUES ('user-admin', 'admin@example.com', 'x', 'super_admin')`)
  run(`INSERT INTO client (id, client_number, client_type, individual_id, display_name, status, created_at, updated_at) VALUES ('cl-pat', '501', 'individual', 'ind-pat', 'Pat Sample', 'active', ?1, ?1)`, OLD)
  for (const [id, number] of [['m-pat-0', '501.0'], ['m-pat-1', '501.1']] as const) {
    run(`INSERT INTO matter (id, matter_number, title, practice_area_lookup_id, status_lookup_id, created_by_user_id, created_at) VALUES (?1, ?2, 'Matter', 'lk_practice_area_miscellaneous', 'lk_matter_status_open', 'user-admin', ?3)`, id, number, OLD)
    run(`INSERT INTO matter_party (id, matter_id, client_id, party_role_lookup_id, is_primary_client) VALUES (?1, ?2, 'cl-pat', 'lk_party_role_primary_client', 1)`, `mp-${id}`, id)
  }
}

let env: { db: D1Database; sqlite: DatabaseSync }

beforeEach(() => {
  env = createTestD1({ fullSchema: true })
  seed(env.sqlite)
  clearSessionCache()
})

async function send(method: string, path: string, body?: unknown) {
  clearSessionCache()
  const init: RequestInit = { method, headers: { ...SIGNED_IN_HEADERS, 'content-type': 'application/json' } }
  if (body !== undefined) init.body = JSON.stringify(body)
  return app.request(path, init, signedInEnv('staff', { krhomebase: env.db }, 'user-staff'))
}
const data = async <T,>(res: Response) => ((await res.json()) as { data: T }).data
const code = async (res: Response) => ErrorEnvelope.parse(await res.json()).error.code
const row = <T,>(sql: string, ...values: string[]) => env.sqlite.prepare(sql).get(...values) as T
const record = async () => BillingRecord.parse(await data(await send('GET', '/v1/billing/clients/cl-pat')))
const base = '/v1/billing/clients/cl-pat'

const entry = (over: Record<string, unknown> = {}) => ({
  matterId: 'm-pat-0',
  date: '03/02/2026',
  description: 'Drafted the trust',
  activityCategory: 'Drafting',
  kind: 'Time',
  hours: 1.5,
  rate: 200,
  amount: 300,
  billingStatus: 'Bill Next Invoice',
  staffId: 'user-staff',
  ...over,
})
const fee = (over: Record<string, unknown> = {}) => entry({ kind: 'Flat Fee Service', description: 'Estate plan (flat fee)', hours: 0, rate: 0, amount: 2500, ...over })
const work = (feeId: string, over: Record<string, unknown> = {}) => entry({ includedIn: feeId, amount: 0, ...over })
const created = async (body: unknown) => (await data<{ id: string }>(await send('POST', `${base}/time-entries`, body))).id

describe('Flat Fee Work', () => {
  it('saves included time at 0.00 with its hours and rate, and the fee carries the hours and value', async () => {
    const feeId = await created(fee())
    const first = await created(work(feeId, { hours: 2.5, rate: 300 }))
    await created(work(feeId, { hours: 1.25, rate: 120, date: '03/03/2026' }))
    expect(row('SELECT hours, rate, amount_inc_tax, billing_mode, billing_status, included_in_flat_fee, included_in_entry_id FROM time_entry WHERE id = ?1', first)).toEqual({
      hours: 2.5,
      rate: 300,
      amount_inc_tax: 0,
      billing_mode: 'no_charge',
      billing_status: 'not_billable',
      included_in_flat_fee: 1,
      included_in_entry_id: feeId,
    })
    const result = await record()
    expect(result.timeEntries.find((item) => item.id === first)).toMatchObject({ kind: 'Time', amount: 0, hours: 2.5, rate: 300, billingStatus: 'Not Billable', includedIn: feeId, invoiceId: null })
    // 2.5 × 300 + 1.25 × 120 = 750 + 150 = 900.
    expect(result.timeEntries.find((item) => item.id === feeId)).toMatchObject({ amount: 2500, includedHours: 3.75, includedValue: 900, includedIn: null })
    expect(result.timeEntries.find((item) => item.id === first)).not.toHaveProperty('includedHours')
  })

  it('reads a no-charge row as 0.00 even when an amount was stored', () => {
    expect(entryAmount({ billing_mode: 'no_charge', hours: 3, rate: 250, amount_inc_tax: 750, amount_ex_tax: 750 })).toBe(0)
    expect(entryAmount({ billing_mode: 'hourly_billable', hours: 3, rate: 250, amount_inc_tax: 0, amount_ex_tax: 0 })).toBe(750)
  })

  it('refuses work without a proper fee, without hours, or with an amount', async () => {
    const feeId = await created(fee())
    const timeId = await created(entry())
    const otherMatterFee = await created(fee({ matterId: 'm-pat-1' }))
    const refuse = async (body: unknown) => code(await send('POST', `${base}/time-entries`, body))
    expect(await refuse(work('no-such-entry'))).toBe('VALIDATION_INCLUDED_FEE_NOT_FOUND')
    expect(await refuse(work(timeId))).toBe('VALIDATION_INCLUDED_FEE_NOT_FOUND')
    expect(await refuse(work(otherMatterFee))).toBe('VALIDATION_INCLUDED_FEE_NOT_FOUND')
    expect(await refuse(work(feeId, { kind: 'Flat Fee Service' }))).toBe('VALIDATION_INCLUDED_ENTRY_INVALID')
    expect(await refuse(work(feeId, { hours: 0 }))).toBe('VALIDATION_INCLUDED_ENTRY_INVALID')
    expect(await refuse(work(feeId, { amount: 300 }))).toBe('VALIDATION_INCLUDED_ENTRY_AMOUNT')
    expect(row<{ n: number }>("SELECT COUNT(*) AS n FROM time_entry WHERE billing_mode = 'no_charge'").n).toBe(0)
  })

  it('keeps a fee with work a flat fee on its matter, and never deletes it; the work itself may go', async () => {
    const feeId = await created(fee())
    const workId = await created(work(feeId))
    expect(await code(await send('PATCH', `${base}/time-entries/${feeId}`, entry({ hours: 1, rate: 100, amount: 100 })))).toBe('VALIDATION_FEE_HAS_WORK')
    expect(await code(await send('PATCH', `${base}/time-entries/${feeId}`, fee({ matterId: 'm-pat-1' })))).toBe('VALIDATION_FEE_HAS_WORK')
    expect(await code(await send('DELETE', `${base}/time-entries/${feeId}`))).toBe('VALIDATION_FEE_HAS_WORK')
    // Its own fields still change.
    expect((await send('PATCH', `${base}/time-entries/${feeId}`, fee({ amount: 2750 }))).status).toBe(200)
    expect((await send('DELETE', `${base}/time-entries/${workId}`)).status).toBe(200)
    expect((await send('DELETE', `${base}/time-entries/${feeId}`)).status).toBe(200)
  })

  it('never puts work on an invoice, and the fee bills its amount alone', async () => {
    const feeId = await created(fee())
    const workId = await created(work(feeId, { hours: 4, rate: 300 }))
    const invoice = (entryIds: string[]) => send('POST', `${base}/invoices`, { matterId: 'm-pat-0', invoiceDate: '03/05/2026', writeOff: 0, entryIds })
    expect(await code(await invoice([feeId, workId]))).toBe('VALIDATION_INVOICE_ENTRY_INCLUDED')
    const { id } = await data<{ id: string }>(await invoice([feeId]))
    expect((await record()).invoices.find((item) => item.id === id)).toMatchObject({ amountDue: 2500, entryIds: [feeId] })
    // Work may still be added once the fee is billed.
    expect((await send('POST', `${base}/time-entries`, work(feeId, { date: '03/06/2026' }))).status).toBe(201)
  })

  it('keeps the fee on a change that leaves includedIn out, and makes the work ordinary with null', async () => {
    const feeId = await created(fee())
    const workId = await created(work(feeId))
    const { includedIn: _left, ...withoutFee } = work(feeId, { hours: 2 }) as Record<string, unknown>
    expect((await send('PATCH', `${base}/time-entries/${workId}`, withoutFee)).status).toBe(200)
    expect(row('SELECT included_in_entry_id, hours FROM time_entry WHERE id = ?1', workId)).toEqual({ included_in_entry_id: feeId, hours: 2 })
    expect((await send('PATCH', `${base}/time-entries/${workId}`, entry({ includedIn: null, hours: 2, amount: 400 }))).status).toBe(200)
    expect(row('SELECT included_in_entry_id, included_in_flat_fee, billing_mode, amount_inc_tax FROM time_entry WHERE id = ?1', workId)).toEqual({
      included_in_entry_id: null,
      included_in_flat_fee: 0,
      billing_mode: 'hourly_billable',
      amount_inc_tax: 400,
    })
  })

  it('writes an audit row naming the fee', async () => {
    const feeId = await created(fee())
    const workId = await created(work(feeId))
    const audit = row<{ new_json: string }>("SELECT new_json FROM audit_log WHERE resource = 'billing' AND action = 'CREATE' AND target_id = ?1", workId)
    expect(JSON.parse(audit.new_json)).toMatchObject({ includedInEntryId: feeId, amount: 0, billingMode: 'no_charge' })
  })

  it('is refused to an outside tool by id: a tool sends includedInRef (stage A4, toolEntries.test.ts)', () => {
    const tracking = { batchKey: 'b1', entryKey: 'e1', rowNumber: 1, rowCount: 1, fileName: 'notes.json', fileSha256: 'a'.repeat(64) }
    const body = { ...work('fee-1'), tracking } as unknown as TimeEntryCreateBody
    expect(toolTimeEntryProblem(body)?.field).toBe('includedIn')
  })
})

describe('What the client sees of Flat Fee Work (stage A2, migration 170)', () => {
  const matterView = () => row<{ included_work_view: string | null }>('SELECT included_work_view FROM matter WHERE id = ?1', 'm-pat-0').included_work_view
  const invoiceView = (id: string) => row<{ included_work_view: string | null }>('SELECT included_work_view FROM invoice WHERE id = ?1', id).included_work_view
  const newInvoice = (entryIds: string[], over: Record<string, unknown> = {}) => send('POST', `${base}/invoices`, { matterId: 'm-pat-0', invoiceDate: '03/05/2026', writeOff: 0, entryIds, ...over })

  it("saves the matter's choice, reads it on the record, and stores hidden as nothing", async () => {
    expect((await record()).matters.find((matter) => matter.id === 'm-pat-0')?.includedWorkView).toBe('hidden')
    expect((await send('PATCH', '/v1/matters/m-pat-0', { title: 'Matter', includedWorkView: 'detail' })).status).toBe(200)
    expect(matterView()).toBe('detail')
    expect((await record()).matters.find((matter) => matter.id === 'm-pat-0')?.includedWorkView).toBe('detail')
    // Left out: unchanged.
    expect((await send('PATCH', '/v1/matters/m-pat-0', { title: 'Matter renamed' })).status).toBe(200)
    expect(matterView()).toBe('detail')
    expect((await send('PATCH', '/v1/matters/m-pat-0', { title: 'Matter renamed', includedWorkView: 'hidden' })).status).toBe(200)
    expect(matterView()).toBeNull()
  })

  it("saves an invoice's own choice, keeps it when left out, and null follows the matter", async () => {
    const feeId = await created(fee())
    await created(work(feeId, { hours: 4, rate: 300 }))
    const { id } = await data<{ id: string }>(await newInvoice([feeId], { includedWorkView: 'total' }))
    expect(invoiceView(id)).toBe('total')
    expect((await record()).invoices.find((item) => item.id === id)?.includedWorkView).toBe('total')
    const save = (over: Record<string, unknown> = {}) => send('PATCH', `${base}/invoices/${id}`, { matterId: 'm-pat-0', invoiceDate: '03/05/2026', writeOff: 0, entryIds: [feeId], ...over })
    expect((await save()).status).toBe(200)
    expect(invoiceView(id)).toBe('total')
    expect((await save({ includedWorkView: null })).status).toBe(200)
    expect(invoiceView(id)).toBeNull()
    expect((await record()).invoices.find((item) => item.id === id)?.includedWorkView).toBeNull()
  })

  it('never changes the invoice total, whatever is chosen', async () => {
    const feeId = await created(fee())
    await created(work(feeId, { hours: 4, rate: 300 }))
    const { id: plainId } = await data<{ id: string }>(await newInvoice([feeId]))
    const plain = (await record()).invoices.find((item) => item.id === plainId)!
    expect(plain).toMatchObject({ amountDue: 2500, entryIds: [feeId] })
    for (const view of ['hidden', 'total', 'detail'] as const) {
      // Each view on its own fee of the same amount, with the same work under it.
      const otherFee = await created(fee())
      await created(work(otherFee, { hours: 4, rate: 300 }))
      const { id } = await data<{ id: string }>(await newInvoice([otherFee], { includedWorkView: view }))
      expect((await record()).invoices.find((item) => item.id === id)).toMatchObject({ amountDue: plain.amountDue, entryIds: [otherFee] })
    }
  })
})

describe('Work left off one invoice (stage A7, migration 174)', () => {
  const omittedOf = (id: string) => row<{ included_work_omitted_json: string | null }>('SELECT included_work_omitted_json FROM invoice WHERE id = ?1', id).included_work_omitted_json
  const newInvoice = (entryIds: string[], over: Record<string, unknown> = {}) => send('POST', `${base}/invoices`, { matterId: 'm-pat-0', invoiceDate: '03/05/2026', writeOff: 0, entryIds, ...over })

  it('saves the list once and sorted, keeps it when left out, empties it with [], and changes no work or total', async () => {
    const feeId = await created(fee())
    const a = await created(work(feeId, { hours: 2, rate: 300 }))
    const b = await created(work(feeId, { hours: 1, rate: 300 }))
    const { id } = await data<{ id: string }>(await newInvoice([feeId], { includedWorkView: 'detail', includedWorkOmitted: [b, a, b] }))
    expect(JSON.parse(omittedOf(id)!)).toEqual([a, b].sort())
    const read = (await record()).invoices.find((item) => item.id === id)!
    expect(read).toMatchObject({ amountDue: 2500, entryIds: [feeId], includedWorkOmitted: [a, b].sort() })
    const save = (over: Record<string, unknown> = {}) => send('PATCH', `${base}/invoices/${id}`, { matterId: 'm-pat-0', invoiceDate: '03/05/2026', writeOff: 0, entryIds: [feeId], ...over })
    expect((await save()).status).toBe(200)
    expect(JSON.parse(omittedOf(id)!)).toEqual([a, b].sort())
    expect((await save({ includedWorkOmitted: [a] })).status).toBe(200)
    expect(JSON.parse(omittedOf(id)!)).toEqual([a])
    expect((await save({ includedWorkOmitted: [] })).status).toBe(200)
    expect(omittedOf(id)).toBeNull()
    expect((await record()).invoices.find((item) => item.id === id)!.includedWorkOmitted).toBeUndefined()
    // The work itself is untouched: still under its fee, never on the invoice.
    expect(row<Record<string, unknown>>('SELECT included_in_entry_id, invoice_id FROM time_entry WHERE id = ?1', a)).toEqual({ included_in_entry_id: feeId, invoice_id: null })
  })

  it('refuses an id that is not Flat Fee Work of the matter', async () => {
    const feeId = await created(fee())
    const hourly = await created(entry({ hours: 1, rate: 300, amount: 300 }))
    const refused = await send('POST', `${base}/invoices`, { matterId: 'm-pat-0', invoiceDate: '03/05/2026', writeOff: 0, entryIds: [feeId], includedWorkOmitted: [hourly] })
    expect(await code(refused)).toBe('VALIDATION_INCLUDED_WORK_UNKNOWN')
    expect(await code(await newInvoice([feeId], { includedWorkOmitted: ['te_missing'] }))).toBe('VALIDATION_INCLUDED_WORK_UNKNOWN')
  })
})

// API patch 144 (the requester, Dec 22, 2026): Expense Recovery, quantity x unit cost, its own kind and invoice line.
describe('Expense Recovery (migration 171)', () => {
  const expense = (over: Record<string, unknown> = {}) => entry({ kind: 'Expense Recovery', description: 'Certified mail', activityCategory: 'Postage', hours: 3, rate: 12.5, amount: 37.5, ...over })
  it('saves and reads its kind, quantity, unit cost and amount', async () => {
    const id = await created(expense())
    expect(row<{ entry_kind: string; billing_mode: string }>('SELECT entry_kind, billing_mode FROM time_entry WHERE id = ?', id)).toEqual({ entry_kind: 'expense_recovery', billing_mode: 'hourly_billable' })
    expect((await record()).timeEntries.find((item) => item.id === id)).toMatchObject({ kind: 'Expense Recovery', hours: 3, rate: 12.5, amount: 37.5 })
  })
  it('bills as an expense_recovery line, and becomes time again when changed', async () => {
    const id = await created(expense())
    const { id: invoiceId } = await data<{ id: string }>(await send('POST', `${base}/invoices`, { matterId: 'm-pat-0', invoiceDate: '03/05/2026', writeOff: 0, entryIds: [id] }))
    expect(row<{ line_type: string; total_amount: number }>('SELECT line_type, total_amount FROM invoice_line_item WHERE invoice_id = ?', invoiceId)).toEqual({ line_type: 'expense_recovery', total_amount: 37.5 })
    const other = await created(expense())
    expect((await send('PATCH', `${base}/time-entries/${other}`, entry({ hours: 1, rate: 200, amount: 200 }))).status).toBe(200)
    expect(row<{ entry_kind: string }>('SELECT entry_kind FROM time_entry WHERE id = ?', other).entry_kind).toBe('service')
  })
  // Docs/26 stage A6 (API patch 146): a tool may send one; its amount must be quantity x unit cost.
  it('is open to an outside tool from stage A6, checked as quantity x unit cost', () => {
    const tracking = { batchKey: 'b1', entryKey: 'e1', rowNumber: 1, rowCount: 1, fileName: 'notes.json', fileSha256: 'a'.repeat(64) }
    const problem = (over: Record<string, unknown> = {}) => toolTimeEntryProblem({ ...expense({ billingStatus: 'Bill Next Invoice', ...over }), tracking } as unknown as TimeEntryCreateBody)
    expect(problem()).toBeNull()
    expect(problem({ amount: 40 })?.field).toBe('amount')
    expect(problem({ hours: 0, amount: 0 })?.field).toBe('hours')
    expect(problem({ rate: 0, amount: 0 })?.field).toBe('rate')
  })
})

// Docs/26 stage A5 (API patch 146; the requester, Dec 23, 2026: "use your recommendation to Use Expense Recovery"): an
// expense covered by a flat fee is an Expense Recovery with includedIn, 0.00, its quantity and unit cost kept as cost.
describe('Expenses included in a flat fee (stage A5)', () => {
  const included = (feeId: string, over: Record<string, unknown> = {}) =>
    entry({ kind: 'Expense Recovery', description: 'Recording fee', activityCategory: 'Filing fees', hours: 1, rate: 45, amount: 0, billingStatus: 'Not Billable', includedIn: feeId, ...over })

  it('saves it at 0.00 under its fee, keeps its cost, and counts it as a cost, not hours', async () => {
    const feeId = await created(fee())
    const id = await created(included(feeId, { hours: 2 }))
    await created(entry({ includedIn: feeId, hours: 1.5, amount: 0, billingStatus: 'Not Billable' }))
    expect(row<Record<string, unknown>>('SELECT entry_kind, billing_mode, billing_status, amount_ex_tax, rate, included_in_entry_id FROM time_entry WHERE id = ?', id)).toEqual({
      entry_kind: 'expense_recovery', billing_mode: 'no_charge', billing_status: 'not_billable', amount_ex_tax: 0, rate: 45, included_in_entry_id: feeId,
    })
    const entries = (await record()).timeEntries
    expect(entries.find((item) => item.id === id)).toMatchObject({ kind: 'Expense Recovery', includedIn: feeId, amount: 0, hours: 2, rate: 45 })
    expect(entries.find((item) => item.id === feeId)).toMatchObject({ includedHours: 1.5, includedExpenses: 90 })
  })

  it('refuses an amount, no quantity, or a fee that is not a flat fee of the matter', async () => {
    const feeId = await created(fee())
    expect(await code(await send('POST', `${base}/time-entries`, included(feeId, { amount: 45 })))).toBe('VALIDATION_INCLUDED_ENTRY_AMOUNT')
    expect(await code(await send('POST', `${base}/time-entries`, included(feeId, { hours: 0 })))).toBe('VALIDATION_INCLUDED_ENTRY_INVALID')
    const billed = await created(entry({ kind: 'Expense Recovery', activityCategory: 'Postage', hours: 1, rate: 10, amount: 10 }))
    expect(await code(await send('POST', `${base}/time-entries`, included(billed)))).toBe('VALIDATION_INCLUDED_FEE_NOT_FOUND')
    expect(await code(await send('POST', `${base}/time-entries`, included(feeId, { matterId: 'm-pat-1' })))).toBe('VALIDATION_INCLUDED_FEE_NOT_FOUND')
  })

  it('keeps its fee on a change that leaves includedIn out, and is billed again with null', async () => {
    const feeId = await created(fee())
    const id = await created(included(feeId))
    const { includedIn: _left, ...withoutFee } = included(feeId, { description: 'Recording fee (county)' }) as Record<string, unknown>
    expect((await send('PATCH', `${base}/time-entries/${id}`, withoutFee)).status).toBe(200)
    expect(row<{ included_in_entry_id: string | null }>('SELECT included_in_entry_id FROM time_entry WHERE id = ?', id).included_in_entry_id).toBe(feeId)
    expect((await send('PATCH', `${base}/time-entries/${id}`, included(feeId, { includedIn: null, amount: 45, billingStatus: 'Bill Next Invoice' }))).status).toBe(200)
    expect(row<Record<string, unknown>>('SELECT included_in_entry_id, entry_kind, amount_ex_tax FROM time_entry WHERE id = ?', id)).toEqual({ included_in_entry_id: null, entry_kind: 'expense_recovery', amount_ex_tax: 45 })
  })

  it('is never put on an invoice', async () => {
    const feeId = await created(fee())
    const id = await created(included(feeId))
    expect(await code(await send('POST', `${base}/invoices`, { matterId: 'm-pat-0', invoiceDate: '03/05/2026', writeOff: 0, entryIds: [id] }))).toBe('VALIDATION_INVOICE_ENTRY_INCLUDED')
  })
})

describe('Move under a fee (stage A3)', () => {
  const move = (feeId: string, entryIds: string[]) => send('POST', `${base}/time-entries/move-under-fee`, { feeId, entryIds })
  // Entries recorded the interim way (docs/26 section 3): Time at rate 0, Not Billable, the fee named in the words.
  const interim = (over: Record<string, unknown> = {}) => entry({ description: '[Flat fee: Estate plan] Drafted the trust.', rate: 0, amount: 0, billingStatus: 'Not Billable', ...over })
  const rates = () =>
    env.sqlite
      .prepare(`INSERT INTO lookup (id, category, value, label, description) VALUES ('lk_kr_billing_rate_classes', 'kr_billing_rate_classes', 'billing_rate_classes', 'Billing Rate Classes', ?1)`)
      .run(JSON.stringify({ defaults: { 'user-staff': 'tx_attorney_jr' } }))

  it('makes interim entries Flat Fee Work: 0.00, the standard rate as value, the tag taken off, one audit row each', async () => {
    rates()
    const feeId = await created(fee())
    const first = await created(interim())
    const second = await created(interim({ hours: 0.5, rate: 150, amount: 0, description: 'Called the client' }))
    const res = await move(feeId, [first, second])
    expect(res.status).toBe(200)
    expect(await data(res)).toEqual({ feeId, moved: 2, rateFilled: 1 })
    const entries = (await record()).timeEntries
    expect(entries.find((item) => item.id === first)).toMatchObject({ includedIn: feeId, amount: 0, rate: 225, description: 'Drafted the trust.', billingStatus: 'Not Billable' })
    expect(entries.find((item) => item.id === second)).toMatchObject({ includedIn: feeId, rate: 150 })
    expect(entries.find((item) => item.id === feeId)).toMatchObject({ includedHours: 2, includedValue: 412.5 })
    const audit = env.sqlite.prepare(`SELECT COUNT(*) AS n FROM audit_log WHERE action = 'MOVE_UNDER_FEE'`).get() as { n: number }
    expect(audit.n).toBe(2)
  })

  it('refuses the whole move for one entry that may not move, and moves nothing', async () => {
    const feeId = await created(fee())
    const good = await created(interim())
    const otherMatter = await created(interim({ matterId: 'm-pat-1' }))
    const noHours = await created(interim({ hours: 0 }))
    const otherFee = await created(fee({ description: 'Second fee' }))
    for (const bad of [otherMatter, noHours, otherFee, 'time_missing']) {
      expect(await code(await move(feeId, [good, bad]))).toBe('VALIDATION_MOVE_ENTRY_INVALID')
    }
    expect((await record()).timeEntries.find((item) => item.id === good)?.includedIn ?? null).toBeNull()
    expect(await code(await move(good, [noHours]))).toBe('VALIDATION_INCLUDED_FEE_NOT_FOUND')
  })

  it('refuses an entry on an invoice, and an entry already under that fee; moves work from one fee to another', async () => {
    const feeId = await created(fee())
    const billed = await created(entry())
    expect((await send('POST', `${base}/invoices`, { matterId: 'm-pat-0', invoiceDate: '03/05/2026', writeOff: 0, entryIds: [billed] })).status).toBe(201)
    expect(await code(await move(feeId, [billed]))).toBe('VALIDATION_MOVE_ENTRY_INVALID')
    const workId = await created(work(feeId))
    expect(await code(await move(feeId, [workId]))).toBe('VALIDATION_MOVE_ENTRY_INVALID')
    const second = await created(fee({ description: 'Second fee' }))
    expect((await move(second, [workId])).status).toBe(200)
    expect((await record()).timeEntries.find((item) => item.id === workId)?.includedIn).toBe(second)
  })
})

describe('Remove from a flat fee (API patch 152)', () => {
  const remove = (entryIds: string[], over: Record<string, unknown> = {}) => send('POST', `${base}/time-entries/remove-from-fee`, { entryIds, as: 'Time', billingStatus: 'Delay Bill', ...over })
  const saved = (id: string) => row('SELECT hours, rate, amount_inc_tax, amount_ex_tax, billing_mode, billing_status, fee_arrangement, included_in_flat_fee, included_in_entry_id FROM time_entry WHERE id = ?1', id)

  it('makes work Time again at its hours x its saved rate, with the status chosen and one audit row each', async () => {
    const feeId = await created(fee())
    const first = await created(work(feeId, { hours: 2.5, rate: 300 }))
    const second = await created(work(feeId, { hours: 1, rate: 120 }))
    expect(await data(await remove([first, second, first]))).toEqual({ removed: 2, amount: 870, rateFilled: 0 })
    expect(saved(first)).toEqual({ hours: 2.5, rate: 300, amount_inc_tax: 750, amount_ex_tax: 750, billing_mode: 'hourly_billable', billing_status: 'held', fee_arrangement: 'hourly', included_in_flat_fee: 0, included_in_entry_id: null })
    expect(row<{ n: number }>("SELECT COUNT(*) AS n FROM audit_log WHERE action = 'REMOVE_FROM_FEE'").n).toBe(2)
    const result = await record()
    expect(result.timeEntries.find((item) => item.id === first)).toMatchObject({ kind: 'Time', amount: 750, billingStatus: 'Delay Bill', includedIn: null })
    expect(result.timeEntries.find((item) => item.id === feeId)?.includedHours ?? 0).toBe(0)
  })

  it('makes work Pro Bono or No Charge at 0.00, its rate kept', async () => {
    const feeId = await created(fee())
    for (const [as, mode] of [['Pro Bono', 'pro_bono'], ['No Charge', 'no_charge']] as const) {
      const id = await created(work(feeId, { hours: 2, rate: 300 }))
      expect(await data(await remove([id], { as, billingStatus: 'Bill Next Invoice' }))).toEqual({ removed: 1, amount: 0, rateFilled: 0 })
      expect(saved(id)).toMatchObject({ hours: 2, rate: 300, amount_inc_tax: 0, billing_mode: mode, included_in_entry_id: null })
      expect((await record()).timeEntries.find((item) => item.id === id)).toMatchObject({ noChargeReason: as, amount: 0 })
    }
  })

  it('refuses the whole change for an entry that is not Flat Fee Work, is billed, or is not there', async () => {
    const feeId = await created(fee())
    const workId = await created(work(feeId))
    const timeId = await created(entry())
    const billed = await created(work(feeId))
    env.sqlite.prepare("UPDATE time_entry SET is_billed = 1 WHERE id = ?1").run(billed)
    for (const other of [timeId, feeId, billed, 'no-such-entry']) expect(await code(await remove([workId, other]))).toBe('VALIDATION_MOVE_ENTRY_INVALID')
    expect(saved(workId)).toMatchObject({ included_in_entry_id: feeId, amount_inc_tax: 0 })
    // The status must be chosen, and never Billed.
    expect((await remove([workId], { billingStatus: undefined })).status).toBeGreaterThanOrEqual(400)
    expect((await remove([workId], { billingStatus: 'Billed' })).status).toBeGreaterThanOrEqual(400)
  })

  it("refuses another client's work", async () => {
    const feeId = await created(fee())
    const workId = await created(work(feeId))
    env.sqlite.prepare(`INSERT INTO client (id, client_number, client_type, individual_id, display_name, status, created_at, updated_at) VALUES ('cl-other', '502', 'individual', 'ind-staff', 'Other', 'active', ?1, ?1)`).run(OLD)
    expect(await code(await send('POST', '/v1/billing/clients/cl-other/time-entries/remove-from-fee', { entryIds: [workId], as: 'Time', billingStatus: 'Delay Bill' }))).toBe('VALIDATION_MOVE_ENTRY_INVALID')
  })
})
