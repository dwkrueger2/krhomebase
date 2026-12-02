// file: packages/documents/src/billTo.test.tsx
/**
 * Bill to (the requester, Dec 2, 2026): a bill titled to someone who is not the client, on paper and in email. The bill
 * says "Bill to" the payer and "For" the client and never carries the client's other balances; the receipt is from the
 * payer on behalf of the client; a bill to the client prints as before. Made-up people and amounts only.
 *
 * Run: pnpm --dir packages/documents exec vitest run src/billTo.test.tsx
 */

import type { BillTo, BillingInvoice } from '@krhomebase/contracts'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { BILL_TO_INVOICE_FINE_PRINT, accountAmountsForInvoice, buildInvoiceReportData, DEFAULT_INVOICE_FINE_PRINT } from './invoiceData.ts'
import { buildInvoiceEmailHtml, buildInvoiceEmailText } from './invoiceEmail.ts'
import InvoiceReportOption1 from './InvoiceReportOption1.tsx'
import InvoiceReportOption2 from './InvoiceReportOption2.tsx'
import { buildLetterhead } from './letterhead.ts'
import PaymentReceiptReport from './PaymentReceiptReport.tsx'
import { payerOfPayment, paymentDetailsFor, receiptFromRecord, refundNoticeFromRecord } from './receiptData.ts'
import { buildReceiptEmailHtml, buildReceiptEmailText } from './receiptEmail.ts'
import { SAMPLE_FIRM_PROFILE } from './sampleData.ts'

const TX = buildLetterhead(SAMPLE_FIRM_PROFILE)
const PAYER: BillTo = { name: 'Morgan <Payer> Trust', addressLines: ['10 Test Lane', 'Plano, TX 75024'], email: 'morgan@example.com', contactKind: 'individual', contactId: 'ind-1' }

const invoice = (over: Partial<BillingInvoice> = {}): BillingInvoice => ({
  id: 'inv-2',
  matterId: 'm-1',
  matterNumber: '120.1',
  invoiceNumber: '42',
  dateInvoiced: '01/15/2026',
  dueDate: '',
  clientLabel: 'Ellison, Margaret',
  amountDue: 500,
  writeOff: 0,
  ivid: 'ABC1234',
  locked: true,
  status: 'Unpaid',
  entryIds: [],
  ...over,
})
const older = invoice({ id: 'inv-1', invoiceNumber: '41', dateInvoiced: '01/01/2026', amountDue: 1234 })
const report = (row: BillingInvoice, accountInvoices: BillingInvoice[]) => buildInvoiceReportData({ invoice: row, entries: [], clientNumber: '120', letterhead: TX, accountInvoices, billToAddressLines: ['1 Client Road'] })

describe('the invoice', () => {
  it('is titled to the payer, for the client, with the payer\'s address', () => {
    const data = report(invoice({ billTo: PAYER }), [older])
    expect(data.billTo).toEqual({ name: PAYER.name, addressLines: PAYER.addressLines, email: 'morgan@example.com' })
    expect(data).toMatchObject({ forClient: 'Ellison, Margaret', finePrint: BILL_TO_INVOICE_FINE_PRINT, otherOutstandingBalances: null })
    for (const Template of [InvoiceReportOption1, InvoiceReportOption2]) {
      const html = renderToStaticMarkup(<Template data={data} />)
      expect(html).toContain('Morgan &lt;Payer&gt; Trust')
      expect(html).toContain('10 Test Lane')
      expect(html).toContain('For: Ellison, Margaret')
      expect(html).not.toContain('1 Client Road')
      expect(html).not.toContain('1,234')
    }
    const html = buildInvoiceEmailHtml({ report: data, message: 'Hello' })
    expect(html).toContain('For: Ellison, Margaret')
    expect(html).toContain('Morgan &lt;Payer&gt; Trust')
    expect(html).not.toContain('1,234')
    expect(buildInvoiceEmailText({ report: data, message: 'Hello' })).toContain('Bill to: Morgan <Payer> Trust\nFor: Ellison, Margaret\nMatter: 120.1')
  })

  it('never counts in the other balances on the client\'s own bill', () => {
    expect(accountAmountsForInvoice(invoice(), [older, invoice({ id: 'inv-0', dateInvoiced: '01/02/2026', amountDue: 77, billTo: PAYER })], 500).otherOutstandingBalances).toBe(1234)
    expect(accountAmountsForInvoice(invoice({ billTo: PAYER }), [older], 500).otherOutstandingBalances).toBeNull()
  })

  it('to the client prints as before', () => {
    for (const row of [invoice(), invoice({ billTo: null })]) {
      const data = report(row, [older])
      expect(data).toMatchObject({ billTo: { name: 'Ellison, Margaret', addressLines: ['1 Client Road'] }, forClient: null, finePrint: DEFAULT_INVOICE_FINE_PRINT, otherOutstandingBalances: 1234 })
      expect(renderToStaticMarkup(<InvoiceReportOption1 data={data} />)).not.toContain('invoice-for-client')
      expect(buildInvoiceEmailText({ report: data, message: 'Hello' })).toContain('Bill to: Ellison, Margaret\nMatter: 120.1')
    }
  })
})

