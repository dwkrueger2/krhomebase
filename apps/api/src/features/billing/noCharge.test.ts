// file: apps/api/src/features/billing/noCharge.test.ts
/**
 * No Charge and Pro Bono time (API patch 150; the requester, Dec 23, 2026), against an in-memory copy of the real Schema
 * 9.0. Made-up people and amounts only. Checks, for each reason: it never adds to an entry, invoice, WIP or WorkStream
 * total, also with a rate (or even an amount) saved; its hours and rate survive a save, an edit and being put on an
 * invoice; a rate of 0 takes the standard rate; left out keeps the reason and null takes it off; every refusal; and
 * that ordinary time, Flat Fee Work, covered expenses and 0-hour no-charge entries are unchanged. Then the same from an
 * outside tool, and the kinds its batch read answers.
 *
 * Run: pnpm --dir apps/api exec vitest run src/features/billing/noCharge.test.ts
 */

import type { DatabaseSync } from 'node:sqlite'
import { BillingRecord, ErrorEnvelope, TimeEntryCreateBody, TOOL_ID_HEADER, ToolEntryBatchData, toolTimeEntryProblem, type NoChargeReason } from '@krhomebase/contracts'
import { beforeEach, describe, expect, it } from 'vitest'
import { createApp } from '../../app.ts'
import { clearSessionCache } from '../../platform/sessionClient.ts'
import { createTestD1, SIGNED_IN_HEADERS, signedInEnv } from '../../../test/fakes.ts'
import { entryAmount, noChargeReasonOf } from './rules.ts'

type Json = Record<string, unknown>
const app = createApp()
const OLD = '2026-01-01T00:00:00.000Z'
const TOOL = 'krt_toolAtoolAtoolAtoolA'
const REASONS: ReadonlyArray<[NoChargeReason, string]> = [['No Charge', 'no_charge'], ['Pro Bono', 'pro_bono']]
const base = '/v1/billing/clients/cl-pat'

let env: { db: D1Database; sqlite: DatabaseSync }

beforeEach(() => {
  env = createTestD1({ fullSchema: true })
  const run = (sql: string, ...values: Array<string | number | null>) => env.sqlite.prepare(sql).run(...values)
  for (const id of ['lk_practice_area_miscellaneous', 'lk_matter_status_open', 'lk_party_role_primary_client']) run("INSERT INTO lookup (id, category, value, label) VALUES (?1, 'test', ?1, ?1)", id)
  // The staff member's standard rate is the class tx_attorney_jr: $225.
  run(`INSERT INTO lookup (id, category, value, label, description) VALUES ('lk_kr_billing_rate_classes', 'kr_billing_rate_classes', 'billing_rate_classes', 'Billing Rate Classes', ?1)`, JSON.stringify({ defaults: { 'user-staff': 'tx_attorney_jr' } }))
  run(`INSERT INTO individual (id, first_name, last_name, created_at, updated_at) VALUES ('ind-pat', 'Pat', 'Sample', ?1, ?1), ('ind-staff', 'Sam', 'Staffer', ?1, ?1)`, OLD)
  run(`INSERT INTO user (id, individual_id, email, password_hash, role) VALUES ('user-staff', 'ind-staff', 'sam@example.com', 'x', 'staff')`)
  run(`INSERT INTO employee (id, user_id, staff_code) VALUES ('emp-sam', 'user-staff', 'SS')`)
  run(`INSERT INTO client (id, client_number, client_type, individual_id, display_name, status, created_at, updated_at) VALUES ('cl-pat', '501', 'individual', 'ind-pat', 'Pat Sample', 'active', ?1, ?1)`, OLD)
  run(`INSERT INTO matter (id, matter_number, title, practice_area_lookup_id, status_lookup_id, created_by_user_id, created_at) VALUES ('m-pat-1', '501.1', 'Matter', 'lk_practice_area_miscellaneous', 'lk_matter_status_open', 'user-staff', ?1)`, OLD)
  run(`INSERT INTO matter_party (id, matter_id, client_id, party_role_lookup_id, is_primary_client) VALUES ('mp-1', 'm-pat-1', 'cl-pat', 'lk_party_role_primary_client', 1)`)
  run(
    `INSERT INTO workstream_activity (id, wsid, client_id, matter_id, subgroup, activity_at, subject, note_body, note_format, next_steps_json, assignee_user_id, performed_by_user_id, created_at, updated_at)
     VALUES ('wsa-1', 'PATNOTE', 'cl-pat', 'm-pat-1', 'Notes', ?1, 'Note', 'Note', 'plain', '[]', NULL, 'user-staff', ?1, ?1)`,
    OLD,
  )
  run(
    `INSERT INTO workspace_tool (id, client_id, label, description, icon, menu_order, origin, entry_url, allowed_roles, permitted_users, scopes, status, server_access_enabled, server_ip_allowlist, created_at, updated_at)
     VALUES ('tool-a', ?1, 'Tool', '', 'tool', 100, 'https://tool.example.com', 'https://tool.example.com/', '["super_admin","staff"]', '["sam@example.com"]', '["billing:write"]', 'active', 0, '[]', ?2, ?2)`,
    TOOL, OLD,
  )
})

