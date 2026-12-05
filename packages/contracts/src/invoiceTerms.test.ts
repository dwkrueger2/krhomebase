// file: packages/contracts/src/invoiceTerms.test.ts
/**
 * Invoice terms (repository patch 119; the requester, Dec 4, 2026): Due upon receipt (the default) or Net 30, read from
 * the gap between the invoice date and the due date.
 *
 * Run: pnpm --dir packages/contracts exec vitest run src/invoiceTerms.test.ts
 */

import { describe, expect, it } from 'vitest'
import { DEFAULT_INVOICE_TERMS, invoiceDueDateFor, invoiceTermsLabel, invoiceTermsOf } from './invoiceTerms.ts'

describe('invoice terms', () => {
  it('starts a new invoice due upon receipt', () => {
    expect(DEFAULT_INVOICE_TERMS).toBe('receipt')
  })

  it('reads the terms from the two dates, in either written form', () => {
    expect(invoiceTermsOf('12/04/2026', '12/04/2026')).toBe('receipt')
    expect(invoiceTermsOf('12/04/2026', '2027-01-03')).toBe('net30')
    expect(invoiceTermsOf('12/04/2026', '12/20/2026')).toBeNull()
    expect(invoiceTermsOf('12/04/2026', '')).toBeNull()
  })

  it('writes the words, keeping an older gap and the old default when there is no due date', () => {
    expect(invoiceTermsLabel('12/04/2026', '12/04/2026')).toBe('Due upon receipt')
    expect(invoiceTermsLabel('01/31/2026', '03/02/2026')).toBe('Net 30')
    expect(invoiceTermsLabel('12/04/2026', '12/19/2026')).toBe('Net 15')
    expect(invoiceTermsLabel('12/04/2026', null)).toBe('Net 30')
  })

  it('works out the due date across months and years', () => {
    expect(invoiceDueDateFor('12/04/2026', 'receipt')).toBe('12/04/2026')
    expect(invoiceDueDateFor('12/04/2026', 'net30')).toBe('01/03/2027')
    expect(invoiceDueDateFor('1/31/2026', 'net30')).toBe('03/02/2026')
    expect(invoiceDueDateFor('02/30/2026', 'net30')).toBeNull()
  })
})
