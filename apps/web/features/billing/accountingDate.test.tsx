// file: apps/web/features/billing/accountingDate.test.tsx
// The Billing date field's rules (web patch 653, the requester, Dec 4, 2026). Run: pnpm --dir apps/web exec vitest run features/billing/accountingDate.test.tsxx
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { accountingDateKey, formatAccountingDate, parseAccountingDate, shiftAccountingDate } from './accountingDate'
import AccountingDatePicker from './components/AccountingDatePicker.client'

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

describe('QuickBooks keys', () => {
  const shift = (key: 't' | 'm' | 'h' | 'y' | 'r', from: string | null) =>
    formatAccountingDate(shiftAccountingDate(key, from ? parseAccountingDate(from, TODAY) : null, TODAY))

  it('T today, M and H a month back and ahead, Y and R a year back and ahead', () => {
    expect(shift('t', '01/15/2020')).toBe('12/04/2026')
    expect(shift('m', '03/15/2026')).toBe('02/15/2026')
    expect(shift('h', '03/15/2026')).toBe('04/15/2026')
    expect(shift('y', '03/15/2026')).toBe('03/15/2025')
    expect(shift('r', '03/15/2026')).toBe('03/15/2027')
  })

  it('steps again from the new date, and keeps the day inside short months', () => {
    expect(shift('h', '01/31/2026')).toBe('02/28/2026')
    expect(shift('m', '01/15/2026')).toBe('12/15/2025')
    expect(shift('y', '02/29/2028')).toBe('02/28/2027')
  })

  it('starts from today when the field holds no date', () => {
    expect(shift('m', null)).toBe('11/04/2026')
  })

  it('leaves Ctrl, Alt and Meta keys to the browser, and passes digits and slashes through', () => {
    expect(accountingDateKey({ key: 'M' })).toBe('m')
    expect(accountingDateKey({ key: 'r', ctrlKey: true })).toBeNull()
    expect(accountingDateKey({ key: 'y', metaKey: true })).toBeNull()
    expect(accountingDateKey({ key: 't', altKey: true })).toBeNull()
    for (const key of ['1', '/', '-', 'Backspace', 'a']) expect(accountingDateKey({ key })).toBeNull()
  })
})

describe('the field', () => {
  it('shows what was typed, as typed, and names the keys in its tip', () => {
    const html = renderToStaticMarkup(<AccountingDatePicker value="11/5" onChange={() => undefined} />)
    expect(html).toContain('value="11/5"')
    expect(html).toContain('M a month back')
    expect(html).not.toContain('aria-invalid')
  })

  it('has no calendar when read only', () => {
    const html = renderToStaticMarkup(<AccountingDatePicker readOnly value="12/04/2026" onChange={() => undefined} />)
    expect(html).not.toContain('Open calendar')
  })
})