async function send(method: string, path: string, body?: unknown, tool: string | null = null) {
  clearSessionCache()
  const init: RequestInit = { method, headers: { ...SIGNED_IN_HEADERS, 'content-type': 'application/json', ...(tool ? { [TOOL_ID_HEADER]: tool } : {}) } }
  if (body !== undefined) init.body = JSON.stringify(body)
  return app.request(path, init, signedInEnv('staff', { krhomebase: env.db }, 'user-staff', 'sam@example.com'))
}
const data = async <T,>(res: Response) => ((await res.json()) as { data: T }).data
const refusal = async (res: Response) => {
  const { error } = ErrorEnvelope.parse(await res.json())
  return { code: error.code, field: (error.details as Json | undefined)?.field }
}
const row = <T,>(sql: string, ...values: string[]) => env.sqlite.prepare(sql).get(...values) as T
const record = async () => BillingRecord.parse(await data(await send('GET', base)))
const entryOf = async (id: string) => (await record()).timeEntries.find((item) => item.id === id)
const post = (body: unknown) => send('POST', `${base}/time-entries`, body)
const patch = (id: string, body: unknown) => send('PATCH', `${base}/time-entries/${id}`, body)
const created = async (body: unknown) => {
  const res = await post(body)
  expect(res.status, await res.clone().text()).toBe(201)
  return (await data<{ id: string }>(res)).id
}
const saved = (id: string) => row<Json>('SELECT hours, rate, amount_inc_tax, amount_ex_tax, billing_mode, billing_status, included_in_entry_id FROM time_entry WHERE id = ?1', id)

const entry = (over: Json = {}) => ({
  matterId: 'm-pat-1', date: '03/02/2026', description: 'Call about the signing', activityCategory: 'Client communication', kind: 'Time', hours: 1.5, rate: 200, amount: 300,
  billingStatus: 'Bill Next Invoice', staffId: 'user-staff', ...over,
})
const free = (noChargeReason: NoChargeReason, over: Json = {}) => entry({ noChargeReason, hours: 2.5, rate: 300, amount: 0, ...over })
const fee = () => entry({ kind: 'Flat Fee Service', description: 'Estate plan', hours: 0, rate: 0, amount: 2500 })
const invoice = (entryIds: string[]) => ({ matterId: 'm-pat-1', invoiceDate: '03/05/2026', writeOff: 0, entryIds })

