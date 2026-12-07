// file: apps/api/src/features/billing/billingPlans.test.ts
/**
 * Billing plans (progress billing of flat fees; the requester's plan, approved Dec 4, 2026), against an in-memory copy
 * of Schema 9.0 (migration 116 included). Made-up people and amounts only.
 *
 * The requester's story from start to finish: three flat fees (4,500, 1,500 and 1,850) on one plan; a deposit of
 * 3,675 billed and paid; then 825 at Point A, 1,500 less a 500 write-off at Point B, and 1,850 at Point C. Checks that
 * every line, the plan totals, the entries and the register agree at each step; that the plan locks once it bills;
 * that a void gives a part back; and every refusal of the plan routes and of invoice plan parts.
 *
 * Run: pnpm --dir apps/api exec vitest run src/features/billing/billingPlans.test.ts
 */

import type { DatabaseSync } from 'node:sqlite'
import { allotPlanAmount, BillingRecord, ErrorEnvelope } from '@krhomebase/contracts'
import { beforeEach, describe, expect, it } from 'vitest'
import { createApp } from '../../app.ts'
import { clearSessionCache } from '../../platform/sessionClient.ts'
import { createTestD1, SIGNED_IN_HEADERS, signedInEnv } from '../../../test/fakes.ts'

const app = createApp()
const OLD = '2026-01-01T00:00:00.000Z'

function seed(sqlite: DatabaseSync) {
  const run = (sql: string, ...values: Array<string | number | null>) => sqlite.prepare(sql).run(...values)
  for (const id of ['lk_practice_area_miscellaneous', 'lk_matter_status_open', 'lk_party_role_primary_client', 'lk_payment_type_check']) {
    run("INSERT INTO lookup (id, category, value, label) VALUES (?1, 'test', ?1, ?1)", id)
  }
  run(`INSERT INTO individual (id, first_name, last_name, created_at, updated_at) VALUES ('ind-pat', 'Pat', 'Sample', ?1, ?1)`, OLD)
  run(`INSERT INTO individual (id, first_name, last_name, created_at, updated_at) VALUES ('ind-lee', 'Lee', 'Other', ?1, ?1)`, OLD)
  run(`INSERT INTO user (id, email, password_hash, role) VALUES ('user-staff', 'sam@example.com', 'x', 'staff')`)
  run(`INSERT INTO user (id, email, password_hash, role) VALUES ('user-admin', 'admin@example.com', 'x', 'super_admin')`)
  run(`INSERT INTO client (id, client_number, client_type, individual_id, display_name, status, created_at, updated_at) VALUES ('cl-pat', '501', 'individual', 'ind-pat', 'Pat Sample', 'active', ?1, ?1)`, OLD)
  run(`INSERT INTO client (id, client_number, client_type, individual_id, display_name, status, created_at, updated_at) VALUES ('cl-lee', '502', 'individual', 'ind-lee', 'Lee Other', 'active', ?1, ?1)`, OLD)
  const matter = (id: string, number: string) =>
    run(
      `INSERT INTO matter (id, matter_number, title, practice_area_lookup_id, status_lookup_id, created_by_user_id, created_at) VALUES (?1, ?2, 'Matter', 'lk_practice_area_miscellaneous', 'lk_matter_status_open', 'user-admin', ?3)`,
      id,
      number,
      OLD,
    )
  matter('m-pat-0', '501.0')
  matter('m-pat-1', '501.1')
  matter('m-lee-0', '502.0')
  run(`INSERT INTO matter_party (id, matter_id, client_id, party_role_lookup_id, is_primary_client) VALUES ('mp-pat', 'm-pat-0', 'cl-pat', 'lk_party_role_primary_client', 1)`)
  run(`INSERT INTO matter_party (id, matter_id, client_id, party_role_lookup_id, is_primary_client) VALUES ('mp-lee', 'm-lee-0', 'cl-lee', 'lk_party_role_primary_client', 1)`)
}

let env: { db: D1Database; sqlite: DatabaseSync }

beforeEach(() => {
  env = createTestD1({ fullSchema: true })
  seed(env.sqlite)
  clearSessionCache()
})

