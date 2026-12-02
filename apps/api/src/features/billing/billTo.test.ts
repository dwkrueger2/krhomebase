// file: apps/api/src/features/billing/billTo.test.ts
/**
 * Bill to (the requester, Dec 2, 2026, migration 096): a bill titled to a payer who is not the client, from the matter's
 * usual payer to the receipt, against an in-memory Schema 8.0 with a stand-in Stripe and mailer. Made-up people and
 * amounts only. Checks:
 *  - the matter keeps a payer (saved, kept when left out, cleared with null) and a new invoice starts with it;
 *  - the invoice keeps its own copy, and a save may change or clear it (which closes the bill's open links);
 *  - the register row and the email say who it is billed to and for whom, and never show the client's other balances;
 *  - the pay link pays only that invoice, and neither replaces nor is replaced by the client's account link;
 *  - the client's account link, balance and receipts never include the bill;
 *  - a payment by link or by hand names the payer; the receipt is from the payer on behalf of the client, goes to the
 *    payer (never the client), and carries a link only for what is left on that bill.
 *
 * Run: pnpm --dir apps/api exec vitest run src/features/billing/billTo.test.ts
 */

import type { DatabaseSync } from 'node:sqlite'
import { BillingRecord, ErrorEnvelope, type BillTo, type BillingEmailInfoData, type MatterSavedData } from '@krhomebase/contracts'
import { receiptFromRecord } from '@krhomebase/documents/receipt'
import { beforeEach, describe, expect, it } from 'vitest'
import { createApp } from '../../app.ts'
import { documentStorage, type DocumentBucket } from '../../platform/documentStorage.ts'
import type { EmailInput, Mailer } from '../../platform/googleWorkspaceMailer.ts'
import { clearSessionCache } from '../../platform/sessionClient.ts'
import { createTestD1, SIGNED_IN_HEADERS, signedInEnv } from '../../../test/fakes.ts'
import { createBillingDocumentQueries } from '../billing-documents/queries.ts'
import { previewInvoiceEmail, previewReceiptEmail, receiptEmailInfo, sendInvoiceEmail, sendReceiptEmail, type DocumentContext } from '../billing-documents/rules.ts'
import { createFirmQueries } from '../firm/queries.ts'
import { createPayLinkQueries } from '../pay-links/queries.ts'
import { receiptRecipients } from '../pay-links/routes.ts'
import { issueAccountPayLink, issuePayLink, openAccountBalance, settleClientPayLinks, type PayLinkContext } from '../pay-links/rules.ts'
import { createWorkstreamQueries } from '../workstream/queries.ts'
import { createBillingQueries } from './queries.ts'

const app = createApp()
const OLD = '2026-01-01T00:00:00.000Z'
const NOW = new Date('2026-12-02T15:00:00.000Z')
const PAY_BASE = 'https://pay.example.com'
const base = '/v1/billing/clients/cl-pat'
const PAYER: BillTo = { name: 'Morgan Payer', addressLines: ['10 Test Lane', 'Plano, TX 75024'], email: 'morgan@example.com', contactKind: 'individual', contactId: 'ind-payer' }

let env: { db: D1Database; sqlite: DatabaseSync }
let sent: EmailInput[]

const run = (sql: string, ...values: Array<string | number | null>) => env.sqlite.prepare(sql).run(...values)
const one = <T,>(sql: string, ...values: string[]) => env.sqlite.prepare(sql).get(...values) as T
const rows = <T,>(sql: string, ...values: string[]) => env.sqlite.prepare(sql).all(...values) as T[]