describe.each(REASONS)('%s time', (reason, mode) => {
  it('keeps its hours and rate at 0.00, billed on the next invoice', async () => {
    const id = await created(free(reason))
    expect(saved(id)).toEqual({ hours: 2.5, rate: 300, amount_inc_tax: 0, amount_ex_tax: 0, billing_mode: mode, billing_status: 'billable', included_in_entry_id: null })
    expect(await entryOf(id)).toMatchObject({ kind: 'Time', hours: 2.5, rate: 300, amount: 0, noChargeReason: reason, includedIn: null, billingStatus: 'Bill Next Invoice' })
  })

  it('may wait as Delay Bill or be Not Billable', async () => {
    for (const [billingStatus, stored] of [['Delay Bill', 'held'], ['Not Billable', 'not_billable']] as const) {
      expect(saved(await created(free(reason, { billingStatus })))).toMatchObject({ billing_status: stored, billing_mode: mode, amount_inc_tax: 0 })
    }
  })

  it('reads as 0.00 even when an amount was stored', () => {
    expect(entryAmount({ billing_mode: mode, hours: 3, rate: 250, amount_inc_tax: 750, amount_ex_tax: 750 })).toBe(0)
    expect(entryAmount({ billing_mode: mode, hours: 3, rate: 250, amount_inc_tax: 0, amount_ex_tax: 0 })).toBe(0)
    expect(noChargeReasonOf({ billing_mode: mode, included_in_entry_id: null })).toBe(reason)
  })

  it("fills a rate of 0 with the staff member's standard rate, on a save and on a change", async () => {
    const id = await created(free(reason, { rate: 0 }))
    expect(saved(id)).toMatchObject({ rate: 225, amount_inc_tax: 0 })
    expect((await patch(id, free(reason, { rate: 310 }))).status).toBe(200)
    expect(saved(id)).toMatchObject({ rate: 310 })
    expect((await patch(id, free(reason, { rate: 0 }))).status).toBe(200)
    expect(saved(id)).toMatchObject({ rate: 225, amount_inc_tax: 0 })
  })

  it('keeps the reason when a change leaves it out, and is ordinary time again with null', async () => {
    const id = await created(free(reason))
    const { noChargeReason: _left, ...rest } = free(reason, { hours: 3, description: 'Edited' }) as Json
    expect((await patch(id, rest)).status).toBe(200)
    expect(saved(id)).toMatchObject({ hours: 3, rate: 300, amount_inc_tax: 0, billing_mode: mode })
    // Kept, it still refuses an amount: nobody charges for it by leaving the reason out.
    expect(await refusal(await patch(id, { ...rest, amount: 900 }))).toEqual({ code: 'VALIDATION_NO_CHARGE_AMOUNT', field: 'amount' })
    expect((await patch(id, { ...rest, amount: 900, noChargeReason: null })).status).toBe(200)
    expect(saved(id)).toMatchObject({ hours: 3, rate: 300, amount_inc_tax: 900, billing_mode: 'hourly_billable' })
    expect((await entryOf(id))?.noChargeReason).toBeNull()
  })

  it('gives an ordinary entry the reason, and takes it off when the entry becomes a flat fee', async () => {
    const id = await created(entry())
    expect((await patch(id, free(reason))).status).toBe(200)
    expect(saved(id)).toMatchObject({ billing_mode: mode, amount_inc_tax: 0 })
    expect((await patch(id, fee())).status).toBe(200)
    expect(saved(id)).toMatchObject({ billing_mode: 'flat_fee_billable', amount_inc_tax: 2500 })
  })

  it('refuses an amount, no hours, another kind and a flat fee', async () => {
    const feeId = await created(fee())
    expect(await refusal(await post(free(reason, { amount: 750 })))).toEqual({ code: 'VALIDATION_NO_CHARGE_AMOUNT', field: 'amount' })
    expect(await refusal(await post(free(reason, { hours: 0 })))).toEqual({ code: 'VALIDATION_NO_CHARGE_INVALID', field: 'hours' })
    expect(await refusal(await post(free(reason, { kind: 'Expense Recovery' })))).toEqual({ code: 'VALIDATION_NO_CHARGE_INVALID', field: 'kind' })
    expect(await refusal(await post(free(reason, { kind: 'Flat Fee Service' })))).toEqual({ code: 'VALIDATION_NO_CHARGE_INVALID', field: 'kind' })
    expect(await refusal(await post(free(reason, { includedIn: feeId })))).toEqual({ code: 'VALIDATION_NO_CHARGE_INVALID', field: 'includedIn' })
    expect(row<{ n: number }>('SELECT COUNT(*) AS n FROM time_entry').n).toBe(1)
  })

  it('goes on an invoice with its hours and adds nothing to it, and keeps everything when saved again and when taken off', async () => {
    const paid = await created(entry())
    const id = await created(free(reason))
    const made = await send('POST', `${base}/invoices`, invoice([paid, id]))
    expect(made.status, await made.clone().text()).toBe(201)
    const invoiceId = (await data<{ id: string }>(made)).id
    expect((await record()).invoices.find((item) => item.id === invoiceId)).toMatchObject({ amountDue: 300, entryIds: [paid, id] })
    // The line's own figures agree, and the standard rate is not on it.
    expect(row('SELECT line_type, quantity, unit_rate, total_amount FROM invoice_line_item WHERE time_entry_id = ?1', id)).toEqual({ line_type: 'time', quantity: 2.5, unit_rate: 0, total_amount: 0 })
    expect(row('SELECT amount FROM ledger_entry WHERE invoice_id = ?1', invoiceId)).toEqual({ amount: 300 })
    expect(saved(id)).toMatchObject({ hours: 2.5, rate: 300, amount_inc_tax: 0, billing_mode: mode, billing_status: 'billed' })
    // Saving the draft again changes nothing.
    expect((await send('PATCH', `${base}/invoices/${invoiceId}`, invoice([paid, id]))).status).toBe(200)
    expect((await record()).invoices.find((item) => item.id === invoiceId)).toMatchObject({ amountDue: 300 })
    // Taken off the draft, it is open again as it was.
    expect((await send('PATCH', `${base}/invoices/${invoiceId}`, invoice([paid]))).status).toBe(200)
    expect(saved(id)).toMatchObject({ hours: 2.5, rate: 300, amount_inc_tax: 0, billing_mode: mode, billing_status: 'billable' })
  })

  it('may be the only entry of an invoice, which is then 0.00', async () => {
    const id = await created(free(reason))
    const invoiceId = (await data<{ id: string }>(await send('POST', `${base}/invoices`, invoice([id])))).id
    expect((await record()).invoices.find((item) => item.id === invoiceId)).toMatchObject({ amountDue: 0, entryIds: [id] })
  })

  it('adds its hours and no money to the WIP view and to its WorkStream entry', async () => {
    await created(entry({ wsid: 'PATNOTE' }))
    const id = await created(free(reason, { wsid: 'PATNOTE' }))
    // Even a row holding an amount by mistake adds nothing.
    env.sqlite.prepare('UPDATE time_entry SET amount_inc_tax = 750, amount_ex_tax = 750 WHERE id = ?').run(id)
    const wip = await data<{ groups: Json[] }>(await send('GET', '/v1/billing/wip'))
    expect(wip.groups).toHaveLength(1)
    expect(wip.groups[0]).toMatchObject({ count: 2, hours: 4, amount: 300 })
    const { activity } = await data<{ activity: { timeEntries: Json[] } }>(await send('GET', '/v1/workstream/PATNOTE'))
    expect(activity.timeEntries.map((item) => [item.hours, item.amount]).sort()).toEqual([[1.5, 300], [2.5, 0]])
  })

  it('becomes Flat Fee Work when moved under a fee, and the audit row keeps the reason', async () => {
    const feeId = await created(fee())
    const id = await created(free(reason))
    const moved = await send('POST', `${base}/time-entries/move-under-fee`, { feeId, entryIds: [id] })
    expect(moved.status, await moved.clone().text()).toBe(200)
    expect(await entryOf(id)).toMatchObject({ includedIn: feeId, noChargeReason: null, amount: 0, hours: 2.5, rate: 300 })
    expect(JSON.parse(row<{ new_json: string }>("SELECT new_json FROM audit_log WHERE action = 'MOVE_UNDER_FEE' AND target_id = ?1", id).new_json)).toMatchObject({ previousReason: reason })
  })
})

