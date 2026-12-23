// file: packages/documents/src/includedWork.test.tsx
/**
 * Flat Fee Work on the invoice (docs/26_Flat_Fee_Work_Plan.md, stage A2; the requester, Dec 21, 2026): what the client
 * sees of the work included in a flat fee, chosen per matter and per invoice. Made-up names and figures: a $2,500 fee
 * with 2.5 and 1.4 hours of work under it (3.9 hours, worth $1,170 at $300), beside one hourly entry.
 *
 * Run: pnpm --dir packages/documents exec vitest run src/includedWork.test.tsx
 */

import type { BillingInvoice, BillingInvoicePlanPart, BillingPlan, BillingTimeEntry } from '@krhomebase/contracts'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import InvoiceReportOption1 from './InvoiceReportOption1.tsx'
import InvoiceReportOption2 from './InvoiceReportOption2.tsx'
import { includedHoursText, invoiceReportFromRecord } from './invoiceData.ts'
import { buildInvoiceEmailHtml, buildInvoiceEmailText } from './invoiceEmail.ts'
import { buildLetterhead } from './letterhead.ts'
import { SAMPLE_FIRM_PROFILE } from './sampleData.ts'

const TX = buildLetterhead(SAMPLE_FIRM_PROFILE)

/** A made-up time entry of matter 130.1. */
function entry(fields: Partial<BillingTimeEntry> & Pick<BillingTimeEntry, 'id'>): BillingTimeEntry {
  return {
    matterId: 'm-1',
    date: '02/05/2026',
    matterNumber: '130.1',
    description: 'Work',
    activityCategory: 'EP Work',
    kind: 'Time',
    hours: 0,
    rate: 300,
    amount: 0,
    billingStatus: 'Not Billable',
    staffId: 's-1',
    staff: 'Sam',
    staffCode: 'SS',
    internalTimeTracked: false,
    bcid: null,
    invoiceId: null,
    ...fields,
  } as BillingTimeEntry
}

const FEE = entry({ id: 'te-f', kind: 'Flat Fee Service', description: 'Estate plan package', rate: 0, amount: 2500, billingStatus: 'Billed', invoiceId: 'inv-2', includedHours: 3.9, includedValue: 1170 })
const WORK_A = entry({ id: 'te-w1', date: '02/03/2026', description: 'Drafted the trust', hours: 2.5, includedIn: 'te-f' })
const WORK_B = entry({ id: 'te-w2', date: '02/04/2026', description: 'Signing meeting', hours: 1.4, includedIn: 'te-f', staffCode: 'DK' })
const OTHER_WORK = entry({ id: 'te-w3', description: 'Work under another fee', hours: 9, includedIn: 'te-other' })
const HOURLY = entry({ id: 'te-h', description: 'Call about the deed', hours: 0.5, amount: 150, billingStatus: 'Billed', invoiceId: 'inv-2' })
const ENTRIES = [FEE, WORK_A, WORK_B, OTHER_WORK, HOURLY]

const INVOICE: BillingInvoice & { entryIds: string[] } = {
  id: 'inv-2',
  matterId: 'm-1',
  matterNumber: '130.1',
  invoiceNumber: '52',
  dateInvoiced: '02/10/2026',
  dueDate: '',
  clientLabel: 'Example, Avery',
  amountDue: 2650,
  writeOff: 0,
  ivid: 'XYZ9876',
  locked: true,
  status: 'Unpaid',
  entryIds: ['te-f', 'te-h'],
}

/** The invoice as printed, with the matter's choice and optionally the invoice's own. */
function reportFor(matterView: 'hidden' | 'total' | 'detail' | undefined, invoiceView: 'hidden' | 'total' | 'detail' | null = null) {
  return invoiceReportFromRecord({
    invoice: { ...INVOICE, includedWorkView: invoiceView },
    entries: ENTRIES,
    clientNumber: '130',
    staffOptions: [],
    letterhead: TX,
    matters: [{ matterNumber: '130.1', includedWorkView: matterView }],
  })
}

