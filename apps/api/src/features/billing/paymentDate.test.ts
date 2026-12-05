// file: apps/api/src/features/billing/paymentDate.test.ts
/**
 * The posting date of a payment (API patch 103; the requester, Dec 4, 2026): Check, Cash and Wire are posted on the
 * date chosen, never after today in the firm's time zone; a card payment through Stripe is "Fixed by Stripe".
 * Pure: `paymentPostingDate` and `firmDateOf` only, with the clock passed in.
 *
 * Run: pnpm --dir apps/api exec vitest run src/features/billing/paymentDate.test.ts
 */

import { describe, expect, it } from 'vitest'
import { BillingError, firmDateOf, paymentPostingDate } from './rules.ts'

/** Dec 4, 2026 at 11:30pm in Chicago (already Dec 5 in UTC). */
const LATE_EVENING = '2026-12-05T05:30:00.000Z'

/** The error code a call throws, or null. */
function codeOf(run: () => unknown): string | null {
  try {
    run()
    return null
  } catch (error) {
    return error instanceof BillingError ? error.code : String(error)
  }
}

describe('firmDateOf', () => {
  it('reads the day in Chicago, not in UTC', () => {
    expect(firmDateOf(LATE_EVENING)).toBe('2026-12-04')
    expect(firmDateOf('2026-07-01T04:59:00.000Z')).toBe('2026-06-30')
  })
})

describe('paymentPostingDate', () => {
  it('posts a check, cash or wire on the date chosen, in either written form', () => {
    expect(paymentPostingDate('11/28/2026', null, false, LATE_EVENING)).toBe('2026-11-28')
    expect(paymentPostingDate('2026-11-28', null, false, LATE_EVENING)).toBe('2026-11-28')
    expect(paymentPostingDate('12/04/2026', null, false, LATE_EVENING)).toBe('2026-12-04')
  })

  it('refuses a day after today in Chicago, even when UTC is already tomorrow', () => {
    expect(codeOf(() => paymentPostingDate('12/05/2026', null, false, LATE_EVENING))).toBe('VALIDATION_PAYMENT_DATE_FUTURE')
    expect(codeOf(() => paymentPostingDate('01/02/2027', null, false, LATE_EVENING))).toBe('VALIDATION_PAYMENT_DATE_FUTURE')
  })

  it('refuses a date that does not exist', () => {
    expect(codeOf(() => paymentPostingDate('02/30/2026', null, false, LATE_EVENING))).toBe('VALIDATION_PAYMENT_DATE_INVALID')
    expect(codeOf(() => paymentPostingDate('13/01/2026', null, false, LATE_EVENING))).toBe('VALIDATION_PAYMENT_DATE_INVALID')
  })

  it('posts a card payment on the day Stripe took the money and ignores the date sent', () => {
    expect(paymentPostingDate('01/01/2020', '2026-11-20T15:00:00.000Z', true, LATE_EVENING)).toBe('2026-11-20')
    expect(paymentPostingDate('01/01/2020', null, true, LATE_EVENING)).toBe('2026-12-04')
    expect(paymentPostingDate('01/01/2020', 'not a time', true, LATE_EVENING)).toBe('2026-12-04')
  })
})
