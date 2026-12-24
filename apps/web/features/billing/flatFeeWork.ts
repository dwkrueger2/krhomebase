// file: apps/web/features/billing/flatFeeWork.ts
/**
 * Flat Fee Work in the screens (docs/26_Flat_Fee_Work_Plan.md, stage A1; the requester, Dec 21, 2026): time worked
 * under a flat fee, saved as a Time entry at $0.00 with its hours and standard rate kept and the fee it belongs to in
 * `includedIn`. The API holds the rules (`apps/api/src/features/billing/rules.ts`, `entryFee`); these pure helpers only
 * choose what the entry dialog and Time & Fees show.
 */

import { flatFeeTagOf, type RemoveFromFeeBody } from '@krhomebase/contracts'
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
export function includedWorkTip(fee: Pick<BillingTimeEntry, 'includedHours' | 'includedValue' | 'includedExpenses'>): string {
  const hours = fee.includedHours ?? 0
  const work = `${hours.toFixed(1)} ${hours === 1 ? 'hour' : 'hours'} of Flat Fee Work, worth ${formatAccountingAmount(fee.includedValue ?? 0)} at standard rates (not billed).`
  // Web patch 715 (docs/26 stage A5): the expenses the fee covers.
  const costs = fee.includedExpenses ? ` Covers ${formatAccountingAmount(fee.includedExpenses)} of expenses (not billed).` : ''
  return hours > 0 ? `${work}${costs}` : costs.trim()
}

/**
 * The words on a fee's row for what it includes (web patches 709 and 715): "3.8 h work", "$45.00 costs", both joined
 * by " · ", or '' when it includes nothing.
 *
 * @param fee - The flat fee entry, with the API's `includedHours` and `includedExpenses`.
 */
export function includedWorkLabel(fee: Pick<BillingTimeEntry, 'includedHours' | 'includedExpenses'>): string {
  return [fee.includedHours ? `${fee.includedHours.toFixed(1)} h work` : '', fee.includedExpenses ? `${formatAccountingAmount(fee.includedExpenses)} costs` : ''].filter(Boolean).join(' · ')
}

/** True when the entry is an Expense Recovery its flat fee covers (docs/26 stage A5, web patch 715). */
export function isCoveredExpense(entry: Pick<BillingTimeEntry, 'kind' | 'includedIn'>): boolean {
  return entry.kind === 'Expense Recovery' && Boolean(entry.includedIn)
}

// ----------------------------------------------------------------------------------------------------------
// Move under a fee (docs/26 stage A3, web patch 714)

