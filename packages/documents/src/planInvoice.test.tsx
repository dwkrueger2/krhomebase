// file: packages/documents/src/planInvoice.test.tsx
/**
 * Billing Plan invoices (repository patch 118; the requester, Dec 4, 2026): an invoice that bills a plan, as a whole
 * or by phase, prints and emails as the plan invoice: the requester's opening sentences, each plan's phases and
 * figures, only the other lines itemized, and a closing note. Made-up names and figures: a $9,000 engagement billed
 * $3,000 on an earlier invoice and $3,000 on this one, with one hourly entry beside it.
 *
 * Run: pnpm --dir packages/documents exec vitest run src/planInvoice.test.tsx
 */

import type { BillingInvoice, BillingInvoicePlanAmount, BillingPlan, BillingTimeEntry } from '@krhomebase/contracts'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import InvoiceReportOption1 from './InvoiceReportOption1.tsx'
import InvoiceReportOption2 from './InvoiceReportOption2.tsx'
import { PLAN_INVOICE_INTRO, invoiceReportFromRecord } from './invoiceData.ts'
import { buildInvoiceEmailHtml, buildInvoiceEmailText } from './invoiceEmail.ts'
import { buildLetterhead } from './letterhead.ts'
import { SAMPLE_FIRM_PROFILE } from './sampleData.ts'

const TX = buildLetterhead(SAMPLE_FIRM_PROFILE)

const PLAN: Pick<BillingPlan, 'id' | 'title' | 'lines' | 'wholeParts'> = {
  id: 'bpl-9',
  title: 'Estate planning engagement',
  lines: [
    { id: 'a', timeEntryId: 'te-a', label: 'Phase I', order: 0, description: 'Trust and will', fee: 6000, billed: 0, remaining: 6000, parts: [] },
    { id: 'b', timeEntryId: 'te-b', label: 'Phase II', order: 1, description: 'Funding', fee: 3000, billed: 0, remaining: 3000, parts: [] },
  ],
  wholeParts: [
    { invoiceId: 'inv-1', invoiceNumber: '51', dateInvoiced: '01/10/2026', amount: 3000, locked: true },
    { invoiceId: 'inv-2', invoiceNumber: '52', dateInvoiced: '02/10/2026', amount: 3000, locked: false },
  ],
}

const AMOUNT: BillingInvoicePlanAmount = { planId: 'bpl-9', planTitle: 'Estate planning engagement', amount: 3000, fee: 9000, billedBefore: 3000, remainingAfter: 3000 }

const HOURLY: BillingTimeEntry = {
  id: 'te-h',
  matterId: 'm-1',
  date: '02/05/2026',
  matterNumber: '130.1',
  description: 'Call about the deed',
  activityCategory: 'General',
  kind: 'Time',
  hours: 0.5,
  rate: 300,
  amount: 150,
  billingStatus: 'Billed',
  staffId: 's-1',
  staff: 'Sam',
  staffCode: 'SS',
  internalTimeTracked: false,
  bcid: 'BC12345',
  invoiceId: 'inv-2',
}

const INVOICE: BillingInvoice & { entryIds: string[] } = {
  id: 'inv-2',
  matterId: 'm-1',
  matterNumber: '130.1',
  invoiceNumber: '52',
  dateInvoiced: '02/10/2026',
  dueDate: '',
  clientLabel: 'Example, Avery',
  amountDue: 3150,
  writeOff: 0,
  ivid: 'XYZ9876',
  locked: false,
  status: 'Unpaid',
  entryIds: ['te-h'],
  planAmounts: [AMOUNT],
}

describe('Billing Plan invoice', () => {
  const report = invoiceReportFromRecord({ invoice: INVOICE, entries: [HOURLY], clientNumber: '130', staffOptions: [], letterhead: TX, billingPlans: [PLAN] })

  it('keeps the whole amount as a line, so the totals include it', () => {
    expect(report.lines[0]).toMatchObject({ kind: 'Flat Fee', amount: 3000, description: 'Billing plan: Estate planning engagement' })
    expect(report.professionalFeesAndCosts).toBe(3150)
  })

  it('builds the plan section from the API figures, with the other lines apart', () => {
    const section = report.planInvoice!
    expect(section.intro).toBe(PLAN_INVOICE_INTRO)
    expect(section.intro).toBe('The invoice for the services are listed below. You have been set up on a Billing Plan according to the terms of your Engagement Agreement.')
    expect(section.plans).toHaveLength(1)
    expect(section.plans[0]).toMatchObject({ fee: 9000, billedBefore: 3000, thisInvoice: 3000, remainingAfter: 3000, byPhase: false })
    expect(section.plans[0]!.phases.map((phase) => phase.label)).toEqual(['Phase I', 'Phase II'])
    expect(section.otherLines.map((line) => line.description)).toEqual(['Call about the deed'])
    expect(section.otherTotal).toBe(150)
  })

  it('prints the plan invoice on both options: intro, plan, other services, note; no progress table', () => {
    for (const Template of [InvoiceReportOption1, InvoiceReportOption2]) {
      const html = renderToStaticMarkup(<Template data={report} />)
      expect(html).toContain('Billing plan invoice')
      expect(html).toContain('data-kr-element="plan-invoice-intro"')
      expect(html).toContain('Remaining on the plan after this invoice')
      expect(html).toContain('Call about the deed')
      expect(html).not.toContain('>Billing plan: Estate planning engagement<')
      expect(html).toContain('data-kr-element="plan-invoice-note"')
      expect(html).not.toContain('invoice-plan-progress')
    }
    expect(renderToStaticMarkup(<InvoiceReportOption1 data={report} />)).toContain('Other services')
  })

  it('leaves out the itemized table when every line is on the plan', () => {
    const alone = invoiceReportFromRecord({ invoice: { ...INVOICE, entryIds: [] }, entries: [], clientNumber: '130', staffOptions: [], letterhead: TX, billingPlans: [PLAN] })
    for (const Template of [InvoiceReportOption1, InvoiceReportOption2]) {
      expect(renderToStaticMarkup(<Template data={alone} />)).not.toContain('data-kr-element="invoice-details-table"')
    }
    expect(buildInvoiceEmailHtml({ report: alone, message: 'Hello' })).not.toContain('Other services')
  })

  it('emails the same pattern in HTML and plain text', () => {
    const html = buildInvoiceEmailHtml({ report, message: 'Hello' })
    expect(html).toContain('Billing plan invoice')
    expect(html).toContain('You have been set up on a Billing Plan')
    expect(html).toContain('Other services')
    expect(html).toContain('Engagement total')
    const text = buildInvoiceEmailText({ report, message: 'Hello' })
    expect(text).toContain('(Billing plan invoice)')
    expect(text).toContain('Remaining on the plan after this invoice: $3,000.00')
    expect(text).toContain('OTHER SERVICES')
  })

  it('an invoice with no plan prints as before', () => {
    const plain = invoiceReportFromRecord({ invoice: { ...INVOICE, planAmounts: undefined }, entries: [HOURLY], clientNumber: '130', staffOptions: [], letterhead: TX })
    expect(plain.planInvoice).toBeUndefined()
    const html = renderToStaticMarkup(<InvoiceReportOption1 data={plain} />)
    expect(html).toContain('Statement of professional fees and costs')
    expect(html).toContain('Itemized details')
  })
})