describe('Flat Fee Work on the invoice', () => {
  it('never changes a line or a total, in any view', () => {
    const base = reportFor(undefined)
    for (const view of ['hidden', 'total', 'detail'] as const) {
      const report = reportFor(view)
      expect(report.lines.map((line) => [line.id, line.amount])).toEqual(base.lines.map((line) => [line.id, line.amount]))
      expect(report.professionalFeesAndCosts).toBe(2650)
      expect(report.totalAmount).toBe(base.totalAmount)
      expect(report.balanceDue).toBe(base.balanceDue)
    }
  })

  it('hidden (and a matter with no choice) builds and prints nothing new', () => {
    for (const report of [reportFor(undefined), reportFor('hidden')]) {
      expect(report.lines.some((line) => line.includedWork)).toBe(false)
      for (const Template of [InvoiceReportOption1, InvoiceReportOption2]) {
        const html = renderToStaticMarkup(<Template data={report} />)
        expect(html).not.toContain('invoice-included-work')
        expect(html).not.toContain('Drafted the trust')
      }
      expect(buildInvoiceEmailHtml({ report, message: 'Hello' })).not.toContain('Work included in this fee')
      expect(buildInvoiceEmailText({ report, message: 'Hello' })).not.toContain('Work included in this fee')
    }
  })

  it('total hours prints one line under the fee, in both layouts and the email', () => {
    const report = reportFor('total')
    const fee = report.lines.find((line) => line.id === 'te-f')!
    expect(fee.includedWork).toMatchObject({ view: 'total', hours: 3.9, rows: [], summary: 'Work included in this fee: 3.9 hours.' })
    expect(report.lines.find((line) => line.id === 'te-h')!.includedWork).toBeUndefined()
    for (const Template of [InvoiceReportOption1, InvoiceReportOption2]) {
      const html = renderToStaticMarkup(<Template data={report} />)
      expect(html).toContain('Work included in this fee: 3.9 hours.')
      expect(html).not.toContain('Drafted the trust')
      expect(html).not.toContain('Included in the flat fee')
    }
    expect(buildInvoiceEmailHtml({ report, message: 'Hello' })).toContain('Work included in this fee: 3.9 hours.')
    expect(buildInvoiceEmailText({ report, message: 'Hello' })).toContain('    Work included in this fee: 3.9 hours.')
  })

  // Docs/26 stage A5: an expense the fee covers prints its cost, never as hours, and adds to the summary.
  it('an included expense prints its cost under the fee and in the summary, never as hours or a total', () => {
    const expense = entry({ id: 'te-x', date: '02/04/2026', kind: 'Expense Recovery', description: 'Recording fee', hours: 2, rate: 22.5, includedIn: 'te-f' })
    const build = (view: 'total' | 'detail') =>
      invoiceReportFromRecord({ invoice: { ...INVOICE, includedWorkView: view }, entries: [...ENTRIES, expense], clientNumber: '130', staffOptions: [], letterhead: TX, matters: [] })
    const total = build('total')
    expect(total.lines.find((line) => line.id === 'te-f')!.includedWork).toMatchObject({ hours: 3.9, costs: 45, summary: 'Work included in this fee: 3.9 hours. Costs included: $45.00.' })
    expect(total.totalAmount).toBe(reportFor('total').totalAmount)
    const detail = build('detail')
    expect(detail.lines.find((line) => line.id === 'te-f')!.includedWork!.rows.find((row) => row.id === 'te-x')).toMatchObject({ hours: 0, cost: 45 })
    for (const Template of [InvoiceReportOption1, InvoiceReportOption2]) {
      expect(renderToStaticMarkup(<Template data={detail} />)).toContain('Recording fee — $45.00 cost')
    }
    expect(buildInvoiceEmailHtml({ report: detail, message: 'Hello' })).toContain('Recording fee — $45.00 cost')
    expect(buildInvoiceEmailText({ report: detail, message: 'Hello' })).toContain('Recording fee ($45.00 cost)')
  })

  it('work detail lists each piece of work and its hours, never a rate or an amount', () => {
    const report = reportFor('detail')
    const work = report.lines.find((line) => line.id === 'te-f')!.includedWork!
    expect(work.rows.map((row) => [row.description, row.hours, row.staff])).toEqual([
      ['Drafted the trust', 2.5, 'SS'],
      ['Signing meeting', 1.4, 'DK'],
    ])
    expect(work.rows.some((row) => 'rate' in row || 'amount' in row)).toBe(false)
    for (const Template of [InvoiceReportOption1, InvoiceReportOption2]) {
      const html = renderToStaticMarkup(<Template data={report} />)
      expect(html).toContain('Drafted the trust — 2.50 hrs')
      expect(html).toContain('Work included in this fee: 3.9 hours. Included in the flat fee; no additional charge.')
      expect(html).not.toContain('Work under another fee')
      expect(html).not.toContain('1,170')
    }
    const email = buildInvoiceEmailHtml({ report, message: 'Hello' })
    expect(email).toContain('Signing meeting — 1.40 hrs')
    expect(email).toContain('no additional charge')
    expect(buildInvoiceEmailText({ report, message: 'Hello' })).toContain('Drafted the trust (2.50 hrs)')
  })

  it("the invoice's own choice wins over the matter's", () => {
    expect(reportFor('detail', 'hidden').lines.some((line) => line.includedWork)).toBe(false)
    expect(reportFor('hidden', 'total').lines.find((line) => line.id === 'te-f')!.includedWork?.view).toBe('total')
  })

  it('leaves out the work the invoice omits, from the rows and the hours; all omitted prints nothing (stage A7)', () => {
    const build = (view: 'total' | 'detail', omitted: string[]) =>
      invoiceReportFromRecord({ invoice: { ...INVOICE, includedWorkView: view, includedWorkOmitted: omitted }, entries: ENTRIES, clientNumber: '130', staffOptions: [], letterhead: TX, matters: [] })
    const detail = build('detail', ['te-w2'])
    const work = detail.lines.find((line) => line.id === 'te-f')!.includedWork!
    expect(work.rows.map((row) => row.id)).toEqual(['te-w1'])
    expect(work.summary).toBe('Work included in this fee: 2.5 hours.')
    expect(renderToStaticMarkup(<InvoiceReportOption1 data={detail} />)).not.toContain('Signing meeting')
    expect(buildInvoiceEmailText({ report: detail, message: 'Hello' })).not.toContain('Signing meeting')
    expect(build('total', ['te-w2']).lines.find((line) => line.id === 'te-f')!.includedWork!.hours).toBe(2.5)
    const none = build('total', ['te-w1', 'te-w2'])
    expect(none.lines.find((line) => line.id === 'te-f')!.includedWork).toBeUndefined()
    expect(none.totalAmount).toBe(reportFor('total').totalAmount)
  })

  it('writes hours as the plan says', () => {
    expect(includedHoursText(12.4)).toBe('12.4 hours')
    expect(includedHoursText(1)).toBe('1 hour')
    expect(includedHoursText(2.25)).toBe('2.25 hours')
  })
})