describe('entries with no reason', () => {
  it('leaves ordinary time, Flat Fee Work and a covered expense as they were', async () => {
    const feeId = await created(fee())
    const time = await created(entry({ noChargeReason: null }))
    const work = await created(entry({ includedIn: feeId, amount: 0 }))
    const cost = await created(entry({ kind: 'Expense Recovery', hours: 1, rate: 45, amount: 0, includedIn: feeId }))
    expect(await entryOf(time)).toMatchObject({ amount: 300, noChargeReason: null })
    // Flat Fee Work is stored as no_charge too; its fee keeps the two apart.
    expect(saved(work)).toMatchObject({ billing_mode: 'no_charge', included_in_entry_id: feeId, billing_status: 'not_billable' })
    expect(await entryOf(work)).toMatchObject({ includedIn: feeId, noChargeReason: null, amount: 0 })
    expect(await entryOf(cost)).toMatchObject({ kind: 'Expense Recovery', includedIn: feeId, noChargeReason: null, amount: 0 })
    expect(await entryOf(feeId)).toMatchObject({ amount: 2500, includedHours: 1.5, includedValue: 300, includedExpenses: 45 })
    expect(await refusal(await send('POST', `${base}/invoices`, invoice([work])))).toMatchObject({ code: 'VALIDATION_INVOICE_ENTRY_INCLUDED' })
  })

  it('still takes a 0-hour no-charge entry', async () => {
    const id = await created(entry({ hours: 0, amount: 0, billingStatus: 'Not Billable' }))
    expect(saved(id)).toMatchObject({ hours: 0, amount_inc_tax: 0, billing_mode: 'hourly_billable', billing_status: 'not_billable' })
  })
})