function seed() {
  for (const id of ['lk_practice_area_miscellaneous', 'lk_matter_status_open', 'lk_party_role_primary_client', 'lk_payment_type_check', 'lk_payment_type_credit_card']) run("INSERT INTO lookup (id, category, value, label) VALUES (?1, CASE WHEN ?1 LIKE 'lk_matter_status%' THEN 'matter_status' ELSE 'test' END, ?1, ?1)", id)
  run(`INSERT INTO individual (id, first_name, last_name, created_at, updated_at) VALUES ('ind-pat', 'Pat', 'Sample', ?1, ?1), ('ind-staff', 'Sam', 'Staffer', ?1, ?1), ('ind-payer', 'Morgan', 'Payer', ?1, ?1)`, OLD)
  run(`INSERT INTO user (id, individual_id, email, password_hash, role) VALUES ('user-staff', 'ind-staff', 'sam@example.com', 'x', 'super_admin')`)
  run(`INSERT INTO employee (id, user_id, staff_code) VALUES ('emp-sam', 'user-staff', 'SS')`)
  run(`INSERT INTO client (id, client_number, client_type, individual_id, display_name, status, created_at, updated_at) VALUES ('cl-pat', '501', 'individual', 'ind-pat', 'Pat Sample', 'active', ?1, ?1)`, OLD)
  run(`INSERT INTO matter (id, matter_number, title, practice_area_lookup_id, status_lookup_id, created_by_user_id, created_at) VALUES ('m-1', '501.1', 'Note change', 'lk_practice_area_miscellaneous', 'lk_matter_status_open', 'user-staff', ?1)`, OLD)
  run(`INSERT INTO matter (id, matter_number, title, practice_area_lookup_id, status_lookup_id, created_by_user_id, created_at) VALUES ('m-2', '501.2', 'Own work', 'lk_practice_area_miscellaneous', 'lk_matter_status_open', 'user-staff', ?1)`, OLD)
  run(`INSERT INTO matter_party (id, matter_id, client_id, party_role_lookup_id, is_primary_client) VALUES ('mp-1', 'm-1', 'cl-pat', 'lk_party_role_primary_client', 1), ('mp-2', 'm-2', 'cl-pat', 'lk_party_role_primary_client', 1)`)
  run(`INSERT INTO individual_contact_method (id, individual_id, contact_type, value, is_primary) VALUES ('icm-pat', 'ind-pat', 'email', 'pat@example.com', 1)`)
}

/** Stand-in Stripe: the succeeded intent the pay Worker would have made for the link. */
const stripeFetch = (async (url: string) => {
  const intentId = /\/v1\/payment_intents\/(pi_[A-Za-z0-9]+)/.exec(String(url))?.[1] ?? ''
  if (String(url).endsWith('/cancel')) return Response.json({ id: intentId, status: 'canceled' })
  const row = one<{ id: string; prid: string; invoice_id: string; paid_amount: number }>('SELECT id, prid, invoice_id, paid_amount FROM payment_request WHERE stripe_payment_intent_id = ?', intentId)
  return Response.json({ id: intentId, status: 'succeeded', amount_received: Math.round(row.paid_amount * 100), livemode: false, metadata: { kr_source: 'krhomebase-billing', kr_invoice_id: row.invoice_id, kr_prid: row.prid, kr_payment_request_id: row.id }, latest_charge: { payment_method_details: { card: { brand: 'visa', last4: '4242' } } } })
}) as unknown as typeof fetch

const payCtx = (): PayLinkContext => ({
  queries: createPayLinkQueries(env.db),
  actor: { userId: 'user-staff', email: 'sam@example.com', role: 'staff', requestId: 'req-pay' },
  environment: 'sandbox',
  baseUrls: { sandbox: PAY_BASE, live: PAY_BASE },
  stripeCredentials: async () => ({ secretKey: 'sk_test_madeUp0123456789', apiVersion: null }),
  stripeFetch,
  now: () => NOW,
})

const mailer: Mailer = {
  sendInvite: async () => ({ sent: false, provider: 'not_configured' }),
  sendEmail: async (input) => {
    sent.push(input)
    return { sent: true, provider: 'google_workspace', messageId: `gm-${sent.length}` }
  },
}

