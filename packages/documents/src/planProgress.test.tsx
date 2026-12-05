// file: packages/documents/src/planProgress.test.tsx
/**
 * Billing plans on the invoice (the requester's plan, approved Dec 4, 2026; repository patch 116): an invoice that
 * bills part of a plan prints each part as a flat-fee line of the part's amount, and the plan's progress (every line,
 * what earlier invoices billed, what this one bills, what is left) on paper and in the email. The requester's story,
 * made-up names: Phase I $4,500, Phase II $1,500, Phase III $1,850; the second invoice bills $825 of Phase I.
 *
 * Run: pnpm --dir packages/documents exec vitest run src/planProgress.test.tsx
 */

import type { BillingInvoice, BillingInvoicePlanPart, BillingPlan } from '@krhomebase/contracts'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import InvoiceReportOption1 from './InvoiceReportOption1.tsx'
import InvoiceReportOption2 from './InvoiceReportOption2.tsx'
import { invoiceReportFromRecord } from './invoiceData.ts'
import { buildInvoiceEmailHtml, buildInvoiceEmailText } from './invoiceEmail.ts'
import { buildLetterhead } from './letterhead.ts'
import { SAMPLE_FIRM_PROFILE } from './sampleData.ts'

const TX = buildLetterhead(SAMPLE_FIRM_PROFILE)

const part = (planLineId: string, over: Partial<BillingInvoicePlanPart> = {}): BillingInvoicePlanPart => ({
  planId: 'bpl-1',
  planTitle: 'Estate plan and LLC work',
  planLineId,
  timeEntryId: `te-${planLineId}`,
  label: 'Phase I - Exhibit A',
  description: 'Estate plan',
  date: '01/05/2026',
  staffId: 's-1',
  amount: 825,
  fee: 4500,
  billedBefore: 3675,
  remainingAfter: 0,
  ...over,
})

const PLAN: Pick<BillingPlan, 'id' | 'title' | 'lines'> = {
  id: 'bpl-1',
  title: 'Estate plan and LLC work',
  lines: [
    { id: 'a', timeEntryId: 'te-a', label: 'Phase I - Exhibit A', order: 0, description: 'Estate plan', fee: 4500, billed: 4500, remaining: 0, parts: [
      { invoiceId: 'inv-1', invoiceNumber: '41', dateInvoiced: '01/10/2026', amount: 3675, locked: true },
      { invoiceId: 'inv-2', invoiceNumber: '42', dateInvoiced: '02/10/2026', amount: 825, locked: false },
    ] },
    { id: 'b', timeEntryId: 'te-b', label: 'Phase II - Exhibit B', order: 1, description: 'LLC agreements', fee: 1500, billed: 1000, remaining: 500, parts: [
      { invoiceId: 'inv-3', invoiceNumber: '43', dateInvoiced: '03/10/2026', amount: 1000, locked: false },
    ] },
    { id: 'c', timeEntryId: 'te-c', label: 'Phase III - Exhibit C', order: 2, description: 'New LLC', fee: 1850, billed: 0, remaining: 1850, parts: [] },
  ],
}

const INVOICE: BillingInvoice & { entryIds: string[] } = {
  id: 'inv-2',
  matterId: 'm-1',
  matterNumber: '120.1',
  invoiceNumber: '42',
  dateInvoiced: '02/10/2026',
  dueDate: '',
  clientLabel: 'Ellison, Margaret',
  amountDue: 825,
  writeOff: 0,
  ivid: 'ABC1234',
  locked: false,
  status: 'Unpaid',
  entryIds: [],
  planParts: [part('a')],
}

describe('billing plan on the invoice', () => {
  const report = invoiceReportFromRecord({ invoice: INVOICE, entries: [], clientNumber: '120', staffOptions: [], letterhead: TX, billingPlans: [PLAN] })

  it('prints each part as a flat-fee line of the part, not the whole fee', () => {
    expect(report.lines).toHaveLength(1)
    expect(report.lines[0]).toMatchObject({ kind: 'Flat Fee', amount: 825, description: 'Phase I - Exhibit A: Estate plan (part of 4,500.00)' })
    expect(report.professionalFeesAndCosts).toBe(825)
    expect(report.balanceDue).toBe(825)
  })

  it('lists every line of the plan as of this invoice: a later invoice does not count yet', () => {
    expect(report.planProgress).toHaveLength(1)
    const progress = report.planProgress![0]!
    expect(progress.rows.map((row) => [row.label, row.billedBefore, row.thisInvoice, row.remaining])).toEqual([
      ['Phase I - Exhibit A', 3675, 825, 0],
      // Invoice 43 (Phase II) is dated after this one, so it is not "billed before".
      ['Phase II - Exhibit B', 0, 0, 1500],
      ['Phase III - Exhibit C', 0, 0, 1850],
    ])
    expect(progress).toMatchObject({ fee: 7850, notYetBilled: 3350, billedToDate: 4500 })
  })

  it('without the plans lists only the lines billed here; with no parts prints no progress', () => {
    const alone = invoiceReportFromRecord({ invoice: INVOICE, entries: [], clientNumber: '120', staffOptions: [], letterhead: TX })
    expect(alone.planProgress![0]!.rows).toHaveLength(1)
    const plain = invoiceReportFromRecord({ invoice: { ...INVOICE, planParts: undefined }, entries: [], clientNumber: '120', staffOptions: [], letterhead: TX, billingPlans: [PLAN] })
    expect(plain.planProgress).toBeUndefined()
  })

  // Repository patch 118: an invoice that bills a plan prints as the Billing Plan invoice (planInvoice.test.tsx), which
  // lists every phase with the plan's figures in place of the progress table.
  it('prints the plan on both invoice options and in the email, as the plan invoice', () => {
    for (const Template of [InvoiceReportOption1, InvoiceReportOption2]) {
      const html = renderToStaticMarkup(<Template data={report} />)
      expect(html).toContain('data-kr-element="plan-invoice-table"')
      expect(html).not.toContain('data-kr-element="invoice-plan-progress-table"')
      expect(html).toContain('Phase III - Exhibit C')
      expect(html).toContain('not part of the balance due')
    }
    expect(buildInvoiceEmailHtml({ report, message: 'Hello' })).toContain('Remaining on the plan after this invoice')
    expect(buildInvoiceEmailText({ report, message: 'Hello' })).toContain('BILLING PLAN: Estate plan and LLC work')
    const plain = invoiceReportFromRecord({ invoice: { ...INVOICE, planParts: [] }, entries: [], clientNumber: '120', staffOptions: [], letterhead: TX })
    expect(renderToStaticMarkup(<InvoiceReportOption1 data={plain} />)).not.toContain('invoice-plan-progress')
  })
})
