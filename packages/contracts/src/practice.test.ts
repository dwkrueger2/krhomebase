// file: packages/contracts/src/practice.test.ts
/** Practice account rules shared by the API and the web app (docs/19; migration 155). Made-up values only. */

import { describe, expect, it } from 'vitest'
import {
  isPracticeClientNumber,
  nextPracticeClientNumber,
  nextPracticeInvoiceNumber,
  practiceDisplayName,
  practiceNameFor,
  practiceRefusedAddresses,
  practiceSubject,
} from './practice.ts'

describe('practice accounts', () => {
  it('reserves 901 to 999 and takes the lowest free number', () => {
    expect(isPracticeClientNumber('901')).toBe(true)
    expect(isPracticeClientNumber('304')).toBe(false)
    expect(isPracticeClientNumber('1000')).toBe(false)
    expect(nextPracticeClientNumber(['042', '304', '901', '903'])).toBe('902')
    expect(nextPracticeClientNumber(Array.from({ length: 99 }, (_, index) => String(901 + index)))).toBeNull()
  })

  it('numbers invoices P1, P2 from the highest P number', () => {
    expect(nextPracticeInvoiceNumber([])).toBe('P1')
    expect(nextPracticeInvoiceNumber(['1204', 'P2', 'p7', 'PX'])).toBe('P8')
  })

  it('tags the subject once', () => {
    expect(practiceSubject(' Your invoice ')).toBe('[PRACTICE] Your invoice')
    expect(practiceSubject('[PRACTICE] Your invoice')).toBe('[PRACTICE] Your invoice')
  })

  it('refuses every address that is not a staff sign-in email, in any case', () => {
    expect(practiceRefusedAddresses(['Ann@Example.com', 'cat@example.com', 'CAT@example.com'], ['ann@example.com'])).toEqual(['cat@example.com'])
    expect(practiceRefusedAddresses(['ann@example.com'], ['ANN@example.com'])).toEqual([])
  })

  it('names a practice person with the next free reindeer, the user first name and Clause', () => {
    const name = practiceNameFor('Davis', ['Rudolph'])
    expect(name).toEqual({ firstName: 'Dasher', middleName: 'Davis', lastName: 'Clause' })
    expect(practiceDisplayName(name)).toBe('Dasher Davis Clause')
    expect(practiceDisplayName(practiceNameFor(null, []))).toBe('Rudolph Clause')
  })
})