const docCtx = (): DocumentContext => ({
  billing: createBillingQueries(env.db),
  workstream: createWorkstreamQueries(env.db),
  firm: createFirmQueries(env.db),
  docs: createBillingDocumentQueries(env.db),
  storage: documentStorage({ put: async () => null, get: async () => null, delete: async () => undefined } as unknown as DocumentBucket),
  mailer,
  mailReady: () => true,
  pdfEnv: {},
  actor: { userId: 'user-staff', email: 'sam@example.com', role: 'staff', displayName: 'Sam Staffer', requestId: 'req-doc' },
  now: () => NOW,
  payLinks: payCtx(),
})

async function call(method: string, path: string, body?: unknown, role = 'super_admin') {
  clearSessionCache()
  const init: RequestInit = { method, headers: { ...SIGNED_IN_HEADERS, 'content-type': 'application/json' } }
  if (body !== undefined) init.body = JSON.stringify(body)
  return app.request(path, init, signedInEnv(role, { krhomebase: env.db, KR_PAY_SANDBOX_BASE_URL: PAY_BASE, KR_PAY_LIVE_BASE_URL: PAY_BASE, KR_APP_BASE_URL: 'http://localhost:3011' }, 'user-staff'))
}
const dataOf = async <T,>(res: Response) => {
  const body = (await res.json()) as { data?: T; error?: unknown }
  if (!res.ok) throw new Error(JSON.stringify(body.error))
  return body.data as T
}
const record = async () => BillingRecord.parse(await dataOf(await call('GET', base)))

async function draft(amount: number, matterId: string, extra: Record<string, unknown> = {}, invoiceDate = '11/20/2026') {
  const entry = await dataOf<{ id: string }>(await call('POST', `${base}/time-entries`, { matterId, date: invoiceDate, description: 'Drafted the note change', activityCategory: 'Drafting', kind: 'Time', hours: 1, rate: amount, amount, billingStatus: 'Bill Next Invoice', staffId: 'user-staff' }))
  const body = { matterId, invoiceDate, dueDate: '12/20/2026', writeOff: 0, entryIds: [entry.id] }
  const invoice = await dataOf<{ id: string; invoiceNumber: string }>(await call('POST', `${base}/invoices`, { ...body, ...extra }))
  return { ...invoice, body }
}
async function locked(amount: number, matterId: string, extra: Record<string, unknown> = {}, invoiceDate?: string) {
  const invoice = await draft(amount, matterId, extra, invoiceDate)
  expect((await call('POST', `${base}/invoices/${invoice.id}/lock`)).status).toBe(200)
  return invoice
}
const invoiceOf = async (id: string) => (await record()).invoices.find((row) => row.id === id)!
const links = () => rows<{ id: string; invoice_id: string; status: string; link_scope: string }>('SELECT id, invoice_id, status, link_scope FROM payment_request ORDER BY created_at, id')
const issue = async (invoiceId: string) => issuePayLink(payCtx(), { invoice: (await createPayLinkQueries(env.db).invoiceById(invoiceId))!, clientNumber: '501' })
function markPaid(linkId: string, amount: number, intentId = 'pi_madeUp12345678') {
  run(`UPDATE payment_request SET status = 'paid', stripe_payment_intent_id = ?2, paid_amount = ?3, paid_at = '2026-12-02T14:00:00.000Z', payer_email = 'typed@example.com' WHERE id = ?1`, linkId, intentId, amount)
}
const emailBody = { to: ['morgan@example.com'], cc: [], subject: 'Your invoice', message: 'Thank you.\n\nPay online: [[PAY_LINK]]', includePdf: false, includeInvoiceBody: true } as never
const receiptBody = { to: ['morgan@example.com'], cc: [], subject: '', message: '', includePdf: false } as never

beforeEach(() => {
  env = createTestD1({ fullSchema: true })
  seed()
  sent = []
  clearSessionCache()
})

