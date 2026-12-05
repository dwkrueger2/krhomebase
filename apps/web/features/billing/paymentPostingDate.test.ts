// file: apps/web/features/billing/paymentPostingDate.test.ts
/**
 * Post Payment's posting date (web patch 654): chosen for Check, Cash and Wire, never after today; fixed by Stripe
 * for Credit card and ACH (the requester, Dec 4, 2026).
 *
 * Run: pnpm --dir apps/web exec vitest run features/billing/paymentPostingDate.test.ts
 */

import { describe, expect, it } from 'vitest'
import { postingDateFixedByStripe, postingDateProblem, postingDateToSend, todayPostingDate } from './paymentPostingDate'

/** Dec 4, 2026, mid-afternoon (the browser's own time zone). */
const NOW = new Date(2026, 11, 4, 15, 30)

describe('posting date', () => {
  it('lets Stripe date card and ACH payments only', () => {
    expect(postingDateFixedByStripe('Credit card')).toBe(true)
    expect(postingDateFixedByStripe('ACH')).toBe(true)
    expect(postingDateFixedByStripe('Check')).toBe(false)
    expect(postingDateFixedByStripe('Cash')).toBe(false)
    expect(postingDateFixedByStripe('Wire')).toBe(false)
  })

  it('starts at today and accepts today or an earlier day', () => {
    expect(todayPostingDate(NOW)).toBe('12/04/2026')
    expect(postingDateProblem('12/04/2026', NOW)).toBeUndefined()
    expect(postingDateProblem('11/28/2026', NOW)).toBeUndefined()
    expect(postingDateProblem('1128', NOW)).toBeUndefined()
  })

  it('refuses a later day and text that is not a date', () => {
    expect(postingDateProblem('12/05/2026', NOW)).toBe('The posting date cannot be after today.')
    expect(postingDateProblem('02/30/2026', NOW)).toBe('Enter the posting date as MM/DD/YYYY.')
    expect(postingDateProblem('', NOW)).toBe('Enter the posting date as MM/DD/YYYY.')
  })

  it('sends the typed date for a check and today for a card', () => {
    expect(postingDateToSend('Check', '1128', NOW)).toBe('11/28/2026')
    expect(postingDateToSend('Wire', '2026-11-20', NOW)).toBe('11/20/2026')
    expect(postingDateToSend('Credit card', '01/01/2020', NOW)).toBe('12/04/2026')
  })
})
