// file: apps/api/src/features/billing/toolEntries.test.ts
/**
 * Time entries written by outside tools (contracts `toolBilling.ts`; the requester, Dec 3, 2026), against an in-memory
 * copy of the real Schema 9.0. Made-up people, tools and amounts only. Checks: the entry is tracked; the same keys never
 * save twice, also when two calls meet; every refusal; nothing about the file is kept but its name and fingerprint; a
 * tool deletes only its own unbilled entries; the history counts; which billing routes stay closed to tools; and that a
 * person's save is unchanged. Stage A4 of docs/26 (API patch 145): Flat Fee Work naming its fee by BCID or by the entry
 * key of a fee earlier in the batch, the standard rate filled in, and the refusals.
 *
 * Run: pnpm --dir apps/api exec vitest run src/features/billing/toolEntries.test.ts
 */

import type { DatabaseSync } from 'node:sqlite'
import { TOOL_ID_HEADER, TimeEntryCreateBody, toolTimeEntryProblem } from '@krhomebase/contracts'
import { beforeEach, describe, expect, it } from 'vitest'
import { createApp } from '../../app.ts'
import { routeRegistry } from '../../platform/defineRoute.ts'
import { clearSessionCache } from '../../platform/sessionClient.ts'
import { createTestD1, SIGNED_IN_HEADERS, signedInEnv } from '../../../test/fakes.ts'
import { createBillingQueries } from './queries.ts'
import { createTimeEntry } from './rules.ts'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = Record<string, any>
const app = createApp()
const OLD = '2026-01-01T00:00:00.000Z'
const TOOL_A = 'krt_toolAtoolAtoolAtoolA'
const TOOL_B = 'krt_toolBtoolBtoolBtoolB'
const SHA = 'a'.repeat(64)
const BATCH = 'batch-key-0000000001'

let env: { db: D1Database; sqlite: DatabaseSync }

beforeEach(() => {
  env = createTestD1({ fullSchema: true })
  clearSessionCache()
  const run = (sql: string, ...values: Array<string | number | null>) => env.sqlite.prepare(sql).run(...values)
  for (const id of ['lk_practice_area_miscellaneous', 'lk_matter_status_open', 'lk_party_role_primary_client']) run("INSERT INTO lookup (id, category, value, label) VALUES (?1, 'test', ?1, ?1)", id)
  run(`INSERT INTO individual (id, first_name, last_name, created_at, updated_at) VALUES ('ind-pat', 'Pat', 'Sample', ?1, ?1), ('ind-lee', 'Lee', 'Other', ?1, ?1), ('ind-staff', 'Sam', 'Staffer', ?1, ?1)`, OLD)
  run(`INSERT INTO user (id, individual_id, email, password_hash, role) VALUES ('user-staff', 'ind-staff', 'sam@example.com', 'x', 'staff')`)
  run(`INSERT INTO user (id, email, password_hash, role, is_active, account_status) VALUES ('user-gone', 'gone@example.com', 'x', 'staff', 0, 'deactivated')`)
  run(`INSERT INTO employee (id, user_id, staff_code) VALUES ('emp-sam', 'user-staff', 'SS')`)
  for (const [id, number, person, name] of [['cl-pat', '501', 'ind-pat', 'Pat Sample'], ['cl-lee', '502', 'ind-lee', 'Lee Other']] as const) {
    run(`INSERT INTO client (id, client_number, client_type, individual_id, display_name, status, created_at, updated_at) VALUES (?1, ?2, 'individual', ?3, ?4, 'active', ?5, ?5)`, id, number, person, name, OLD)
  }
  for (const [id, number, client] of [['m-pat-1', '501.1', 'cl-pat'], ['m-lee-0', '502.0', 'cl-lee']] as const) {
    run(`INSERT INTO matter (id, matter_number, title, practice_area_lookup_id, status_lookup_id, created_by_user_id, created_at) VALUES (?1, ?2, 'Matter', 'lk_practice_area_miscellaneous', 'lk_matter_status_open', 'user-staff', ?3)`, id, number, OLD)
    run(`INSERT INTO matter_party (id, matter_id, client_id, party_role_lookup_id, is_primary_client) VALUES (?1, ?2, ?3, 'lk_party_role_primary_client', 1)`, `mp-${id}`, id, client)
  }
  for (const [id, clientId, scopes] of [['tool-a', TOOL_A, '["billing:write"]'], ['tool-b', TOOL_B, '["billing:write"]'], ['tool-r', 'krt_readreadreadreadread', '["billing:read"]']] as const) {
    run(
      `INSERT INTO workspace_tool (id, client_id, label, description, icon, menu_order, origin, entry_url, allowed_roles, permitted_users, scopes, status, server_access_enabled, server_ip_allowlist, created_at, updated_at)
       VALUES (?1, ?2, 'Tool', '', 'tool', 100, 'https://tool.example.com', 'https://tool.example.com/', '["super_admin","staff"]', '["sam@example.com"]', ?3, 'active', 0, '[]', ?4, ?4)`,
      id, clientId, scopes, OLD,
    )
  }
})