async function send(method: string, path: string, body?: unknown, role = 'staff', userId = 'user-staff') {
  clearSessionCache()
  const init: RequestInit = { method, headers: { ...SIGNED_IN_HEADERS, 'content-type': 'application/json' } }
  if (body !== undefined) init.body = JSON.stringify(body)
  return app.request(path, init, signedInEnv(role, { krhomebase: env.db }, userId))
}
const data = async <T,>(res: Response) => {
  const parsed = (await res.json()) as { data: T; error?: unknown }
  if (!res.ok) throw new Error(`${res.status} ${JSON.stringify(parsed)}`)
  return parsed.data
}
const code = async (res: Response) => ErrorEnvelope.parse(await res.json()).error.code
const record = async () => BillingRecord.parse(await data(await send('GET', '/v1/billing/clients/cl-pat')))
const base = '/v1/billing/clients/cl-pat'

const flatFee = (description: string, amount: number, over: Record<string, unknown> = {}) => ({
  matterId: 'm-pat-0',
  date: '03/02/2026',
  description,
  activityCategory: 'Drafting',
  kind: 'Flat Fee Service',
  hours: 0,
  rate: 0,
  amount,
  billingStatus: 'Bill Next Invoice',
  staffId: 'user-staff',
  ...over,
})
const newEntry = async (body: Record<string, unknown>) => (await data<{ id: string }>(await send('POST', `${base}/time-entries`, body))).id

/** The three flat fees of the story and their plan. */
async function storyPlan() {
  const phase1 = await newEntry(flatFee('Estate planning package', 4500))
  const phase2 = await newEntry(flatFee('Update LLC agreements', 1500))
  const phase3 = await newEntry(flatFee('Create Sports Card Ventures LLC', 1850))
  const planBody = {
    matterId: 'm-pat-0',
    title: 'Estate plan and LLC work',
    notes: 'Half down; 500 off for all three.',
    lines: [
      { timeEntryId: phase1, label: 'Phase I - Exhibit A' },
      { timeEntryId: phase2, label: 'Phase II - Exhibit B' },
      { timeEntryId: phase3, label: 'Phase III - Exhibit C' },
    ],
  }
  const planId = (await data<{ id: string }>(await send('POST', `${base}/billing-plans`, planBody))).id
  return { phase1, phase2, phase3, planId, planBody }
}

const invoiceBody = (planParts: Array<{ planLineId: string; amount: number }>, over: Record<string, unknown> = {}) => ({ matterId: 'm-pat-0', invoiceDate: '03/05/2026', writeOff: 0, entryIds: [], planParts, ...over })
/** Charges less payments over the live register rows: what the client owes. */
const owed = (result: BillingRecord) => Math.round(result.ledgerEntries.filter((row) => !row.voided).reduce((sum, row) => sum + (row.charges ?? 0) - (row.payments ?? 0) - Math.abs(row.writeOff ?? 0), 0) * 100) / 100

