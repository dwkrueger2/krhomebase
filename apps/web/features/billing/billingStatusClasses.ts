// file: apps/web/features/billing/billingStatusClasses.ts
// The colors of a time entry's billing status chip, shared by Time & Fees and Add Open Time & Fees (web patch 653).
// Moved from `components/TimeAndFeesLedger.client.tsx` unchanged.
import type { BillingStatus } from './types'

/** Border, fill and text of each status chip. */
export const BILLING_STATUS_CLASSES: Record<BillingStatus, string> = {
  'Delay Bill': 'border-[#b99972] bg-[#f2e9de] text-[#6f5438]',
  'Bill Next Invoice': 'border-[#d7bd69] bg-[#fff7cf] text-[#6f5a12]',
  Billed: 'border-[#9cb7a2] bg-[#e6f1e8] text-[#31563a]',
  'Not Billable': 'border-[#aeb5bb] bg-[#edf0f2] text-[#4c5660]',
}