async function send(method: string, path: string, body?: unknown, tool: string | null = TOOL_A, role = 'staff') {
  clearSessionCache()
  const init: RequestInit = { method, headers: { ...SIGNED_IN_HEADERS, 'content-type': 'application/json', ...(tool ? { [TOOL_ID_HEADER]: tool } : {}) } }
  if (body !== undefined) init.body = JSON.stringify(body)
  const res = await app.request(path, init, signedInEnv(role, { krhomebase: env.db }, 'user-staff', 'sam@example.com'))
  return { status: res.status, body: (await res.json()) as Json }
}

const entry = (over: Json = {}, tracking: Json | null = {}) => ({
  matterId: 'm-pat-1', date: '2026-11-02', description: 'Drafted the will', activityCategory: 'Drafting', kind: 'Time', hours: 1.5, rate: 200, amount: 300,
  billingStatus: 'Delay Bill', staffId: 'user-staff',
  ...(tracking ? { tracking: { batchKey: BATCH, entryKey: 'row-1', rowNumber: 1, rowCount: 2, fileName: 'harris.json', fileSha256: SHA, ...tracking } } : {}),
  ...over,
})
const ROUTE = '/v1/billing/clients/cl-pat/time-entries'
const count = (sql: string) => (env.sqlite.prepare(sql).get() as { n: number }).n
const entries = () => count('SELECT COUNT(*) AS n FROM time_entry')