describe('the requester\'s story: a deposit, then each phase as it is finished', () => {
  it('bills 3,675, 825, 1,000 and 1,850, with the plan, the entries and the register in step', async () => {
    const { phase1, phase2, phase3, planId, planBody } = await storyPlan()
    let result = await record()
    let plan = result.billingPlans![0]!
    expect(plan).toMatchObject({ id: planId, status: 'Draft', locked: false, totals: { fee: 7850, billed: 0, remaining: 7850, paid: 0, balanceDue: 0 } })
    expect(plan.lines.map((line) => line.label)).toEqual(['Phase I - Exhibit A', 'Phase II - Exhibit B', 'Phase III - Exhibit C'])
    const [line1, line2, line3] = plan.lines

    // 4. The deposit: 3,675 fills Phase I first.
    const deposit = allotPlanAmount(plan.lines.map((line) => ({ planLineId: line.id, remaining: line.remaining })), 3675)
    expect(deposit).toEqual([{ planLineId: line1!.id, amount: 3675 }])
    const inv1 = await data<{ id: string; invoiceNumber: string }>(await send('POST', `${base}/invoices`, invoiceBody(deposit)))
    result = await record()
    plan = result.billingPlans![0]!
    const first = result.invoices.find((row) => row.id === inv1.id)!
    expect(first).toMatchObject({ amountDue: 3675, entryIds: [] })
    expect(first.planParts).toEqual([expect.objectContaining({ planLineId: line1!.id, label: 'Phase I - Exhibit A', amount: 3675, fee: 4500, billedBefore: 0, remainingAfter: 825 })])
    expect(plan).toMatchObject({ status: 'Active', locked: true, totals: { billed: 3675, remaining: 4175 } })
    // Phase I is part billed: not Billed, on no invoice, its plan says what is left.
    expect(result.timeEntries.find((row) => row.id === phase1)).toMatchObject({ billingStatus: 'Bill Next Invoice', invoiceId: null, plan: { planLineId: line1!.id, billed: 3675, remaining: 825, locked: true } })
    expect(owed(result)).toBe(3675)

    // The plan is locked now.
    expect(await code(await send('PATCH', `${base}/time-entries/${phase2}`, flatFee('Update LLC agreements', 1400)))).toBe('VALIDATION_PLAN_ENTRY_LOCKED')
    expect(await code(await send('DELETE', `${base}/time-entries/${phase3}`))).toBe('VALIDATION_PLAN_ENTRY_LOCKED')
    expect(await code(await send('DELETE', `${base}/billing-plans/${planId}`))).toBe('VALIDATION_PLAN_LOCKED')
    expect(await code(await send('PATCH', `${base}/billing-plans/${planId}`, { ...planBody, lines: planBody.lines.slice(0, 2) }))).toBe('VALIDATION_PLAN_LOCKED')
    expect(await code(await send('PATCH', `${base}/billing-plans/${planId}`, { ...planBody, matterId: 'm-pat-1' }))).toBe('VALIDATION_PLAN_LOCKED')
    // Labels, order and title still change.
    expect((await send('PATCH', `${base}/billing-plans/${planId}`, { ...planBody, title: 'Engagement of March', lines: planBody.lines.map((line) => ({ ...line, label: `${line.label}.` })) })).status).toBe(200)
    expect((await record()).billingPlans![0]).toMatchObject({ title: 'Engagement of March', notes: 'Half down; 500 off for all three.' })
    // A plan entry never goes on an invoice whole.
    expect(await code(await send('POST', `${base}/invoices`, invoiceBody([], { entryIds: [phase2] })))).toBe('VALIDATION_INVOICE_ENTRY_ON_PLAN')

    // 5. The client pays the deposit.
    expect((await send('POST', `${base}/invoices/${inv1.id}/lock`)).status).toBe(200)
    await data(await send('POST', `${base}/payments`, { invoiceAllocations: [{ invoiceId: inv1.id, amount: 3675 }], amount: 3675, receivedDate: '03/06/2026', paymentType: 'Check', referenceNumber: '2001' }))
    result = await record()
    expect(result.invoices.find((row) => row.id === inv1.id)).toMatchObject({ status: 'Paid', amountDue: 0 })
    expect(result.billingPlans![0]!.totals).toMatchObject({ paid: 3675, balanceDue: 0 })
    expect(owed(result)).toBe(0)

    // Point A: the rest of Phase I, never more than is left.
    expect(await code(await send('POST', `${base}/invoices`, invoiceBody([{ planLineId: line1!.id, amount: 900 }])))).toBe('VALIDATION_INVOICE_PLAN_PART_OVER')
    const inv2 = await data<{ id: string }>(await send('POST', `${base}/invoices`, invoiceBody([{ planLineId: line1!.id, amount: 825 }], { invoiceDate: '04/01/2026' })))
    result = await record()
    expect(result.invoices.find((row) => row.id === inv2.id)!.planParts).toEqual([expect.objectContaining({ amount: 825, billedBefore: 3675, remainingAfter: 0 })])
    expect(result.timeEntries.find((row) => row.id === phase1)).toMatchObject({ billingStatus: 'Billed', invoiceId: inv2.id, plan: { remaining: 0 } })

    // Point B: Phase II with the 500 discount as the invoice's write-off.
    const inv3 = await data<{ id: string }>(await send('POST', `${base}/invoices`, invoiceBody([{ planLineId: line2!.id, amount: 1500 }], { invoiceDate: '05/01/2026', writeOff: -500 })))
    result = await record()
    expect(result.invoices.find((row) => row.id === inv3.id)).toMatchObject({ amountDue: 1000, writeOff: -500 })

    // Point C: Phase III, and the plan is complete.
    const inv4 = await data<{ id: string }>(await send('POST', `${base}/invoices`, invoiceBody([{ planLineId: line3!.id, amount: 1850 }], { invoiceDate: '06/01/2026' })))
    result = await record()
    plan = result.billingPlans![0]!
    expect(plan).toMatchObject({ status: 'Completed', totals: { fee: 7850, billed: 7850, remaining: 0 } })
    expect(result.timeEntries.filter((row) => [phase1, phase2, phase3].includes(row.id)).every((row) => row.billingStatus === 'Billed')).toBe(true)
    // The register: 3,675 + 825 + 1,000 + 1,850 = 7,350 charged; 3,675 paid; 3,675 owed.
    expect(owed(result)).toBe(3675)
    expect(plan.lines[0]!.parts.map((part) => part.amount)).toEqual([3675, 825])

    // A void gives the part back: Phase III is open again.
    await data(await send('POST', `${base}/invoices/${inv4.id}/void`, { reason: 'Billed too early' }, 'super_admin', 'user-admin'))
    result = await record()
    expect(result.billingPlans![0]).toMatchObject({ status: 'Active', totals: { billed: 6000, remaining: 1850 } })
    expect(result.timeEntries.find((row) => row.id === phase3)).toMatchObject({ billingStatus: 'Bill Next Invoice', invoiceId: null, plan: { remaining: 1850 } })
    expect(owed(result)).toBe(1825)

    // A draft save that leaves planParts out keeps them; a smaller part releases the entry it had finished.
    expect((await send('PATCH', `${base}/invoices/${inv3.id}`, { matterId: 'm-pat-0', invoiceDate: '05/01/2026', writeOff: -500, entryIds: [] })).status).toBe(200)
    expect((await record()).invoices.find((row) => row.id === inv3.id)).toMatchObject({ amountDue: 1000 })
    expect((await send('PATCH', `${base}/invoices/${inv3.id}`, invoiceBody([{ planLineId: line2!.id, amount: 1000 }], { invoiceDate: '05/01/2026' }))).status).toBe(200)
    result = await record()
    expect(result.invoices.find((row) => row.id === inv3.id)).toMatchObject({ amountDue: 1000 })
    expect(result.timeEntries.find((row) => row.id === phase2)).toMatchObject({ billingStatus: 'Bill Next Invoice', invoiceId: null, plan: { billed: 1000, remaining: 500 } })
    // Removing every part (empty list) frees the line on this draft.
    expect((await send('PATCH', `${base}/invoices/${inv3.id}`, invoiceBody([], { invoiceDate: '05/01/2026' }))).status).toBe(200)
    expect((await record()).billingPlans![0]!.lines[1]).toMatchObject({ billed: 0, remaining: 1500 })
  })
})