describe('the matter\'s usual payer', () => {
  it('is saved, kept when left out, cleared with null, and starts a new invoice', async () => {
    const saved = await dataOf<MatterSavedData>(await call('PATCH', '/v1/matters/m-1', { title: 'Note change', billTo: PAYER }))
    expect(saved.matter.billTo).toEqual(PAYER)
    expect((await dataOf<MatterSavedData>(await call('PATCH', '/v1/matters/m-1', { title: 'Note change, part 2' }))).matter.billTo).toEqual(PAYER)
    expect((await record()).matters.find((row) => row.id === 'm-1')?.billTo).toEqual(PAYER)

    const fromMatter = await draft(300, 'm-1')
    expect((await invoiceOf(fromMatter.id)).billTo).toEqual(PAYER)
    // Whose account it is does not change, and the payer does not become a client.
    expect(one<{ billed_to_client_id: string }>('SELECT billed_to_client_id FROM invoice WHERE id = ?', fromMatter.id).billed_to_client_id).toBe('cl-pat')
    expect(rows('SELECT id FROM client')).toHaveLength(1)
    // Null on create: the client, whatever the matter says.
    expect((await invoiceOf((await draft(50, 'm-1', { billTo: null })).id)).billTo).toBeNull()
    // Another matter has no payer.
    expect((await invoiceOf((await draft(60, 'm-2')).id)).billTo).toBeNull()

    expect((await dataOf<MatterSavedData>(await call('PATCH', '/v1/matters/m-1', { title: 'Note change', billTo: null }))).matter.billTo).toBeNull()
    // A bill already made keeps its own copy.
    expect((await invoiceOf(fromMatter.id)).billTo).toEqual(PAYER)
    const audit = one<{ new_json: string }>(`SELECT new_json FROM audit_log WHERE target_table = 'matter' AND action = 'UPDATE' ORDER BY created_at LIMIT 1`)
    expect(JSON.parse(audit.new_json)).toMatchObject({ billTo: 'Morgan Payer' })
  })

  it('is taken on a new matter, and a payer without a name or with a bad email is refused', async () => {
    const saved = await dataOf<MatterSavedData>(await call('POST', '/v1/clients/cl-pat/matters', { title: 'Third', billTo: PAYER }))
    expect(saved.matter).toMatchObject({ matterNumber: '501.3', billTo: PAYER })
    for (const bad of [{ ...PAYER, name: ' ' }, { ...PAYER, email: 'nope' }, { ...PAYER, extra: 1 }]) {
      const res = await call('PATCH', '/v1/matters/m-1', { title: 'Note change', billTo: bad })
      expect(res.status).toBe(422)
      expect(ErrorEnvelope.parse(await res.json()).ok).toBe(false)
    }
  })
})

