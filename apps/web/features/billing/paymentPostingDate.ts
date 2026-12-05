// file: apps/web/features/billing/paymentPostingDate.ts
/**
 * The posting date of Post Payment (web patch 654, API patch 103; the requester, Dec 4, 2026): "we need to be able to
 * set the date for posting cash, Check, Wire, and other". Asked whether ACH and credit card dates may change too, the
 * requester answered "Fixed by Stripe".
 *  - **Check, Cash, Wire** (every type not taken through Stripe): the person chooses the date; it starts at today and
 *    may not be after today. The API checks the same rule (`VALIDATION_PAYMENT_DATE_FUTURE`).
 *  - **Credit card, ACH:** no date field; the API posts the payment on the day Stripe took the money.
 * Pure rules, so they are tested without a screen.
 */

import type { BillingPaymentType } from '@krhomebase/contracts'
import { formatAccountingDate, parseAccountingDate } from './accountingDate'

/** The payment types whose date Stripe sets. */
const STRIPE_DATED_TYPES: readonly BillingPaymentType[] = ['Credit card', 'ACH']

/** True when Stripe sets the posting date of this type (no date field is shown). */
export function postingDateFixedByStripe(paymentType: BillingPaymentType): boolean {
  return STRIPE_DATED_TYPES.includes(paymentType)
}

/** Today as `MM/DD/YYYY` (the browser's day). */
export function todayPostingDate(now = new Date()): string {
  return formatAccountingDate(now)
}

/** What is wrong with a typed posting date, or undefined when it can be posted. */
export function postingDateProblem(text: string, now = new Date()): string | undefined {
  const date = parseAccountingDate(text, now)
  if (!date) return 'Enter the posting date as MM/DD/YYYY.'
  const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999)
  if (date.getTime() > endOfToday.getTime()) return 'The posting date cannot be after today.'
  return undefined
}

/** The posting date to send: the typed date as `MM/DD/YYYY`, today for a type Stripe dates (the API sets it then). */
export function postingDateToSend(paymentType: BillingPaymentType, text: string, now = new Date()): string {
  if (postingDateFixedByStripe(paymentType)) return todayPostingDate(now)
  const date = parseAccountingDate(text, now)
  return date ? formatAccountingDate(date) : text.trim()
}