/** Words as they are compared: lower case, one space, no "#". */
function plainWords(text: string): string {
  return text.replace(/#/g, '').replace(/\s+/g, ' ').trim().toLowerCase()
}

/**
 * True when an entry's "[Flat fee: ...]" words name this fee: its BCID ("B7K2QXA" or "#B7K2QXA"), its plan phase's
 * label ("Phase I"), or words its description holds ("Estate plan"). An entry without the words names no fee.
 *
 * @param entry - The entry recorded the interim way (docs/26 section 3).
 * @param fee - A flat fee of the entry's matter.
 */
export function entryNamesFee(entry: Pick<BillingTimeEntry, 'description'>, fee: Pick<BillingTimeEntry, 'bcid' | 'description'> & { plan?: { label: string } | null }): boolean {
  const named = flatFeeTagOf(entry.description).feeName
  if (!named) return false
  const words = plainWords(named)
  if (!words) return false
  if (fee.bcid && plainWords(fee.bcid) === words) return true
  if (fee.plan?.label && plainWords(fee.plan.label) === words) return true
  return plainWords(fee.description).includes(words)
}

/**
 * The entries that may move under this fee, as the API allows (`moveUnderFee`): Time entries of the fee's matter with
 * hours, on no invoice, not billed, on no billing plan, and not already under this fee. Oldest first, as the work was done.
 *
 * @param entries - The client's time and fee entries.
 * @param fee - The flat fee the work goes under.
 */
export function moveCandidates(entries: readonly BillingTimeEntry[], fee: Pick<BillingTimeEntry, 'id' | 'matterNumber'>): BillingTimeEntry[] {
  return entries
    .filter((entry) => !entry.isEmpty && entry.kind === 'Time' && entry.matterNumber === fee.matterNumber && entry.hours > 0)
    .filter((entry) => !entry.invoiceId && entry.billingStatus !== 'Billed' && !entry.plan && entry.includedIn !== fee.id)
    .sort((a, b) => entryTime(a.date) - entryTime(b.date) || a.id.localeCompare(b.id))
}

/**
 * The fee to offer first: the one named by the most entries that may move under it, else the newest fee of the client.
 *
 * @param entries - The client's time and fee entries.
 * @param fees - The client's flat fees (any matter).
 */
export function suggestedFee(entries: readonly BillingTimeEntry[], fees: readonly BillingTimeEntry[]): BillingTimeEntry | undefined {
  let best: BillingTimeEntry | undefined
  let bestCount = 0
  for (const fee of fees) {
    const count = moveCandidates(entries, fee).filter((entry) => entryNamesFee(entry, fee)).length
    if (count > bestCount) [best, bestCount] = [fee, count]
  }
  return best ?? [...fees].sort((a, b) => entryTime(b.date) - entryTime(a.date) || b.id.localeCompare(a.id))[0]
}

// ----------------------------------------------------------------------------------------------------------
// Reclassify Selected (web patch 720; the requester, Dec 23, 2026)

/** What an entry becomes when it leaves its flat fee, and the billing status it gets. */
export type RemoveFromFeeChoice = Pick<RemoveFromFeeBody, 'as' | 'billingStatus'>

/**
 * Why an entry cannot be included in a flat fee, or '' when it can: the API's rules (`moveUnderFee`), in a few words
 * for the Reclassify dialog's list.
 *
 * @param entry - The entry.
 * @param fee - The fee chosen.
 */
export function includeProblem(entry: BillingTimeEntry, fee: Pick<BillingTimeEntry, 'id' | 'matterNumber'>): string {
  if (moveCandidates([entry], fee).length) return ''
  if (entry.kind === 'Flat Fee Service') return 'A flat fee itself'
  if (entry.kind === 'Expense Recovery') return 'An expense, not time'
  if (entry.includedIn === fee.id) return 'Already in this fee'
  if (entry.matterNumber !== fee.matterNumber) return `On matter ${entry.matterNumber}`
  if (entry.invoiceId || entry.billingStatus === 'Billed') return 'Already invoiced'
  if (entry.plan) return 'On a billing plan'
  return 'Has no hours'
}

/** Why an entry cannot be removed from a flat fee, or '' when it can (the API's `removeFromFee`). */
export function removeProblem(entry: BillingTimeEntry): string {
  if (entry.kind === 'Expense Recovery' && entry.includedIn) return 'An expense, not time'
  if (!isFlatFeeWork(entry)) return 'Not in a flat fee'
  return entry.invoiceId || entry.billingStatus === 'Billed' ? 'Already invoiced' : ''
}

/** The entries that Reclassify Selected may change: into a flat fee of their matter, or out of the one they are in. */
export function reclassifiable(chosen: readonly BillingTimeEntry[], entries: readonly BillingTimeEntry[]): BillingTimeEntry[] {
  const fees = entries.filter((entry) => entry.kind === 'Flat Fee Service' && !entry.isEmpty)
  return chosen.filter((entry) => !entry.isEmpty && (!removeProblem(entry) || fees.some((fee) => !includeProblem(entry, fee))))
}

/** What the entries bill as ordinary Time: each entry's hours x its saved rate, to the cent, as the API saves it. */
export function amountAsTime(entries: readonly Pick<BillingTimeEntry, 'hours' | 'rate'>[]): number {
  return entries.reduce((cents, entry) => cents + Math.round(entry.hours * entry.rate * 100), 0) / 100
}

// ----------------------------------------------------------------------------------------------------------
// Work left off one invoice (docs/26 stage A7; the requester, Dec 22, 2026: "we need to move the work on or off the
// invoice"; web patch 716). The work stays off every invoice; an invoice only chooses which pieces under its fees its
// Total hours and Work detail print.

/** One fee on an invoice and the work under it, oldest first. */
export interface InvoiceFeeWork {
  fee: BillingTimeEntry
  work: BillingTimeEntry[]
}

/**
 * The fees an invoice bills (its entries and the fees its plan parts bill) that have work under them, each with its work.
 *
 * @param feeIds - The invoice's entry ids and its plan parts' fee ids, in the editor's order.
 * @param entries - The client's entries (the billing record's).
 */
export function invoiceFeeWork(feeIds: readonly string[], entries: readonly BillingTimeEntry[]): InvoiceFeeWork[] {
  const rVal = [...new Set(feeIds)]
    .map((id) => entries.find((entry) => entry.id === id))
    .filter((fee): fee is BillingTimeEntry => Boolean(fee))
    .map((fee) => ({
      fee,
      work: entries.filter((entry) => entry.includedIn === fee.id).sort((a, b) => sortableDate(a.date).localeCompare(sortableDate(b.date)) || a.id.localeCompare(b.id)),
    }))
    .filter((group) => group.work.length > 0)
  return rVal
}

/** The hours of a fee's work that the invoice still shows (covered expenses are costs, never hours). */
export function shownWorkHours(work: readonly BillingTimeEntry[], omitted: readonly string[]): number {
  const rVal = Math.round(work.filter((entry) => !omitted.includes(entry.id) && !isCoveredExpense(entry)).reduce((sum, entry) => sum + entry.hours, 0) * 100) / 100
  return rVal
}

/** What the Choose work button says: "Choose work", or "Choose work · 2 left out". */
export function chooseWorkLabel(groups: readonly InvoiceFeeWork[], omitted: readonly string[]): string {
  const left = groups.flatMap((group) => group.work).filter((entry) => omitted.includes(entry.id)).length
  const rVal = left ? `Choose work · ${left} left out` : 'Choose work'
  return rVal
}

/** MM/DD/YYYY or YYYY-MM-DD as YYYY-MM-DD, for sorting; the text itself otherwise. */
function sortableDate(value: string): string {
  const us = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value)
  const rVal = us ? `${us[3]}-${us[1]}-${us[2]}` : value
  return rVal
}