describe('the invoice', () => {
  it('keeps its payer on a save that leaves it out, changes it, clears it, and then closes its open links', async () => {
    const invoice = await draft(300, 'm-1', { billTo: PAYER })
    expect((await call('PATCH', `${base}/invoices/${invoice.id}`, invoice.body)).status).toBe(200)
    expect((await invoiceOf(invoice.id)).billTo).toEqual(PAYER)

    // A link of the old payer, then a change: the link closes.
    run(`UPDATE invoice SET status = 'sent' WHERE id = ?1`, invoice.id)
    const link = await issue(invoice.id)
    run(`UPDATE invoice SET status = 'draft' WHERE id = ?1`, invoice.id)
    expect((await call('PATCH', `${base}/invoices/${invoice.id}`, { ...invoice.body, notes: 'No payer change' })).status).toBe(200)
    expect(links()[0]).toMatchObject({ id: link.id, status: 'open' })
    expect((await call('PATCH', `${base}/invoices/${invoice.id}`, { ...invoice.body, billTo: null })).status).toBe(200)
    expect((await invoiceOf(invoice.id)).billTo).toBeNull()
    expect(links()[0]).toMatchObject({ id: link.id, status: 'revoked' })
  })

  it('says on the register who it is billed to, and locks like any bill', async () => {
    const invoice = await locked(300, 'm-1', { billTo: PAYER })
    const entry = (await record()).ledgerEntries.find((row) => row.invoiceId === invoice.id)!
    expect(entry.description).toContain('billed to Morgan Payer')
    expect(entry.charges).toBe(300)
    expect((await call('PATCH', `${base}/invoices/${invoice.id}`, { ...invoice.body, billTo: null })).status).toBe(409)
    expect((await invoiceOf(invoice.id)).billTo).toEqual(PAYER)
  })

  it('is emailed as "Bill to" the payer and "For" the client, without the client\'s other balances', async () => {
    await locked(1234, 'm-2', {}, '10/01/2026')
    const invoice = await locked(300, 'm-1', { billTo: PAYER })
    const preview = await previewInvoiceEmail(docCtx(), 'cl-pat', invoice.id, emailBody)
    expect(preview.html).toContain('Morgan Payer')
    expect(preview.html).toContain('10 Test Lane')
    expect(preview.html).toContain('For: Pat Sample')
    expect(preview.html).toContain('The page shows this invoice only')
    expect(preview.html).not.toContain('1,234')
    expect(preview.html).not.toContain('your engagement agreement')

    const result = await sendInvoiceEmail(docCtx(), 'cl-pat', invoice.id, emailBody)
    expect(result).toMatchObject({ sent: true, payLinkError: null })
    expect(sent.at(-1)!.text).toContain('Bill to: Morgan Payer\nFor: Pat Sample\n')
    expect(sent.at(-1)!.text).not.toContain('1,234')
    expect(sent.at(-1)!.to).toEqual(['morgan@example.com'])

    // The send dialog is told whom the bill is for.
    const info = await dataOf<BillingEmailInfoData>(await call('GET', `${base}/invoices/${invoice.id}/email`))
    expect(info.billTo).toEqual({ name: 'Morgan Payer', email: 'morgan@example.com' })
    expect(info.recipients.map((row) => row.email)).toEqual(['pat@example.com'])
  })

  it('is never part of the other balances on the client\'s own bill, which prints as before', async () => {
    await locked(777, 'm-1', { billTo: PAYER }, '10/01/2026')
    const own = await locked(200, 'm-2')
    const preview = await previewInvoiceEmail(docCtx(), 'cl-pat', own.id, emailBody)
    expect(preview.html).not.toContain('777')
    expect(preview.html).not.toContain('For: ')
    expect(preview.html).toContain('Pat Sample')
    expect(preview.html).toContain('The page lists every open invoice on your account')
    expect((await dataOf<BillingEmailInfoData>(await call('GET', `${base}/invoices/${own.id}/email`))).billTo).toBeNull()
  })
})

