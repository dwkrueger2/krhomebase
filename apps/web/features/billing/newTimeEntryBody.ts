// file: apps/web/features/billing/newTimeEntryBody.ts
/**
 * What `createTimeEntry` is sent for a new entry made in `EditTimeAndFeeDialog` from outside the Billing screen: the AI
 * billing note and the top bar's timers (web patch 613; it was the billing note's own).
 */

import type { BillingRecord } from '@krhomebase/contracts'
import type { createTimeEntry } from './api.client'
import type { BillingTimeEntry } from './types'

type TimeEntryBody = Parameters<typeof createTimeEntry>[1]

/** The dialog's entry as the API takes it; the matter is found by its number on the client's record. */
export function newTimeEntryBody(record: Pick<BillingRecord, 'matters'>, entry: BillingTimeEntry): TimeEntryBody {
  return {
    matterId: record.matters.find((matter) => matter.matterNumber === entry.matterNumber)?.id ?? entry.matterId,
    date: entry.date,
    description: entry.description,
    activityCategory: entry.activityCategory,
    kind: entry.kind,
    hours: entry.hours,
    rate: entry.rate,
    amount: entry.amount,
    billingStatus: entry.billingStatus,
    ...(entry.staffId ? { staffId: entry.staffId } : {}),
    internalTimeTracked: Boolean(entry.internalTimeTracked),
    // Web patch 697: the WorkStream entry it was made from (Entry Context); left out when there is none.
    ...(entry.wsid ? { wsid: entry.wsid } : {}),
  }
}