describe('saving an entry', () => {
  it('saves it with its tracking, not billed and on no invoice, and keeps only the file name and fingerprint', async () => {
    const res = await send('POST', ROUTE, entry())
    expect(res.status, JSON.stringify(res.body)).toBe(201)
    expect(res.body.data).toMatchObject({ created: true, id: expect.stringMatching(/^time_t[a-f0-9]{32}$/), bcid: expect.stringMatching(/^[A-Z0-9]{7}$/), batchId: expect.stringMatching(/^ibt_/) })
    expect(env.sqlite.prepare('SELECT source_system, source_record_id, source_row_number, billing_status, is_billed, invoice_id FROM time_entry').get()).toEqual({
      source_system: `tool:${TOOL_A}`, source_record_id: `${BATCH}/row-1`, source_row_number: 1, billing_status: 'held', is_billed: 0, invoice_id: null,
    })
    const batch = env.sqlite.prepare('SELECT source_file_name, file_sha256, row_count, notes FROM import_batch').get() as Json
    expect(batch).toMatchObject({ source_file_name: 'harris.json', file_sha256: SHA, row_count: 2 })
    expect(JSON.parse(batch.notes)).toEqual({ clientId: 'cl-pat', batchKey: BATCH, saved: 1, deleted: 0 })
    // The entry is audited like any other, with its tool; the file is nowhere.
    const audit = env.sqlite.prepare("SELECT new_json FROM audit_log WHERE target_table = 'time_entry'").get() as Json
    expect(JSON.parse(audit.new_json)).toMatchObject({ tool: TOOL_A, hours: 1.5 })
    expect(audit.new_json).not.toContain('harris.json')
  })

  it('answers the entry already saved when the same keys are sent again, even after it was edited', async () => {
    const first = await send('POST', ROUTE, entry())
    env.sqlite.prepare("UPDATE time_entry SET description = 'Edited in Billing'").run()
    const again = await send('POST', ROUTE, entry())
    expect(again.status).toBe(201)
    expect(again.body.data).toEqual({ ...first.body.data, created: false })
    expect(entries()).toBe(1)
    expect(JSON.parse((env.sqlite.prepare('SELECT notes FROM import_batch').get() as Json).notes).saved).toBe(1)
  })

  it('saves once when two calls with the same keys meet', async () => {
    const queries = createBillingQueries(env.db)
    const actor = { userId: 'user-staff', email: 'sam@example.com', role: 'staff', requestId: 'r' }
    const tool = { toolId: 'tool-a', clientId: TOOL_A }
    const body = TimeEntryCreateBody.parse(entry())
    // Both calls look before either writes: the second one meets the first one's id.
    let blind = 2
    const racing = { ...queries, timeEntryById: async (id: string) => (blind-- > 0 ? null : queries.timeEntryById(id)) }
    const results = [await createTimeEntry(racing, 'cl-pat', body, actor, tool), await createTimeEntry(racing, 'cl-pat', body, actor, tool)]
    expect(results.map((row) => row.created)).toEqual([true, false])
    expect(results[0]!.id).toBe(results[1]!.id)
    expect(entries()).toBe(1)
  })

  it('keeps two tools apart that use the same keys', async () => {
    const a = await send('POST', ROUTE, entry())
    const b = await send('POST', ROUTE, entry(), TOOL_B)
    expect(a.body.data.id).not.toBe(b.body.data.id)
    expect(entries()).toBe(2)
  })

  it('saves a no-charge call at 0 hours, only as Delay Bill or Not Billable and only for 0', async () => {
    const free = { hours: 0, amount: 0, description: 'Outgoing call, 0:32, no charge' }
    const saved = await send('POST', ROUTE, entry({ ...free, billingStatus: 'Not Billable' }, { entryKey: 'free' }))
    expect(saved.status, JSON.stringify(saved.body)).toBe(201)
    expect(env.sqlite.prepare('SELECT hours, amount_inc_tax, billing_status, is_billed FROM time_entry').get()).toEqual({ hours: 0, amount_inc_tax: 0, billing_status: 'not_billable', is_billed: 0 })
    const delayed = await send('POST', ROUTE, entry({ ...free, billingStatus: 'Delay Bill' }, { entryKey: 'delayed' }))
    expect(delayed.status, JSON.stringify(delayed.body)).toBe(201)
    expect(env.sqlite.prepare('SELECT hours, amount_inc_tax, billing_status, is_billed FROM time_entry WHERE id = ?').get(delayed.body.data.id)).toEqual({ hours: 0, amount_inc_tax: 0, billing_status: 'held', is_billed: 0 })
    expect((await send('POST', ROUTE, entry({ ...free, billingStatus: 'Bill Next Invoice' }, { entryKey: 'x' }))).body.error.details.field).toBe('hours')
    for (const billingStatus of ['Delay Bill', 'Not Billable']) {
      expect((await send('POST', ROUTE, entry({ ...free, amount: 5, billingStatus }, { entryKey: 'y' }))).body.error.details.field).toBe('amount')
    }
    expect(entries()).toBe(2)
  })

  it('saves Bill Next Invoice, Not Billable and flat fees', async () => {
    expect((await send('POST', ROUTE, entry({ billingStatus: 'Bill Next Invoice' }, { entryKey: 'a' }))).status).toBe(201)
    expect((await send('POST', ROUTE, entry({ billingStatus: 'Not Billable' }, { entryKey: 'b' }))).status).toBe(201)
    expect((await send('POST', ROUTE, entry({ kind: 'Flat Fee Service', hours: 0, rate: 0, amount: 2500 }, { entryKey: 'c' }))).status).toBe(201)
    expect(entries()).toBe(3)
  })
})

