// file: apps/api/src/features/pay-links/payPage.test.ts
/**
 * The payment page (`workers/d1-workers/kr-pay-worker`) and Bill to (the requester, Dec 2, 2026, migration 096): the
 * Worker's own code, run against an in-memory Schema 9.0 with a stand-in Stripe. Made-up people and amounts only. Checks
 * that a link on a bill titled to someone else shows and charges only that bill, under the payer's name, and that the
 * client's account link never lists that bill. The Worker is loaded by path at run time: the API's code does not import it
 * (AGENTS.md, "Dependency direction"), and `workers/` is not type checked by `pnpm check`.
 *
 * Run: pnpm --dir apps/api exec vitest run src/features/pay-links/payPage.test.ts
 */

import type { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createTestD1 } from '../../../test/fakes.ts'
import { encryptPaymentProviderSecret, loadKek, paymentProviderAad } from '../payment-providers/crypto.ts'
import { createPayLinkQueries } from './queries.ts'
import { issuePayLink, type PayLinkContext } from './rules.ts'

const WORKER_PATH = fileURLToPath(new URL('../../../../../workers/d1-workers/kr-pay-worker/kr-pay-worker.ts', import.meta.url).href)
const PAY_BASE = 'https://pay.example.com'
/** A made-up 32-byte key, base64 (test only, not a secret). */
const TEST_KEK = btoa(String.fromCharCode(...Array.from({ length: 32 }, (_, index) => index + 1)))
const BILL_TO = JSON.stringify({ name: 'Morgan Payer', addressLines: [], email: 'morgan@example.com', contactKind: null, contactId: null })

type Worker = { fetch(request: Request, env: unknown, ctx: unknown): Promise<Response> }
let worker: Worker
let env: { db: D1Database; sqlite: DatabaseSync }
let intentForms: URLSearchParams[]
const run = (sql: string, ...values: Array<string | number | null>) => env.sqlite.prepare(sql).run(...values)

const ctx = (): PayLinkContext => ({
  queries: createPayLinkQueries(env.db),
  actor: { userId: 'user-staff', email: 'sam@example.com', role: 'staff', requestId: 'req-pay' },
  environment: 'sandbox',
  baseUrls: { sandbox: PAY_BASE, live: PAY_BASE },
  stripeCredentials: async () => ({ secretKey: 'sk_test_madeUp0123456789', apiVersion: null }),
  now: () => new Date(),
})
function addInvoice(id: string, number: string, amount: number, date: string, billTo: string | null) {
  run(
    `INSERT INTO invoice (id, matter_id, billed_to_client_id, invoice_number, invoice_date, due_date, subtotal_amount, total_amount, balance_due, status, ivid, bill_to_json)
     VALUES (?1, 'm-1', 'cl-pat', ?2, ?3, '2099-01-01', ?4, ?4, ?4, 'sent', ?5, ?6)`,
    id, number, date, amount, `IVID${number}`, billTo,
  )
}
const link = async (invoiceId: string) => issuePayLink(ctx(), { invoice: (await createPayLinkQueries(env.db).invoiceById(invoiceId))!, clientNumber: '501' })
const visit = async (url: string, init?: RequestInit) => {
  const res = await worker.fetch(new Request(url, init), { KR_PAY_D1: env.db, KR_PAYMENT_PROVIDER_KEK: TEST_KEK, KR_PAY_ENVIRONMENT: 'sandbox' }, { waitUntil: () => undefined, passThroughOnException: () => undefined })
  return { status: res.status, text: await res.text() }
}
const intent = (url: string, amount?: string) => visit(`${url}/intent`, { method: 'POST', body: JSON.stringify({ name: 'Morgan Payer', email: 'm@example.com', ...(amount ? { amount } : {}) }) })