describe('from an outside tool', () => {
  const tracked = (entryKey: string, over: Json) => ({
    ...entry({ date: '2026-11-02', ...over }),
    tracking: { batchKey: 'batch-key-0000000001', entryKey, rowNumber: 1, rowCount: 9, fileName: 'notes.json', fileSha256: 'a'.repeat(64) },
  })
  const problem = (over: Json) => toolTimeEntryProblem(TimeEntryCreateBody.parse(tracked('row-1', over)))?.field ?? null

  it.each(REASONS)('checks %s time by the same rules', (reason) => {
    const body = { noChargeReason: reason, hours: 2.5, rate: 300, amount: 0 }
    for (const billingStatus of ['Bill Next Invoice', 'Delay Bill', 'Not Billable']) expect(problem({ ...body, billingStatus })).toBeNull()
    expect(problem({ ...body, billingStatus: 'Billed' })).toBe('billingStatus')
    expect(problem({ ...body, amount: 750 })).toBe('amount')
    expect(problem({ ...body, hours: 0 })).toBe('hours')
    expect(problem({ ...body, kind: 'Flat Fee Service' })).toBe('noChargeReason')
    expect(problem({ ...body, kind: 'Expense Recovery' })).toBe('noChargeReason')
    expect(problem({ ...body, billingStatus: 'Not Billable', includedInRef: { entryKey: 'fee-1' } })).toBe('noChargeReason')
  })

  it('still needs hours times rate without a reason, and 0 hours as Delay Bill or Not Billable', () => {
    expect(problem({ hours: 2.5, rate: 300, amount: 0 })).toBe('amount')
    expect(problem({ noChargeReason: null, hours: 2.5, rate: 300, amount: 0 })).toBe('amount')
    expect(problem({ hours: 0, amount: 0, billingStatus: 'Not Billable' })).toBeNull()
    expect(problem({ hours: 0, amount: 0, billingStatus: 'Delay Bill' })).toBeNull()
  })

  it('saves each reason, and the batch read names every kind and reason', async () => {
    const save = async (key: string, over: Json) => {
      const res = await send('POST', `${base}/time-entries`, tracked(key, over), TOOL)
      expect(res.status, await res.clone().text()).toBe(201)
      return data<{ id: string; batchId: string }>(res)
    }
    const courtesy = await save('row-1', { noChargeReason: 'No Charge', hours: 0.4, rate: 0, amount: 0 })
    await save('row-2', { noChargeReason: 'Pro Bono', hours: 5, rate: 300, amount: 0 })
    await save('row-3', { kind: 'Expense Recovery', hours: 2, rate: 8.5, amount: 17 })
    await save('row-4', {})
    await save('row-5', { kind: 'Flat Fee Service', hours: 0, rate: 0, amount: 2500 })
    expect(saved(courtesy.id)).toMatchObject({ hours: 0.4, rate: 225, amount_inc_tax: 0, billing_mode: 'no_charge', billing_status: 'billable' })
    const { entries } = ToolEntryBatchData.parse(await data(await send('GET', `/v1/billing/time-entry-batches/${courtesy.batchId}`, undefined, TOOL)))
    expect(Object.fromEntries(entries.map((item) => [item.entryKey, [item.kind, item.noChargeReason, item.hours, item.amount]]))).toEqual({
      'row-1': ['Time', 'No Charge', 0.4, 0],
      'row-2': ['Time', 'Pro Bono', 5, 0],
      // It was named Time before API patch 150.
      'row-3': ['Expense Recovery', null, 2, 17],
      'row-4': ['Time', null, 1.5, 300],
      'row-5': ['Flat Fee Service', null, 0, 2500],
    })
  })
})
