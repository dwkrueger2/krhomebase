// file: apps/web/features/billing/noCharge.ts
/**
 * No Charge and Pro Bono time in the screens (web patch 719; the requester, Dec 23, 2026): a Time entry that keeps its
 * real hours and standard rate, always bills $0.00 and may go on an invoice. No Charge is a courtesy on a paying matter;
 * Pro Bono is the same, stored apart so its hours can be totaled on their own. The API holds the rules
 * (`apps/api/src/features/billing/rules.ts`, `entryNoCharge`); these pure helpers only choose what the entry dialog and
 * the lists show. Not Flat Fee Work, which belongs to a fee and is never on an invoice by itself (`flatFeeWork.ts`).
 */

import { NoChargeReason } from '@krhomebase/contracts'
import { formatAccountingAmount } from './formatAccountingAmount'
import type { BillingTimeEntry } from './types'

/** The reasons, in the order the Entry type list shows them. */
export const NO_CHARGE_REASONS: readonly NoChargeReason[] = NoChargeReason.options

/** True when an Entry type choice is one of the reasons. */
export function isNoChargeReason(choice: string): choice is NoChargeReason {
  return (NO_CHARGE_REASONS as readonly string[]).includes(choice)
}

/** Why an entry bills nothing, or null: only a Time entry under no flat fee has a reason. */
export function noChargeReasonOf(entry: Pick<BillingTimeEntry, 'kind' | 'includedIn' | 'noChargeReason'>): NoChargeReason | null {
  const rVal = entry.kind === 'Time' && entry.includedIn == null ? entry.noChargeReason ?? null : null
  return rVal
}

/** The chip's tip: "No Charge: 1.5 hours, worth $450.00 at the standard rate, not billed". */
export function noChargeTip(entry: Pick<BillingTimeEntry, 'hours' | 'rate'>, reason: NoChargeReason): string {
  return `${reason}: ${entry.hours.toFixed(1)} hours, worth ${formatAccountingAmount(entry.hours * entry.rate)} at the standard rate, not billed`
}