beforeEach(async () => {
  worker = ((await import(/* @vite-ignore */ WORKER_PATH)) as { default: Worker }).default
  env = createTestD1({ fullSchema: true })
  intentForms = []
  for (const id of ['lk_practice_area_miscellaneous', 'lk_matter_status_open']) run("INSERT INTO lookup (id, category, value, label) VALUES (?1, 'test', ?1, ?1)", id)
  run(`INSERT INTO user (id, email, password_hash, role) VALUES ('user-staff', 'sam@example.com', 'x', 'staff')`)
  run(`INSERT INTO client (id, client_number, client_type, display_name) VALUES ('cl-pat', '501', 'group', 'Pat Sample')`)
  run(`INSERT INTO matter (id, matter_number, title, practice_area_lookup_id, status_lookup_id, created_by_user_id) VALUES ('m-1', '501.1', 'Note change', 'lk_practice_area_miscellaneous', 'lk_matter_status_open', 'user-staff')`)
  addInvoice('inv-own', '101', 900, '2026-01-01', null)
  addInvoice('inv-own2', '102', 50, '2026-02-01', null)
  addInvoice('inv-payer', '201', 300, '2026-03-01', BILL_TO)
  addInvoice('inv-other', '202', 77, '2026-03-02', BILL_TO)
  const kek = await loadKek(TEST_KEK)
  run(
    `INSERT INTO payment_provider (id, provider, environment, is_enabled, publishable_key, secret_key_ciphertext) VALUES ('pp-sandbox', 'stripe', 'sandbox', 1, 'pk_test_madeUp0123456789', ?1)`,
    await encryptPaymentProviderSecret(kek, 'sk_test_madeUp0123456789', paymentProviderAad('stripe', 'sandbox', 'secret_key')),
  )
  vi.stubGlobal('fetch', async (_url: string, init?: RequestInit) => {
    if (init?.method === 'POST') intentForms.push(new URLSearchParams(String(init.body ?? '')))
    return Response.json({ id: `pi_madeUp1234567${intentForms.length}`, client_secret: 'pi_secret_test', status: 'requires_payment_method', amount: Number(intentForms.at(-1)?.get('amount') ?? 0) })
  })
})
afterEach(() => {
  vi.unstubAllGlobals()
})

describe('the payment page', () => {
  it('shows the payer only their own bill, under their name', async () => {
    const payer = await link('inv-payer')
    const page = await visit(payer.url)
    expect(page.status).toBe(200)
    expect(page.text).toContain('Invoice #201')
    expect(page.text).toContain('M. Payer')
    expect(page.text).toContain('data-due-cents="30000"')
    for (const hidden of ['Invoice #101', 'Invoice #102', 'Invoice #202', 'Pat', 'Sample', '$900', '$1,250']) expect(page.text).not.toContain(hidden)
    // It stays open when the client gets another bill.
    await link('inv-own2')
    expect((await visit(payer.url)).text).toContain('Invoice #201')
  })

  it('shows the client their own bills, never the payer\'s', async () => {
    const page = await visit((await link('inv-own')).url)
    expect(page.text).toContain('Invoice #101')
    expect(page.text).toContain('Invoice #102')
    expect(page.text).toContain('P. Sample')
    expect(page.text).toContain('data-due-cents="95000"')
    for (const hidden of ['Invoice #201', 'Invoice #202', 'Payer']) expect(page.text).not.toContain(hidden)
  })

  it('charges the payer at most what is due on that bill, and says so to Stripe', async () => {
    const { url } = await link('inv-payer')
    const over = await intent(url, '300.01')
    expect(over.status).toBe(422)
    expect(intentForms).toHaveLength(0)
    const full = await intent(url)
    expect(full.status).toBe(200)
    expect(intentForms[0]!.get('amount')).toBe('30000')
    expect(intentForms[0]!.get('metadata[kr_scope]')).toBe('invoice')
    expect(intentForms[0]!.get('metadata[kr_invoice_id]')).toBe('inv-payer')
    const own = await intent((await link('inv-own')).url)
    expect(own.status).toBe(200)
    expect(intentForms.at(-1)!.get('amount')).toBe('95000')
    expect(intentForms.at(-1)!.get('metadata[kr_scope]')).toBe('account')
  })

  it('counts money paid but not posted yet only toward the bills of the same kind of link', async () => {
    const own = await link('inv-own')
    const payer = await link('inv-payer')
    run(`UPDATE payment_request SET status = 'paid', paid_amount = 100, paid_at = '2026-12-02T14:00:00.000Z' WHERE id = ?1`, own.id)
    const page = await visit(payer.url)
    expect(page.text).toContain('data-due-cents="30000"')
    expect(page.text).not.toContain('Online payments processing')
    // The other bill's payment does not count on this one either; another link of the same bill does.
    const print = await issuePayLink(ctx(), { invoice: (await createPayLinkQueries(env.db).invoiceById('inv-payer'))!, clientNumber: '501', source: 'print' })
    run(`UPDATE payment_request SET status = 'paid', paid_amount = 40, paid_at = '2026-12-02T14:00:00.000Z' WHERE id = ?1`, print.id)
    expect((await visit(payer.url)).text).toContain('data-due-cents="26000"')
  })

  it('tells the payer when the bill is paid, without the client\'s account', async () => {
    const { url } = await link('inv-payer')
    run(`UPDATE invoice SET status = 'paid', balance_due = 0 WHERE id = 'inv-payer'`)
    const page = await visit(url)
    expect(page.text).toContain('This invoice has no balance due')
    expect(page.text).not.toContain('Pat')
  })
})