describe('the receipt and the refund notice', () => {
  const payment = { id: 'pay-1', paymentNumber: 'PAY-1', invoiceId: 'inv-2', invoiceNumber: '42', invoiceIvid: 'ABC1234', matterId: 'm-1', matterNumber: '120.1', receivedDate: '01/20/2026', amount: 100, paymentType: 'Check', referenceNumber: '1001', memo: '', writeOff: 0, sourceSystem: null, payerName: PAYER.name }
  const record = (billTo: BillTo | null) => ({ client: { displayName: 'Ellison, Margaret', clientNumber: '120' }, matters: [{ id: 'm-1', matterNumber: '120.1', title: 'Note change' }], invoices: [{ id: 'inv-2', invoiceNumber: '42', ivid: 'ABC1234', amountDue: 400, billTo }] })

  it('is from the payer, on behalf of the client', () => {
    const receipt = receiptFromRecord(payment, record(PAYER), TX)
    expect(receipt).toMatchObject({ receivedFrom: { name: PAYER.name, addressLines: PAYER.addressLines }, onBehalfOf: 'Ellison, Margaret' })
    expect(paymentDetailsFor(receipt)).toMatchObject({ receivedFrom: PAYER.name, onBehalfOf: 'Ellison, Margaret' })
    expect(renderToStaticMarkup(<PaymentReceiptReport data={receipt} />)).toContain('On behalf of: Ellison, Margaret')
    const payLink = { url: 'https://pay.example.com/p/x', displayUrl: 'pay.example.com/p/x', balance: 400, expires: 'January 1, 2099', invoiceOnly: true }
    const html = buildReceiptEmailHtml({ receipt, message: 'Hello', payLink })
    expect(html).toContain('Balance remaining on this invoice')
    expect(html).not.toContain('your account')
    const text = buildReceiptEmailText({ receipt, message: 'Hello', payLink })
    expect(text).toContain('On behalf of: Ellison, Margaret')
    expect(text).toContain('this invoice only')
  })

  it('names any payer, with an address only when it is the one on the bill', () => {
    expect(payerOfPayment(payment, record(PAYER))).toEqual({ name: PAYER.name, addressLines: PAYER.addressLines, email: 'morgan@example.com' })
    expect(payerOfPayment({ ...payment, payerName: 'Someone Else' }, record(PAYER))).toEqual({ name: 'Someone Else', addressLines: [], email: null })
    expect(payerOfPayment({ ...payment, payerName: 'Ellison, Margaret' }, record(PAYER))).toBeNull()
    expect(payerOfPayment({ ...payment, payerName: null }, record(PAYER))).toBeNull()
  })

  it('of the client\'s own payment prints as before', () => {
    const receipt = receiptFromRecord({ ...payment, payerName: null }, record(null), TX)
    expect(receipt).toMatchObject({ receivedFrom: { name: 'Ellison, Margaret', addressLines: [] }, onBehalfOf: null })
    expect(renderToStaticMarkup(<PaymentReceiptReport data={receipt} />)).not.toContain('receipt-on-behalf-of')
    expect(buildReceiptEmailText({ receipt, message: 'Hello' })).not.toContain('On behalf of')
  })

  it('writes the refund notice to the payer', () => {
    const refund = { id: 're_1', status: 'succeeded', amount: 100, reference: null, referenceType: null, referenceStatus: null, refundedAt: null }
    const voided = { ...payment, voided: true, voidedAt: '2026-01-21', refund }
    expect(refundNoticeFromRecord(voided, record(PAYER), TX)?.clientName).toBe(PAYER.name)
    expect(refundNoticeFromRecord({ ...voided, payerName: null }, record(null), TX)?.clientName).toBe('Ellison, Margaret')
  })
})