describe('refusals', () => {
  const refusal = async (body: Json, path = ROUTE, tool: string | null = TOOL_A) => {
    const res = await send('POST', path, body, tool)
    return [res.status, res.body.error?.code, res.body.error?.details?.field ?? res.body.error?.details?.reason]
  }

  it('refuses Billed, and every field a tool must get right', async () => {
    for (const [over, field] of [
      [{ billingStatus: 'Billed' }, 'billingStatus'],
      [{ date: '2026-02-30' }, 'date'],
      [{ description: '  ' }, 'description'],
      [{ activityCategory: undefined }, 'activityCategory'],
      [{ staffId: undefined }, 'staffId'],
      [{ hours: 0, amount: 0, billingStatus: 'Bill Next Invoice' }, 'hours'],
      [{ hours: 25, amount: 5000 }, 'hours'],
      [{ amount: 301 }, 'amount'],
      [{ rate: 200.001, amount: 300 }, 'rate'],
      [{ kind: 'Flat Fee Service', hours: 2, rate: 0, amount: 100 }, 'hours'],
    ] as const) {
      expect(await refusal(entry(over)), JSON.stringify(over)).toEqual([422, 'VALIDATION_TOOL_ENTRY_REFUSED', field])
    }
    expect(await refusal(entry({}, null))).toEqual([422, 'VALIDATION_TOOL_ENTRY_REFUSED', 'tracking'])
    expect(await refusal(entry({}, { rowNumber: 3 }))).toEqual([422, 'VALIDATION_TOOL_ENTRY_REFUSED', 'tracking'])
    expect(entries()).toBe(0)
    expect(count('SELECT COUNT(*) AS n FROM import_batch')).toBe(0)
  })

  it('refuses another client\'s matter, a client that is not there, and a staff member who left', async () => {
    expect((await refusal(entry({ matterId: 'm-lee-0' })))[1]).toBe('VALIDATION_MATTER_NOT_ASSIGNED_TO_CLIENT')
    expect((await refusal(entry(), '/v1/billing/clients/nobody/time-entries'))[1]).toBe('VALIDATION_CLIENT_NOT_FOUND')
    expect((await refusal(entry({ staffId: 'user-gone' })))[1]).toBe('VALIDATION_STAFF_NOT_FOUND')
  })

  it('refuses a batch key used again for another client or another file', async () => {
    await send('POST', ROUTE, entry())
    const lee = '/v1/billing/clients/cl-lee/time-entries'
    expect(await refusal(entry({ matterId: 'm-lee-0' }, { entryKey: 'row-2' }), lee)).toEqual([409, 'VALIDATION_TOOL_BATCH_MISMATCH', undefined])
    expect(await refusal(entry({ matterId: 'm-lee-0' }), lee)).toEqual([409, 'VALIDATION_TOOL_BATCH_MISMATCH', undefined])
    expect(await refusal(entry({}, { entryKey: 'row-2', fileSha256: 'b'.repeat(64) }))).toEqual([409, 'VALIDATION_TOOL_BATCH_MISMATCH', undefined])
  })

  it('refuses a tool without billing:write, and tracking from a person', async () => {
    expect(await refusal(entry(), ROUTE, 'krt_readreadreadreadread')).toEqual([403, 'TOOL_FORBIDDEN', 'scope_not_granted'])
    expect((await refusal(entry(), ROUTE, null))[1]).toBe('VALIDATION_TRACKING_TOOLS_ONLY')
  })

  it('leaves a person\'s save as it was, with the new answer', async () => {
    const res = await send('POST', ROUTE, entry({ billingStatus: 'Billed', description: '' }, null), null)
    expect(res.status).toBe(201)
    expect(res.body.data).toMatchObject({ created: true, batchId: null })
    expect((env.sqlite.prepare('SELECT source_system, import_batch_id FROM time_entry').get() as Json)).toEqual({ source_system: null, import_batch_id: null })
  })
})