describe('pay links', () => {
  it('keeps the payer\'s link and the client\'s account link apart', async () => {
    const own = await locked(200, 'm-2')
    const theirs = await locked(300, 'm-1', { billTo: PAYER })
    const other = await locked(400, 'm-1', { billTo: { ...PAYER, name: 'Riley Other' } })
    const a = await issue(own.id)
    const b = await issue(theirs.id)
    const c = await issue(other.id)
    expect(links().map((row) => [row.id, row.link_scope, row.status]).sort()).toEqual([[a.id, 'account', 'open'], [b.id, 'invoice', 'open'], [c.id, 'invoice', 'open']].sort())
    // A newer bill to the client replaces only the account link; a re-send of the payer's bill only its own.
    const own2 = await locked(50, 'm-2')
    await issue(own2.id)
    await issue(theirs.id)
    const status = Object.fromEntries(links().map((row) => [row.id, row.status]))
    expect([status[a.id], status[b.id], status[c.id]]).toEqual(['revoked', 'revoked', 'open'])
    expect(links().filter((row) => row.status === 'open')).toHaveLength(3)
    // The database itself allows one open email link for each bill.
    expect(() => run(`UPDATE payment_request SET status = 'open' WHERE id = ?1`, b.id)).toThrow(/UNIQUE/)
    // The list says which kind each link is.
    const listed = await dataOf<{ payLinks: Array<{ id: string; linkScope: string }> }>(await call('GET', `${base}/pay-links`))
    expect(listed.payLinks.find((row) => row.id === c.id)?.linkScope).toBe('invoice')
  })

  it('leaves the bill out of the client\'s account link and balance', async () => {
    await locked(300, 'm-1', { billTo: PAYER })
    expect(await openAccountBalance(payCtx(), 'cl-pat')).toBe(0)
    expect(await issueAccountPayLink(payCtx(), 'cl-pat', '501')).toBeNull()
    await locked(80, 'm-2')
    expect((await issueAccountPayLink(payCtx(), 'cl-pat', '501'))?.balance).toBe(80)
  })

  it('a paid link waiting to post blocks only links of its own kind', async () => {
    const own = await locked(200, 'm-2')
    const theirs = await locked(300, 'm-1', { billTo: PAYER })
    markPaid((await issue(own.id)).id, 200)
    await expect(issue(theirs.id)).resolves.toBeTruthy()
    await expect(issue(own.id)).rejects.toMatchObject({ code: 'VALIDATION_PAY_LINK_PAYMENT_PENDING_POST' })
  })

  it('posts the payer\'s money to that bill only, names the payer, and leaves any rest for review', async () => {
    const own = await locked(200, 'm-2', {}, '09/01/2026')
    const theirs = await locked(300, 'm-1', { billTo: PAYER })
    const link = await issue(theirs.id)
    markPaid(link.id, 350)
    expect(await settleClientPayLinks(payCtx(), 'cl-pat')).toMatchObject({ posted: 1, failed: 0 })
    expect(one('SELECT status, balance_due FROM invoice WHERE id = ?', theirs.id)).toEqual({ status: 'paid', balance_due: 0 })
    expect(one('SELECT status, balance_due FROM invoice WHERE id = ?', own.id)).toEqual({ status: 'sent', balance_due: 200 })
    expect(one('SELECT amount, unapplied_amount, payer_name, client_id FROM payment')).toEqual({ amount: 350, unapplied_amount: 50, payer_name: 'Morgan Payer', client_id: 'cl-pat' })
  })

  it('posts the client\'s money to the client\'s bills only, with no payer name', async () => {
    const theirs = await locked(300, 'm-1', { billTo: PAYER }, '09/01/2026')
    const own = await locked(200, 'm-2')
    markPaid((await issue(own.id)).id, 200)
    await settleClientPayLinks(payCtx(), 'cl-pat')
    expect(one('SELECT status, balance_due FROM invoice WHERE id = ?', theirs.id)).toEqual({ status: 'sent', balance_due: 300 })
    expect(one('SELECT unapplied_amount, payer_name FROM payment')).toEqual({ unapplied_amount: 0, payer_name: null })
  })
})