describe('billing plan rules', () => {
  it('takes only flat fees of the matter that are on no invoice and no other plan', async () => {
    const hourly = await newEntry({ ...flatFee('Meeting', 300), kind: 'Time', hours: 1, rate: 300 })
    const fee = await newEntry(flatFee('Will package', 1200))
    const other = await newEntry(flatFee('Trust package', 900, { matterId: 'm-pat-1' }))
    const zero = await newEntry(flatFee('No charge', 0))
    const plan = (lines: Array<{ timeEntryId: string; label: string }>, matterId = 'm-pat-0') => send('POST', `${base}/billing-plans`, { matterId, title: 'Plan', lines })
    expect(await code(await plan([{ timeEntryId: hourly, label: 'A' }]))).toBe('VALIDATION_PLAN_ENTRY_NOT_FLAT_FEE')
    expect(await code(await plan([{ timeEntryId: other, label: 'A' }]))).toBe('VALIDATION_PLAN_ENTRY_MATTER')
    expect(await code(await plan([{ timeEntryId: zero, label: 'A' }]))).toBe('VALIDATION_PLAN_ENTRY_NO_FEE')
    expect(await code(await plan([{ timeEntryId: fee, label: 'A' }, { timeEntryId: fee, label: 'B' }]))).toBe('VALIDATION_PLAN_ENTRY_DUPLICATE')
    expect(await code(await plan([{ timeEntryId: fee, label: 'A' }], 'm-lee-0'))).toBe('VALIDATION_MATTER_NOT_ASSIGNED_TO_CLIENT')
    expect(await code(await plan([{ timeEntryId: 'time_missing', label: 'A' }]))).toBe('VALIDATION_TIME_ENTRY_NOT_FOUND')
    // An entry already on an invoice cannot join.
    const billed = await newEntry(flatFee('Deed', 400))
    await data(await send('POST', `${base}/invoices`, invoiceBody([], { entryIds: [billed] })))
    expect(await code(await plan([{ timeEntryId: billed, label: 'A' }]))).toBe('VALIDATION_PLAN_ENTRY_ON_INVOICE')
    // One plan per entry.
    const planId = (await data<{ id: string }>(await plan([{ timeEntryId: fee, label: 'A' }]))).id
    expect(await code(await plan([{ timeEntryId: fee, label: 'A' }]))).toBe('VALIDATION_PLAN_ENTRY_ON_OTHER_PLAN')
    // While it has billed nothing, its entry may change amount but not leave its terms, and cannot be deleted.
    expect((await send('PATCH', `${base}/time-entries/${fee}`, flatFee('Will package', 1300))).status).toBe(200)
    expect((await record()).billingPlans![0]!.totals.fee).toBe(1300)
    expect(await code(await send('PATCH', `${base}/time-entries/${fee}`, flatFee('Will package', 1300, { matterId: 'm-pat-1' })))).toBe('VALIDATION_PLAN_ENTRY_CHANGE')
    expect(await code(await send('DELETE', `${base}/time-entries/${fee}`))).toBe('VALIDATION_PLAN_ENTRY_LOCKED')
    // A plan that billed nothing may lose and gain lines, and be removed; its entry is free again.
    const fee2 = await newEntry(flatFee('Funding letters', 250))
    expect((await send('PATCH', `${base}/billing-plans/${planId}`, { matterId: 'm-pat-0', title: 'Plan', lines: [{ timeEntryId: fee2, label: 'B' }] })).status).toBe(200)
    expect((await record()).billingPlans![0]!.lines.map((line) => line.timeEntryId)).toEqual([fee2])
    expect((await send('DELETE', `${base}/billing-plans/${planId}`)).status).toBe(200)
    expect((await record()).billingPlans).toEqual([])
    expect((await send('DELETE', `${base}/time-entries/${fee2}`)).status).toBe(200)
    // Another client's plan is not found.
    expect(await code(await send('DELETE', `/v1/billing/clients/cl-lee/billing-plans/${planId}`))).toBe('VALIDATION_PLAN_NOT_FOUND')
    const audits = env.sqlite.prepare("SELECT action FROM audit_log WHERE target_table = 'billing_plan' ORDER BY created_at").all() as Array<{ action: string }>
    expect(audits.map((item) => item.action)).toEqual(['CREATE', 'UPDATE', 'DELETE'])
  })

  it('refuses invoice plan parts that are repeated, of another matter or client, or more than is left', async () => {
    const { planId } = await storyPlan()
    const plan = (await record()).billingPlans!.find((item) => item.id === planId)!
    const line = plan.lines[0]!
    expect(await code(await send('POST', `${base}/invoices`, invoiceBody([line, line].map((item) => ({ planLineId: item.id, amount: 10 })))))).toBe('VALIDATION_INVOICE_PLAN_PART_DUPLICATE')
    expect(await code(await send('POST', `${base}/invoices`, invoiceBody([{ planLineId: line.id, amount: 10 }], { matterId: 'm-pat-1' })))).toBe('VALIDATION_INVOICE_PLAN_PART_MISMATCH')
    expect(await code(await send('POST', `${base}/invoices`, invoiceBody([{ planLineId: 'bpln_missing', amount: 10 }])))).toBe('VALIDATION_INVOICE_PLAN_PART_MISMATCH')
    expect(await code(await send('POST', '/v1/billing/clients/cl-lee/invoices', { ...invoiceBody([{ planLineId: line.id, amount: 10 }]), matterId: 'm-lee-0' }))).toBe('VALIDATION_INVOICE_PLAN_PART_MISMATCH')
    expect(await code(await send('POST', `${base}/invoices`, invoiceBody([{ planLineId: line.id, amount: 4500.01 }])))).toBe('VALIDATION_INVOICE_PLAN_PART_OVER')
    expect((await send('POST', `${base}/invoices`, invoiceBody([{ planLineId: line.id, amount: 0 }]))).status).toBe(422)
    // Two drafts may split a line, but together never more than its fee.
    await data(await send('POST', `${base}/invoices`, invoiceBody([{ planLineId: line.id, amount: 4000 }])))
    expect(await code(await send('POST', `${base}/invoices`, invoiceBody([{ planLineId: line.id, amount: 600 }])))).toBe('VALIDATION_INVOICE_PLAN_PART_OVER')
    expect((await send('POST', `${base}/invoices`, invoiceBody([{ planLineId: line.id, amount: 500 }]))).status).toBe(201)
  })
})
