// file: apps/web/features/billing/accountingDate.test.tsx
// The Billing date field's rules (web patch 653, the requester, Dec 4, 2026). Since Dec 6, 2026 (date and time picker
// plan, stage D4) the field is the family's `KRDatePicker`; its keys are tested in
// `components/ui/date-time/dateTimeRules.test.ts`, and here the MM/DD/YYYY edge Billing keeps on the wire.
// Run: pnpm --dir apps/web exec vitest run features/billing/accountingDate.test.tsx
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { formatAccountingDate, parseAccountingDate } from './accountingDate'
import AccountingDatePicker, { accountingDateToText, accountingTextToDate } from './components/AccountingDatePicker.client'

const TODAY = new Date(2026, 11, 4) // Dec 4, 2026
const read = (text: string) => {
  const date = parseAccountingDate(text, TODAY)
  return date ? formatAccountingDate(date) : null
}

describe('reading a typed date (when the field is left)', () => {
  it('reads the five forms the requester named', () => {
    expect(read('2026-12-04')).toBe('12/04/2026')
    expect(read('12/04/2026')).toBe('12/04/2026')
    expect(read('1204')).toBe('12/04/2026')
    expect(read('120425')).toBe('12/04/2025')
    expect(read('12042025')).toBe('12/04/2025')
  })

  it('reads short slashes and hyphens too', () => {
    expect(read('3/5/2026')).toBe('03/05/2026')
    expect(read('3/5/26')).toBe('03/05/2026')
    expect(read('3/5')).toBe('03/05/2026')
    expect(read('03-05-2026')).toBe('03/05/2026')
  })

  it('refuses what is not a date', () => {
    for (const text of ['', '13/01/2026', '02/30/2026', '11/05/20262025', '120', '12345', 'abc', '12/4/202', '1/2/3/4']) {
      expect(read(text)).toBeNull()
    }
  })
})

describe('the MM/DD/YYYY edge (Billing keeps MM/DD/YYYY on the wire)', () => {
  it('reads Billing text as the picker date, and writes a picker date as Billing text', () => {
    expect(accountingTextToDate('12/04/2026')).toBe('2026-12-04')
    expect(accountingTextToDate('2026-12-04')).toBe('2026-12-04')
    expect(accountingTextToDate('120425')).toBe('2025-12-04')
    expect(accountingTextToDate('11/05/20262025')).toBe('')
    expect(accountingTextToDate('')).toBe('')
    expect(accountingDateToText('2026-03-05')).toBe('03/05/2026')
    expect(accountingDateToText('')).toBe('')
  })

  it('turns every form back into the same MM/DD/YYYY the old field wrote', () => {
    for (const typed of ['2026-12-04', '12/04/2026', '12042026', '12/4/2026', '12-4-2026']) {
      expect(accountingDateToText(accountingTextToDate(typed))).toBe(formatAccountingDate(parseAccountingDate(typed)!))
    }
  })
})

describe('the field', () => {
  it('shows what was typed, as typed, and names the keys in its tip', () => {
    const html = renderToStaticMarkup(<AccountingDatePicker value="11/5" onChange={() => undefined} />)
    expect(html).toContain('value="11/5"')
    expect(html).toContain('M first of month')
    expect(html).not.toContain('aria-invalid')
  })

  it('keeps its marker, its id and the dialog field look', () => {
    const html = renderToStaticMarkup(<AccountingDatePicker className="dialog-field" dataKrElement="billing-time-fee-date" id="time-date" value="12/04/2026" onChange={() => undefined} />)
    expect(html).toContain('data-kr-element="billing-time-fee-date"')
    expect(html).toContain('id="time-date"')
    expect(html).toContain('dialog-field')
    expect(html).toContain('value="12/04/2026"')
  })

  it('has no calendar when read only', () => {
    const html = renderToStaticMarkup(<AccountingDatePicker readOnly value="12/04/2026" onChange={() => undefined} />)
    expect(html).not.toContain('Open calendar')
  })
})
