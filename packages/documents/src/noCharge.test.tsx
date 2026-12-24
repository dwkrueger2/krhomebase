// file: packages/documents/src/noCharge.test.tsx
/**
 * No Charge and Pro Bono time on the invoice (API patch 151, web patch 719; the requester, Dec 23, 2026): the hours and
 * "No charge" or "Pro bono", $0.00, and never the standard rate, in both printed options and the email. Made-up names
 * and figures; the rate 987 is used nowhere else, so finding it means the standard rate got out.
 *
 * Run: pnpm --dir packages/documents exec vitest run src/noCharge.test.tsx
 */

import type { BillingInvoice, BillingTimeEntry } from '@krhomebase/contracts'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import InvoiceReportOption1 from './InvoiceReportOption1.tsx'
import InvoiceReportOption2 from './InvoiceReportOption2.tsx'
import { formatLineRate } from './format.ts'
import { invoiceReportFromRecord } from './invoiceData.ts'
import { buildInvoiceEmailHtml, buildInvoiceEmailText } from './invoiceEmail.ts'
import { buildLetterhead } from './letterhead.ts'
import { SAMPLE_FIRM_PROFILE } from './sampleData.ts'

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
    billingStatus: 'Billed',
    staffId: 's-1',
    staff: 'Sam',
    staffCode: 'SS',
    internalTimeTracked: false,
    bcid: null,
    invoiceId: 'inv-2',
    ...fields,
  } as BillingTimeEntry
}

const HOURLY = entry({ id: 'te-h', description: 'Call about the deed', hours: 0.5, amount: 150 })
const NO_CHARGE = entry({ id: 'te-n', description: 'Short follow-up call', hours: 1.25, rate: 987, noChargeReason: 'No Charge' })
const PRO_BONO = entry({ id: 'te-p', description: 'Helped at the clinic', hours: 5, rate: 987, noChargeReason: 'Pro Bono' })

/** The invoice as printed, with these entries on it. */
function reportOf(entries: BillingTimeEntry[]) {
  const invoice: BillingInvoice & { entryIds: string[] } = {
    id: 'inv-2',
    matterId: 'm-1',
    matterNumber: '130.1',
    invoiceNumber: '52',
    dateInvoiced: '02/10/2026',
    dueDate: '',
    clientLabel: 'Example, Avery',
    amountDue: 150,
    writeOff: 0,
    ivid: 'XYZ9876',
    locked: true,
    status: 'Unpaid',
    entryIds: entries.map((item) => item.id),
  }
  return invoiceReportFromRecord({ invoice, entries, clientNumber: '130', staffOptions: [], letterhead: buildLetterhead(SAMPLE_FIRM_PROFILE) })
}

describe('No Charge and Pro Bono on the invoice', () => {
  const report = reportOf([HOURLY, NO_CHARGE, PRO_BONO])

  it('keeps the hours, says the reason, and carries no rate', () => {
    expect(report.lines.map(({ hours, rate, noCharge, amount }) => ({ hours, rate, noCharge, amount }))).toEqual([
      { hours: 0.5, rate: 300, noCharge: undefined, amount: 150 },
      { hours: 1.25, rate: undefined, noCharge: 'No charge', amount: 0 },
      { hours: 5, rate: undefined, noCharge: 'Pro bono', amount: 0 },
    ])
    expect(JSON.stringify(report)).not.toContain('987')
  })

  it('never adds to a total, even when an entry carries an amount', () => {
    const plain = reportOf([HOURLY])
    const wrong = reportOf([HOURLY, { ...NO_CHARGE, amount: 1233.75 }, PRO_BONO])
    for (const one of [report, wrong]) {
      expect(one.professionalFeesAndCosts).toBe(150)
      expect(one.totalAmount).toBe(plain.totalAmount)
      expect(one.balanceDue).toBe(plain.balanceDue)
    }
  })

  it.each([
    ['Option 1', () => renderToStaticMarkup(<InvoiceReportOption1 data={report} />)],
    ['Option 2', () => renderToStaticMarkup(<InvoiceReportOption2 data={report} />)],
    ['the email', () => buildInvoiceEmailHtml({ report, message: 'Attached.' })],
  ])('%s prints the hours and the words in the Rate column', (_name, draw) => {
    const html = draw()
    expect(html).toMatch(/Short follow-up call[^<]* — 1\.25 hrs[\s\S]*?>No charge<\/td>[\s\S]*?>\$0\.00<\/td>/)
    expect(html).toMatch(/Helped at the clinic[^<]* — 5\.00 hrs[\s\S]*?>Pro bono<\/td>[\s\S]*?>\$0\.00<\/td>/)
    expect(html).toContain('$300.00')
    expect(html).not.toContain('987')
  })

  it('the plain-text email says so after the hours', () => {
    const text = buildInvoiceEmailText({ report, message: 'Attached.' })
    expect(text).toContain('Short follow-up call (1.25 hrs, no charge)  $0.00')
    expect(text).toContain('Helped at the clinic (5.00 hrs, pro bono)  $0.00')
    expect(text).toContain('Call about the deed (0.50 hrs)  $150.00')
  })

  it('writes a rate, the words, or a dash', () => {
    expect([{ rate: 300 }, { noCharge: 'Pro bono' }, {}].map(formatLineRate)).toEqual(['$300.00', 'Pro bono', '—'])
  })
})
