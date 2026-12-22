// file: apps/web/features/billing/flatFeeWork.ts
/**
 * Flat Fee Work in the screens (docs/26_Flat_Fee_Work_Plan.md, stage A1; the requester, Dec 21, 2026): time worked
 * under a flat fee, saved as a Time entry at $0.00 with its hours and standard rate kept and the fee it belongs to in
 * `includedIn`. The API holds the rules (`apps/api/src/features/billing/rules.ts`, `entryFee`); these pure helpers only
 * choose what the entry dialog and Time & Fees show.
 */

import { formatAccountingAmount } from './formatAccountingAmount'
import type { BillingTimeEntry } from './types'

/** The entry type the dialog shows for work under a flat fee. It is saved as kind `Time` with `includedIn`. */
export const FLAT_FEE_WORK = 'Flat Fee Work'

/** True when the entry is Flat Fee Work (a Time entry included in a flat fee). */
export function isFlatFeeWork(entry: Pick<BillingTimeEntry, 'kind' | 'includedIn'>): boolean {
  return entry.kind === 'Time' && Boolean(entry.includedIn)
}

/**
 * The flat fees of one matter that work may be included in, newest first (stage A1: a fee of the same matter).
 *
 * @param entries - The client's time and fee entries.
 * @param matterNumber - The matter the work is on.
 */
export function flatFeesOfMatter(entries: readonly BillingTimeEntry[], matterNumber: string): BillingTimeEntry[] {
  return entries
    .filter((entry) => entry.kind === 'Flat Fee Service' && !entry.isEmpty && entry.matterNumber === matterNumber)
    .sort((a, b) => entryTime(b.date) - entryTime(a.date) || b.id.localeCompare(a.id))
}

/** A date as the screens write it (MM/DD/YYYY or a written-out date), as a number to sort by; 0 when unreadable. */
function entryTime(date: string): number {
  const parsed = Date.parse(date)
  return Number.isNaN(parsed) ? 0 : parsed
}

/** The longest description shown in a fee's label; a longer one ends in "...". */
const FEE_DESCRIPTION_MAX = 36

/**
 * A fee as the Fee list shows it: "#B7K2QXA · 12/01/2026 · Estate plan package · $3,500.00". A fee on a billing plan
 * starts with its phase's label (docs/26 stage A2): "Phase I - Exhibit A · #B7K2QXA · ...".
 *
 * @param fee - The flat fee entry.
 */
export function feeOptionLabel(fee: Pick<BillingTimeEntry, 'bcid' | 'date' | 'description' | 'amount'> & { plan?: { label: string } | null }): string {
  const words = fee.description.replace(/\s+/g, ' ').trim()
  const short = words.length > FEE_DESCRIPTION_MAX ? `${words.slice(0, FEE_DESCRIPTION_MAX - 3).trimEnd()}...` : words
  return [fee.plan?.label || null, fee.bcid ? `#${fee.bcid}` : null, fee.date, short || 'Flat fee', formatAccountingAmount(fee.amount)].filter(Boolean).join(' · ')
}

/**
 * The work included in a plan line's fee, for the Billing Plans tab: " · 3.8 h work ($1,140.00 value)", or ''.
 *
 * @param fee - The line's flat fee entry, with the API's `includedHours` and `includedValue`.
 */
export function planLineWorkText(fee: Pick<BillingTimeEntry, 'includedHours' | 'includedValue'> | undefined): string {
  const hours = fee?.includedHours ?? 0
  const rVal = hours > 0 ? ` · ${hours.toFixed(1)} h work (${formatAccountingAmount(fee?.includedValue ?? 0)} value)` : ''
  return rVal
}

/**
 * The fee a Flat Fee Work entry should point at after its matter changed: the one it has when that fee is of the new
 * matter, else the matter's newest fee, else none.
 *
 * @param includedIn - The fee chosen now.
 * @param fees - The flat fees of the new matter (`flatFeesOfMatter`).
 */
export function feeForMatter(includedIn: string | null | undefined, fees: readonly Pick<BillingTimeEntry, 'id'>[]): string {
  if (includedIn && fees.some((fee) => fee.id === includedIn)) return includedIn
  return fees[0]?.id ?? ''
}

/**
 * The tip on a fee row's work chip: "3.8 hours of Flat Fee Work, worth $900.00 at standard rates (not billed)."
 *
 * @param fee - The fee, with the API's `includedHours` and `includedValue`.
 */
export function includedWorkTip(fee: Pick<BillingTimeEntry, 'includedHours' | 'includedValue'>): string {
  const hours = fee.includedHours ?? 0
  return `${hours.toFixed(1)} ${hours === 1 ? 'hour' : 'hours'} of Flat Fee Work, worth ${formatAccountingAmount(fee.includedValue ?? 0)} at standard rates (not billed).`
}