describe('Flat Fee Work under a plan phase', () => {
  const PLAN: Pick<BillingPlan, 'id' | 'title' | 'lines' | 'wholeParts'> = {
    id: 'bpl-9',
    title: 'Estate planning engagement',
    lines: [{ id: 'a', timeEntryId: 'te-f', label: 'Phase I', order: 0, description: 'Estate plan package', fee: 2500, billed: 0, remaining: 2500, parts: [] }],
    wholeParts: [],
  }
  const PART: BillingInvoicePlanPart = { planId: 'bpl-9', planTitle: 'Estate planning engagement', planLineId: 'a', timeEntryId: 'te-f', label: 'Phase I', description: 'Estate plan package', date: '02/01/2026', staffId: 's-1', amount: 1000, fee: 2500, billedBefore: 0, remainingAfter: 1500 }
  const report = invoiceReportFromRecord({
    invoice: { ...INVOICE, entryIds: ['te-h'], planParts: [PART], includedWorkView: 'detail' },
    entries: ENTRIES,
    clientNumber: '130',
    staffOptions: [],
    letterhead: TX,
    billingPlans: [PLAN],
  })

  it("prints the phase's work under its phase, and the part's total does not change", () => {
    const phase = report.planInvoice!.plans[0]!.phases[0]!
    expect(phase.includedWork?.hours).toBe(3.9)
    expect(report.professionalFeesAndCosts).toBe(1150)
    for (const Template of [InvoiceReportOption1, InvoiceReportOption2]) {
      const html = renderToStaticMarkup(<Template data={report} />)
      expect(html).toContain('02/03/2026 · SS · Drafted the trust — 2.50 hrs')
    }
    expect(buildInvoiceEmailHtml({ report, message: 'Hello' })).toContain('Drafted the trust — 2.50 hrs')
    expect(buildInvoiceEmailText({ report, message: 'Hello' })).toContain('Phase I: fee $2,500.00, this invoice $1,000.00')
  })
})