describe('deleting', () => {
  it('deletes its own entry and counts it; also when a person deletes it in Billing', async () => {
    const one = await send('POST', ROUTE, entry())
    const two = await send('POST', ROUTE, entry({}, { entryKey: 'row-2', rowNumber: 2 }))
    expect((await send('DELETE', `${ROUTE}/${one.body.data.id}`)).status).toBe(200)
    expect((await send('DELETE', `${ROUTE}/${two.body.data.id}`, undefined, null)).status).toBe(200)
    expect(entries()).toBe(0)
    expect(JSON.parse((env.sqlite.prepare('SELECT notes FROM import_batch').get() as Json).notes)).toMatchObject({ saved: 2, deleted: 2 })
    expect((await send('DELETE', `${ROUTE}/${one.body.data.id}`)).body.error.code).toBe('VALIDATION_TIME_ENTRY_NOT_FOUND')
  })

  it('never deletes a person\'s entry, another tool\'s entry, or one on an invoice', async () => {
    const person = await send('POST', ROUTE, entry({}, null), null)
    const other = await send('POST', ROUTE, entry(), TOOL_B)
    for (const id of [person.body.data.id, other.body.data.id]) {
      const res = await send('DELETE', `${ROUTE}/${id}`)
      expect([res.status, res.body.error.code]).toEqual([403, 'VALIDATION_TOOL_ENTRY_NOT_OWN'])
    }
    const mine = await send('POST', ROUTE, entry())
    const invoice = await send('POST', '/v1/billing/clients/cl-pat/invoices', { matterId: 'm-pat-1', invoiceDate: '2026-11-30', writeOff: 0, entryIds: [mine.body.data.id] }, null)
    expect(invoice.status, JSON.stringify(invoice.body)).toBe(201)
    const res = await send('DELETE', `${ROUTE}/${mine.body.data.id}`)
    expect([res.status, res.body.error.code]).toEqual([409, 'VALIDATION_BILLED_TIME_ENTRY_LOCKED'])
    expect(entries()).toBe(3)
  })
})

describe('history', () => {
  it('lists the tool\'s own batches with their counts, and one batch with its entries', async () => {
    const one = await send('POST', ROUTE, entry())
    await send('POST', ROUTE, entry({}, { entryKey: 'row-2', rowNumber: 2 }))
    await send('DELETE', `${ROUTE}/${one.body.data.id}`)
    await send('POST', ROUTE, entry(), TOOL_B)
    const list = await send('GET', '/v1/billing/time-entry-batches')
    expect(list.status).toBe(200)
    expect(list.body.data).toMatchObject({ hasMore: false, batches: [{ batchKey: BATCH, clientId: 'cl-pat', clientNumber: '501', clientName: 'Pat Sample', fileName: 'harris.json', rowCount: 2, savedCount: 2, remainingCount: 1, deletedCount: 1, onInvoiceCount: 0, createdBy: 'Sam Staffer' }] })
    expect((await send('GET', `/v1/billing/time-entry-batches?fileSha256=${'b'.repeat(64)}`)).body.data.batches).toEqual([])
    expect((await send('GET', '/v1/billing/time-entry-batches?clientId=cl-lee')).body.data.batches).toEqual([])

    const id = list.body.data.batches[0].id
    const detail = await send('GET', `/v1/billing/time-entry-batches/${id}`)
    expect(detail.body.data.entries).toMatchObject([{ entryKey: 'row-2', rowNumber: 2, matterNumber: '501.1', date: '11/02/2026', amount: 300, staff: 'SS - Sam Staffer', billingStatus: 'Delay Bill', onInvoice: false, changed: false }])
    // Another tool, and a person without a tool, do not see it.
    expect((await send('GET', `/v1/billing/time-entry-batches/${id}`, undefined, TOOL_B)).body.error.code).toBe('VALIDATION_TOOL_BATCH_NOT_FOUND')
    expect((await send('GET', '/v1/billing/time-entry-batches', undefined, null)).body.error.code).toBe('TOOL_CALLER_REQUIRED')
  })
})

