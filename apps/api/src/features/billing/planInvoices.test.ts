// file: apps/api/src/features/billing/planInvoices.test.ts
/**
 * Plan invoices and the office state (repository patch 118, API patch 103, migration 118; the requester, Dec 4, 2026),
 * against an in-memory copy of Schema 9.0 (migrations 116 and 118 included). Made-up people, offices and amounts only.
 *
 * Plan invoices: a new plan bills the invoice as a whole (the requester's 3A); an amount toward the plan is one line of
 * its own, counted in the plan's totals and never past its fee (with any parts on the same invoice); the invoice that
 * finishes the plan marks its entries Billed, a smaller save or a void releases them; a plan that billed nothing can
 * be removed even after a void invoice billed it. The way of dividing is kept on the plan.
 *
 * Office state: a client follows the office in its address state until one is chosen; an invoice follows its client
 * until it has its own; an office that is not the firm's is refused.
 *
 * Run: pnpm --dir apps/api exec vitest run src/features/billing/planInvoices.test.ts
 */

import type { DatabaseSync } from 'node:sqlite'
import { BillingRecord, DEFAULT_FIRM_PROFILE, ErrorEnvelope, proportionalPlanAmount } from '@krhomebase/contracts'
import { beforeEach, describe, expect, it } from 'vitest'
import { createApp } from '../../app.ts'
import { clearSessionCache } from '../../platform/sessionClient.ts'
import { createTestD1, SIGNED_IN_HEADERS, signedInEnv } from '../../../test/fakes.ts'
import { profileToSave } from '../firm/rules.ts'
import { FIRM_PROFILE_LOOKUP_ID } from '../firm/queries.ts'

const app = createApp()
const OLD = '2026-01-01T00:00:00.000Z'

/** Two made-up offices: Texas (primary) and Kansas. */
const PROFILE = profileToSave({
  ...DEFAULT_FIRM_PROFILE,
  locations: [
    { id: 'office-tx', name: 'Texas Office', addressLine1: '1 Main St', addressLine2: '', city: 'Plano', state: 'TX', postalCode: '75000', phone: '', email: '', isPrimary: true, badgeLabel: '' },
    { id: 'office-ks', name: 'Kansas Office', addressLine1: '2 Main St', addressLine2: '', city: 'Pratt', state: 'KS', postalCode: '67000', phone: '', email: '', isPrimary: false, badgeLabel: '' },
  ],
}).json