describe('payments and receipts', () => {
  const pay = async (invoiceId: string, amount: number, extra: Record<string, unknown> = {}) =>
    dataOf<{ id: string }>(await call('POST', `${base}/payments`, { invoiceAllocations: [{ invoiceId, amount }], amount, receivedDate: '11/25/2026', paymentType: 'Check', referenceNumber: '1001', ...extra }))
  const receiptOf = async (paymentId: string) => {
    const data = await record()
    return receiptFromRecord(data.payments.find((row) => row.id === paymentId)!, data, buildFirm())
  }
  const buildFirm = () => ({}) as Parameters<typeof receiptFromRecord>[2]

  it('names the payer on a payment by hand, and the receipt is from the payer on behalf of the client', async () => {
    const theirs = await locked(300, 'm-1', { billTo: PAYER })
    await locked(900, 'm-2')
    const payment = await pay(theirs.id, 100)
    expect((await record()).payments[0]!.payerName).toBe('Morgan Payer')
    expect(await receiptOf(payment.id)).toMatchObject({ receivedFrom: { name: 'Morgan Payer', addressLines: PAYER.addressLines }, onBehalfOf: 'Pat Sample', invoiceBalanceAfter: 200 })

    const info = await receiptEmailInfo(docCtx(), 'cl-pat', payment.id)
    expect(info).toMatchObject({ billTo: { name: 'Morgan Payer', email: 'morgan@example.com' }, details: { receivedFrom: 'Morgan Payer', onBehalfOf: 'Pat Sample' } })
    expect(info.defaultMessage).toContain('Dear Morgan Payer')

    const preview = await previewReceiptEmail(docCtx(), 'cl-pat', payment.id, receiptBody)
    expect(preview.html).toContain('Balance remaining on this invoice')
    expect(preview.html).not.toContain('900')
    // What is left gets a link for this bill only.
    const result = await sendReceiptEmail(docCtx(), 'cl-pat', payment.id, receiptBody)
    expect(result.payLinkPrid).toBeTruthy()
    expect(links()).toEqual([expect.objectContaining({ invoice_id: theirs.id, link_scope: 'invoice', status: 'open' })])
    expect(sent.at(-1)!.html).toContain('$200.00')
    expect(sent.at(-1)!.text).toContain('On behalf of: Pat Sample')
    expect(sent.at(-1)!.text).not.toContain('900')

    // Paid in full: no link, though the client still owes on another bill.
    const rest = await pay(theirs.id, 200)
    expect((await sendReceiptEmail(docCtx(), 'cl-pat', rest.id, receiptBody)).payLinkPrid).toBeNull()
  })

  it('takes a typed payer, and the client when the client pays the bill after all', async () => {
    const theirs = await locked(300, 'm-1', { billTo: PAYER })
    const typed = await pay(theirs.id, 100, { payerName: ' The Payer Trust ' })
    expect(await receiptOf(typed.id)).toMatchObject({ receivedFrom: { name: 'The Payer Trust', addressLines: [] }, onBehalfOf: 'Pat Sample' })
    const client = await pay(theirs.id, 100, { payerName: 'Pat Sample' })
    expect(await receiptOf(client.id)).toMatchObject({ receivedFrom: { name: 'Pat Sample' }, onBehalfOf: null })
  })

  it('leaves an ordinary payment as it was', async () => {
    const own = await locked(200, 'm-2')
    const payment = await pay(own.id, 50)
    expect((await record()).payments[0]!.payerName).toBeNull()
    expect(await receiptOf(payment.id)).toMatchObject({ receivedFrom: { name: 'Pat Sample' }, onBehalfOf: null })
    expect((await receiptEmailInfo(docCtx(), 'cl-pat', payment.id)).billTo).toBeNull()
    await sendReceiptEmail(docCtx(), 'cl-pat', payment.id, receiptBody)
    expect(sent.at(-1)!.html).toContain('Balance remaining on your account')
  })
})

describe('the automatic receipt of a paid link', () => {
  it('goes to the payer, never to the client', async () => {
    const theirs = await locked(300, 'm-1', { billTo: PAYER })
    const link = await issue(theirs.id)
    const row = (await createPayLinkQueries(env.db).linkById(link.id))!
    expect(await receiptRecipients(docCtx(), row)).toEqual(['morgan@example.com'])
    // No email on the bill: nobody, not the client.
    run(`UPDATE invoice SET bill_to_json = json_set(bill_to_json, '$.email', NULL) WHERE id = ?1`, theirs.id)
    expect(await receiptRecipients(docCtx(), row)).toEqual([])
    // An account link still falls back to the client.
    const own = await locked(200, 'm-2')
    const ownRow = (await createPayLinkQueries(env.db).linkById((await issue(own.id)).id))!
    expect(await receiptRecipients(docCtx(), ownRow)).toEqual(['pat@example.com'])
  })
})