describe('what billing:write opens', () => {
  it('opens only these routes, all of them in the signed-in frame only', () => {
    const open = routeRegistry.filter(({ meta }) => meta.toolAccess === 'billing:write')
    expect(open.map(({ config }) => `${config.method.toUpperCase()} ${config.path}`).sort()).toEqual([
      'DELETE /v1/billing/clients/{clientId}/time-entries/{entryId}',
      'GET /v1/billing/time-entry-batches',
      'GET /v1/billing/time-entry-batches/{batchId}',
      'POST /v1/billing/clients/{clientId}/time-entries',
    ])
    for (const { meta } of open) expect(meta.toolChannels).toEqual(['frame'])
  })

  it('keeps entry changes, invoices and payments closed to tools', async () => {
    const mine = await send('POST', ROUTE, entry())
    for (const [method, path, body] of [
      ['PATCH', `${ROUTE}/${mine.body.data.id}`, entry({}, null)],
      ['POST', '/v1/billing/clients/cl-pat/invoices', { matterId: 'm-pat-1', invoiceDate: '2026-11-30', writeOff: 0, entryIds: [] }],
      ['POST', '/v1/billing/clients/cl-pat/payments', { invoiceAllocations: [], amount: 1, receivedDate: '2026-11-30', paymentType: 'Check' }],
    ] as const) {
      const res = await send(method, path, body)
      expect([res.status, res.body.error.details?.reason], path).toEqual([403, 'route_not_open_to_tools'])
    }
  })
})

describe('toolTimeEntryProblem', () => {
  it('allows one cent of rounding between hours times rate and the amount', () => {
    const body = TimeEntryCreateBody.parse(entry({ hours: 0.33, rate: 275.5, amount: 90.92 }))
    expect(toolTimeEntryProblem(body)).toBeNull()
    expect(toolTimeEntryProblem({ ...body, amount: 90.95 })?.field).toBe('amount')
  })
})