function seed(sqlite: DatabaseSync) {
  const run = (sql: string, ...values: Array<string | number | null>) => sqlite.prepare(sql).run(...values)
  for (const id of ['lk_practice_area_miscellaneous', 'lk_matter_status_open', 'lk_party_role_primary_client']) {
    run("INSERT INTO lookup (id, category, value, label) VALUES (?1, 'test', ?1, ?1)", id)
  }
  run("INSERT INTO lookup (id, category, value, label, description, is_active) VALUES (?1, 'kr_firm_locations', 'profile', 'Firm profile', ?2, 1)", FIRM_PROFILE_LOOKUP_ID, PROFILE)
  run(`INSERT INTO individual (id, first_name, last_name, created_at, updated_at) VALUES ('ind-pat', 'Pat', 'Sample', ?1, ?1)`, OLD)
  run(`INSERT INTO user (id, email, password_hash, role) VALUES ('user-staff', 'sam@example.com', 'x', 'staff')`)
  run(`INSERT INTO user (id, email, password_hash, role) VALUES ('user-admin', 'admin@example.com', 'x', 'super_admin')`)
  run(`INSERT INTO client (id, client_number, client_type, individual_id, display_name, status, created_at, updated_at) VALUES ('cl-pat', '501', 'individual', 'ind-pat', 'Pat Sample', 'active', ?1, ?1)`, OLD)
  run(`INSERT INTO matter (id, matter_number, title, practice_area_lookup_id, status_lookup_id, created_by_user_id, created_at) VALUES ('m-pat-0', '501.0', 'Matter', 'lk_practice_area_miscellaneous', 'lk_matter_status_open', 'user-admin', ?1)`, OLD)
  run(`INSERT INTO matter_party (id, matter_id, client_id, party_role_lookup_id, is_primary_client) VALUES ('mp-pat', 'm-pat-0', 'cl-pat', 'lk_party_role_primary_client', 1)`)
  // Pat lives in Kansas: a general address and, preferred, a billing one.
  run(`INSERT INTO address (id, street1, city, state, postal_code) VALUES ('addr-home', '9 Elm', 'Dallas', 'TX', '75201')`)
  run(`INSERT INTO address (id, street1, city, state, postal_code) VALUES ('addr-bill', '8 Oak', 'Wichita', 'ks', '67202')`)
  run(`INSERT INTO individual_address (id, individual_id, address_id, use_context, is_primary) VALUES ('ia-home', 'ind-pat', 'addr-home', 'general', 1)`)
  run(`INSERT INTO individual_address (id, individual_id, address_id, use_context, is_primary) VALUES ('ia-bill', 'ind-pat', 'addr-bill', 'billing', 0)`)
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

const flatFee = (description: string, amount: number) => ({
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
})
const newEntry = async (description: string, amount: number) => (await data<{ id: string }>(await send('POST', `${base}/time-entries`, flatFee(description, amount)))).id

async function twoPhasePlan(allotment?: string) {
  const phase1 = await newEntry('Estate planning package', 4000)
  const phase2 = await newEntry('LLC agreement', 2000)
  const body = { matterId: 'm-pat-0', title: 'Estate and LLC', lines: [{ timeEntryId: phase1, label: 'Phase I' }, { timeEntryId: phase2, label: 'Phase II' }], ...(allotment ? { allotment } : {}) }
  const planId = (await data<{ id: string }>(await send('POST', `${base}/billing-plans`, body))).id
  return { phase1, phase2, planId, body }
}

const invoice = (over: Record<string, unknown>) => ({ matterId: 'm-pat-0', invoiceDate: '03/05/2026', writeOff: 0, entryIds: [], ...over })

describe('a plan billed as a whole (the requester\'s 3A)', () => {
  it('bills a deposit toward the plan, then the rest, and marks the entries Billed when the plan is done', async () => {
    const { phase1, phase2, planId, body } = await twoPhasePlan()
    let result = await record()
    expect(result.billingPlans![0]).toMatchObject({ id: planId, allotment: 'whole', status: 'Draft' })

    const inv1 = await data<{ id: string }>(await send('POST', `${base}/invoices`, invoice({ planAmounts: [{ planId, amount: 3000 }] })))
    result = await record()
    let plan = result.billingPlans![0]!
    expect(plan).toMatchObject({ status: 'Active', locked: true, totals: { fee: 6000, billed: 3000, remaining: 3000 } })
    expect(plan.wholeParts).toEqual([expect.objectContaining({ invoiceId: inv1.id, amount: 3000 })])
    // No phase is billed: the amount belongs to the plan as a whole.
    expect(plan.lines.map((line) => line.billed)).toEqual([0, 0])
    const first = result.invoices.find((row) => row.id === inv1.id)!
    expect(first).toMatchObject({ amountDue: 3000, entryIds: [] })
    expect(first.planParts).toBeUndefined()
    expect(first.planAmounts).toEqual([{ planId, planTitle: 'Estate and LLC', amount: 3000, fee: 6000, billedBefore: 0, remainingAfter: 3000 }])
    expect(result.timeEntries.find((row) => row.id === phase1)).toMatchObject({ billingStatus: 'Bill Next Invoice', invoiceId: null })
    // The plan is locked like any plan that billed.
    expect(await code(await send('PATCH', `${base}/billing-plans/${planId}`, { ...body, lines: body.lines.slice(0, 1) }))).toBe('VALIDATION_PLAN_LOCKED')

    // Never past the fee, alone or with a part of a phase on the same invoice.
    expect(await code(await send('POST', `${base}/invoices`, invoice({ planAmounts: [{ planId, amount: 3000.01 }] })))).toBe('VALIDATION_INVOICE_PLAN_AMOUNT_OVER')
    expect(await code(await send('POST', `${base}/invoices`, invoice({ planAmounts: [{ planId, amount: 2000 }], planParts: [{ planLineId: plan.lines[1]!.id, amount: 1500 }] })))).toBe('VALIDATION_INVOICE_PLAN_AMOUNT_OVER')
    expect(await code(await send('POST', `${base}/invoices`, invoice({ planAmounts: [{ planId, amount: 10 }, { planId, amount: 10 }] })))).toBe('VALIDATION_INVOICE_PLAN_AMOUNT_DUPLICATE')
    // A phase part alone is also held to what the plan has left.
    expect(await code(await send('POST', `${base}/invoices`, invoice({ planParts: [{ planLineId: plan.lines[0]!.id, amount: 3500 }] })))).toBe('VALIDATION_INVOICE_PLAN_AMOUNT_OVER')

    const inv2 = await data<{ id: string }>(await send('POST', `${base}/invoices`, invoice({ invoiceDate: '04/01/2026', planAmounts: [{ planId, amount: 3000 }] })))
    result = await record()
    plan = result.billingPlans![0]!
    expect(plan).toMatchObject({ status: 'Completed', totals: { billed: 6000, remaining: 0 } })
    expect(result.invoices.find((row) => row.id === inv2.id)!.planAmounts).toEqual([expect.objectContaining({ amount: 3000, billedBefore: 3000, remainingAfter: 0 })])
    for (const id of [phase1, phase2]) expect(result.timeEntries.find((row) => row.id === id)).toMatchObject({ billingStatus: 'Billed', invoiceId: inv2.id })

    // A smaller save no longer finishes the plan: the entries are released; a save that leaves planAmounts out keeps it.
    expect((await send('PATCH', `${base}/invoices/${inv2.id}`, invoice({ invoiceDate: '04/01/2026', planAmounts: [{ planId, amount: 2500 }] }))).status).toBe(200)
    result = await record()
    expect(result.billingPlans![0]!.totals).toMatchObject({ billed: 5500, remaining: 500 })
    expect(result.timeEntries.find((row) => row.id === phase1)).toMatchObject({ billingStatus: 'Bill Next Invoice', invoiceId: null })
    expect((await send('PATCH', `${base}/invoices/${inv2.id}`, invoice({ invoiceDate: '04/01/2026', planAmounts: [{ planId, amount: 3000 }] }))).status).toBe(200)
    expect((await send('PATCH', `${base}/invoices/${inv2.id}`, invoice({ invoiceDate: '04/01/2026', writeOff: -100 }))).status).toBe(200)
    result = await record()
    expect(result.invoices.find((row) => row.id === inv2.id)).toMatchObject({ amountDue: 2900, writeOff: -100 })
    expect(result.timeEntries.find((row) => row.id === phase2)).toMatchObject({ billingStatus: 'Billed', invoiceId: inv2.id })

    // A void gives the amount back and releases the entries.
    await data(await send('POST', `${base}/invoices/${inv2.id}/void`, { reason: 'Too early' }, 'super_admin', 'user-admin'))
    result = await record()
    expect(result.billingPlans![0]).toMatchObject({ status: 'Active', totals: { billed: 3000, remaining: 3000 } })
    expect(result.timeEntries.find((row) => row.id === phase2)).toMatchObject({ billingStatus: 'Bill Next Invoice', invoiceId: null })
    // A void hides its lines, as it does for phase parts: the void invoice lists no plan amount.
    expect(result.invoices.find((row) => row.id === inv2.id)!.planAmounts).toBeUndefined()
  })

  it('removes a plan that bills nothing, even after a void invoice billed it', async () => {
    const { planId } = await twoPhasePlan()
    const inv = await data<{ id: string }>(await send('POST', `${base}/invoices`, invoice({ planAmounts: [{ planId, amount: 500 }] })))
    expect(await code(await send('DELETE', `${base}/billing-plans/${planId}`))).toBe('VALIDATION_PLAN_LOCKED')
    await data(await send('POST', `${base}/invoices/${inv.id}/void`, {}, 'super_admin', 'user-admin'))
    expect((await send('DELETE', `${base}/billing-plans/${planId}`)).status).toBe(200)
    expect((await record()).billingPlans).toEqual([])
  })

  it('keeps the way of dividing on the plan; an older plan reads as each phase in order', async () => {
    const { planId, body } = await twoPhasePlan('proportional')
    expect((await record()).billingPlans![0]!.allotment).toBe('proportional')
    expect((await send('PATCH', `${base}/billing-plans/${planId}`, { ...body, title: 'Renamed' })).status).toBe(200)
    expect((await record()).billingPlans![0]).toMatchObject({ title: 'Renamed', allotment: 'proportional' })
    env.sqlite.prepare("UPDATE billing_plan SET allotment = 'in_order' WHERE id = ?1").run(planId)
    expect((await record()).billingPlans![0]!.allotment).toBe('in_order')
  })
})

describe('proportionalPlanAmount (the requester\'s 2B)', () => {
  it('spreads by what each phase has left, in whole cents, never past it', () => {
    const lines = [
      { planLineId: 'a', remaining: 4000 },
      { planLineId: 'b', remaining: 2000 },
      { planLineId: 'c', remaining: 0 },
    ]
    expect(proportionalPlanAmount(lines, 3000)).toEqual([
      { planLineId: 'a', amount: 2000 },
      { planLineId: 'b', amount: 1000 },
    ])
    const odd = proportionalPlanAmount([{ planLineId: 'a', remaining: 1 }, { planLineId: 'b', remaining: 1 }, { planLineId: 'c', remaining: 1 }], 1)
    expect(odd.reduce((sum, part) => sum + part.amount, 0)).toBeCloseTo(1, 2)
    expect(odd.map((part) => part.amount)).toEqual([0.34, 0.33, 0.33])
    expect(proportionalPlanAmount(lines, 99999)).toEqual([
      { planLineId: 'a', amount: 4000 },
      { planLineId: 'b', amount: 2000 },
    ])
    expect(proportionalPlanAmount(lines, 0)).toEqual([])
  })
})

describe('office state', () => {
  it("follows the client's address state, then the client's choice, then the invoice's own", async () => {
    let result = await record()
    // Pat's billing address is in Kansas.
    expect(result.client).toMatchObject({ officeId: null, defaultOfficeId: 'office-ks', addressState: 'KS' })
    const entry = await newEntry('Will', 900)
    const inv = await data<{ id: string }>(await send('POST', `${base}/invoices`, invoice({ entryIds: [entry] })))
    result = await record()
    expect(result.invoices.find((row) => row.id === inv.id)).toMatchObject({ officeId: null, letterheadOfficeId: 'office-ks' })

    expect((await send('PATCH', `${base}/office`, { officeId: 'office-tx' })).status).toBe(200)
    result = await record()
    expect(result.client).toMatchObject({ officeId: 'office-tx', defaultOfficeId: 'office-tx' })
    expect(result.invoices.find((row) => row.id === inv.id)).toMatchObject({ letterheadOfficeId: 'office-tx' })

    expect((await send('PATCH', `${base}/invoices/${inv.id}`, invoice({ entryIds: [entry], officeId: 'office-ks' }))).status).toBe(200)
    expect((await record()).invoices.find((row) => row.id === inv.id)).toMatchObject({ officeId: 'office-ks', letterheadOfficeId: 'office-ks' })
    // A save that leaves the office out keeps it; null gives it back to the client.
    expect((await send('PATCH', `${base}/invoices/${inv.id}`, invoice({ entryIds: [entry] }))).status).toBe(200)
    expect((await record()).invoices.find((row) => row.id === inv.id)).toMatchObject({ officeId: 'office-ks' })
    expect((await send('PATCH', `${base}/invoices/${inv.id}`, invoice({ entryIds: [entry], officeId: null }))).status).toBe(200)
    expect((await record()).invoices.find((row) => row.id === inv.id)).toMatchObject({ officeId: null, letterheadOfficeId: 'office-tx' })

    expect(await code(await send('PATCH', `${base}/office`, { officeId: 'office-nowhere' }))).toBe('VALIDATION_OFFICE_UNKNOWN')
    expect(await code(await send('POST', `${base}/invoices`, invoice({ officeId: 'office-nowhere' })))).toBe('VALIDATION_OFFICE_UNKNOWN')
    expect((await send('PATCH', `${base}/office`, { officeId: null })).status).toBe(200)
    expect((await record()).client).toMatchObject({ officeId: null, defaultOfficeId: 'office-ks' })
  })
})