describe('Flat Fee Work from a tool (docs/26 stage A4)', () => {
  const fee = (over: Json = {}) => entry({ kind: 'Flat Fee Service', description: 'Estate plan', hours: 0, rate: 0, amount: 2500, billingStatus: 'Bill Next Invoice', ...over }, { entryKey: 'fee-1', rowNumber: 1 })
  const work = (ref: Json, over: Json = {}, tracking: Json = {}) =>
    entry({ hours: 2, rate: 0, amount: 0, billingStatus: 'Not Billable', includedInRef: ref, ...over }, { entryKey: 'work-1', rowNumber: 2, ...tracking })
  const row = (id: string) => env.sqlite.prepare('SELECT included_in_entry_id, rate, amount_ex_tax, billing_mode, billing_status, included_in_flat_fee FROM time_entry WHERE id = ?1').get(id) as Json
  const rates = () =>
    env.sqlite
      .prepare(`INSERT INTO lookup (id, category, value, label, description) VALUES ('lk_kr_billing_rate_classes', 'kr_billing_rate_classes', 'billing_rate_classes', 'Billing Rate Classes', ?1)`)
      .run(JSON.stringify({ defaults: { 'user-staff': 'tx_attorney_jr' } }))

  it('saves work under a fee of the same batch, by entry key, with the standard rate as its value', async () => {
    rates()
    const saved = await send('POST', ROUTE, fee())
    expect(saved.status, JSON.stringify(saved.body)).toBe(201)
    const res = await send('POST', ROUTE, work({ entryKey: 'fee-1' }))
    expect(res.status, JSON.stringify(res.body)).toBe(201)
    expect(row(res.body.data.id)).toEqual({ included_in_entry_id: saved.body.data.id, rate: 225, amount_ex_tax: 0, billing_mode: 'no_charge', billing_status: 'not_billable', included_in_flat_fee: 1 })
    // A retry answers the entry already saved.
    expect((await send('POST', ROUTE, work({ entryKey: 'fee-1' }))).body.data).toMatchObject({ id: res.body.data.id, created: false })
  })

  it("saves work under a fee already saved, by its BCID, keeping the tool's rate", async () => {
    const saved = await send('POST', ROUTE, fee(), TOOL_A)
    const res = await send('POST', ROUTE, work({ bcid: saved.body.data.bcid }, { rate: 300 }, { batchKey: 'batch-key-0000000002' }))
    expect(res.status, JSON.stringify(res.body)).toBe(201)
    expect(row(res.body.data.id)).toMatchObject({ included_in_entry_id: saved.body.data.id, rate: 300, amount_ex_tax: 0 })
  })

  it('refuses a fee not saved yet, another tool\'s, another matter\'s, or an entry that is not a flat fee', async () => {
    expect((await send('POST', ROUTE, work({ entryKey: 'fee-1' }))).body.error.code).toBe('VALIDATION_INCLUDED_FEE_NOT_FOUND')
    await send('POST', ROUTE, fee())
    expect((await send('POST', ROUTE, work({ entryKey: 'fee-1' }), TOOL_B)).body.error.code).toBe('VALIDATION_INCLUDED_FEE_NOT_FOUND')
    const time = await send('POST', ROUTE, entry({}, { entryKey: 'time-1', rowNumber: 1 }))
    expect((await send('POST', ROUTE, work({ bcid: time.body.data.bcid }))).body.error.code).toBe('VALIDATION_INCLUDED_FEE_NOT_FOUND')
    expect(entries()).toBe(2)
  })

  it('refuses work that is not Time with hours, 0.00 and Not Billable, or names no fee or itself', () => {
    const problem = (ref: Json, over: Json = {}, tracking: Json = {}) => toolTimeEntryProblem(TimeEntryCreateBody.parse(work(ref, over, tracking)))
    expect(problem({ entryKey: 'fee-1' })).toBeNull()
    expect(problem({})?.field).toBe('includedInRef')
    expect(problem({ entryKey: 'fee-1', bcid: 'ABC1234' })?.field).toBe('includedInRef')
    expect(problem({ entryKey: 'work-1' })?.field).toBe('includedInRef')
    expect(problem({ entryKey: 'fee-1' }, { kind: 'Flat Fee Service' })?.field).toBe('kind')
    expect(problem({ entryKey: 'fee-1' }, { kind: 'Expense Recovery', rate: 45 })).toBeNull()
    expect(problem({ entryKey: 'fee-1' }, { hours: 0 })?.field).toBe('hours')
    expect(problem({ entryKey: 'fee-1' }, { amount: 50 })?.field).toBe('amount')
    expect(problem({ entryKey: 'fee-1' }, { billingStatus: 'Delay Bill' })?.field).toBe('billingStatus')
  })

  // Docs/26 stage A6 (API patch 146): a tool's expense, billed or included in a fee of the batch.
  it('saves an expense billed to the client, and one included in a fee of the same batch', async () => {
    const saved = await send('POST', ROUTE, fee())
    const billed = await send('POST', ROUTE, entry({ kind: 'Expense Recovery', activityCategory: 'Postage', description: 'Certified mail', hours: 2, rate: 8.5, amount: 17 }, { entryKey: 'exp-1', rowNumber: 2 }))
    expect(billed.status, JSON.stringify(billed.body)).toBe(201)
    const covered = await send('POST', ROUTE, work({ entryKey: 'fee-1' }, { kind: 'Expense Recovery', activityCategory: 'Filing fees', description: 'Recording fee', hours: 1, rate: 45 }, { entryKey: 'exp-2', rowNumber: 2 }))
    expect(covered.status, JSON.stringify(covered.body)).toBe(201)
    const kind = (id: string) => (env.sqlite.prepare('SELECT entry_kind, amount_ex_tax, included_in_entry_id, rate FROM time_entry WHERE id = ?1').get(id) as Json)
    expect(kind(billed.body.data.id)).toEqual({ entry_kind: 'expense_recovery', amount_ex_tax: 17, included_in_entry_id: null, rate: 8.5 })
    expect(kind(covered.body.data.id)).toEqual({ entry_kind: 'expense_recovery', amount_ex_tax: 0, included_in_entry_id: saved.body.data.id, rate: 45 })
  })

  it("refuses includedInRef from a person's save", async () => {
    const res = await send('POST', ROUTE, entry({ hours: 2, rate: 0, amount: 0, billingStatus: 'Not Billable', includedInRef: { entryKey: 'fee-1' } }, null), null)
    expect(res.status).toBe(422)
    expect(res.body.error).toMatchObject({ code: 'VALIDATION_TRACKING_TOOLS_ONLY', details: { field: 'includedInRef' } })
  })
})
