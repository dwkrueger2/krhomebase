// file: packages/documents/src/invoiceData.ts
/**
 * Maps production Billing tab records into the printable InvoiceReportData
 * model (Template v1). Totals are computed here so the templates only format.
 *
 * Ported from the old `KR-Billing/Invoicing/buildInvoiceReportData.ts` (part 7a of `docs/API/Billing_Audit.md`).
 * Used by the print page (part 7b) and by the API's `send-invoice` PDF (part 7c), so both show the same figures.
 *
 * Changed from the old file:
 *  - The letterhead is passed in (`letterhead`, built from the firm profile by `buildLetterhead`) instead of chosen
 *    by `firmState` from text written in the code (decision B5).
 *  - The inputs are the contract shapes (`BillingInvoice`, `BillingTimeEntry` from `@krhomebase/contracts`) through
 *    `Pick`, so the web app's screen types and the API's rows both fit; the old file imported the screens' types.
 *  - `roundMoney`, `formatLongDate`, `formatShortDate` and `addDaysLong` moved to `format.ts`, and dates are calendar
 *    dates in the firm's time zone (see that file's header). They are re-exported here under their old names.
 *  - `billToEmail` is new: the invoice's bill-to block has an email line (`BillToParty.email`) the old builder never
 *    filled.
 *  - Tax line (the requester, Nov 16, 2026): the invoice's `taxAmount` (from the record; missing reads as 0) is carried
 *    into the report and added to "Total amount", as the API adds it to the invoice total. The old builder had no tax.
 *  - Plan invoices (repository patch 118; the requester, Dec 4, 2026): an invoice that bills a billing plan (a part of a
 *    phase, or an amount toward the plan as a whole, `planAmounts`) also gets `planInvoice`, the plan invoice's own
 *    parts: the opening sentences (`PLAN_INVOICE_INTRO`, the requester's words), each plan with its phases and figures,
 *    the other lines and a closing note. Every line, a whole amount too, stays in `lines`, so the totals are unchanged.
 *  - Flat Fee Work (docs/26 stage A2; the requester, Dec 21, 2026): with the view Total hours or Work detail (the
 *    invoice's own choice, else its matter's; `includedWorkViewOf`), each flat-fee line, plan part and plan phase gets
 *    `includedWork`: the hours of the Time entries included in that fee and, for Work detail, each one (date, staff,
 *    description, hours). Hidden builds nothing. The work is never a line and never counted in a total.
 *  - Work left off one invoice (docs/26 stage A7; the requester, Dec 22, 2026): `invoiceReportFromRecord` leaves the
 *    invoice's `includedWorkOmitted` out of the work it passes, so the hours, costs and rows count only what is shown.
 *  - No Charge and Pro Bono (API patch 151, web patch 719; the requester, Dec 23, 2026): a Time entry with a
 *    `noChargeReason` prints its hours, "No charge" or "Pro bono" in place of a rate, and $0.00. Its standard rate is not
 *    carried into the report, and its amount is 0 here whatever the entry says, so it can never add to a total.
 */

import { billToHeading, INCLUDED_WORK_NOTE, includedWorkViewOf, invoiceTermsLabel, type BillingInvoice, type BillingInvoicePlanAmount, type BillingInvoicePlanPart, type BillingPlan, type BillingTimeEntry, type IncludedWorkView } from '@krhomebase/contracts'
import { addDaysLong, formatLongDate, formatMoney, formatShortDate, readCalendarDate, isoDateOf, roundMoney } from './format.ts'
import type { InvoiceIncludedWork, InvoiceLineKind, InvoicePlanProgress, InvoicePlanSection, InvoicePlanSummary, InvoiceReportData, InvoiceReportLine, LetterheadProfile, PayOnlineInfo } from './types.ts'

export { formatLongDate, formatShortDate, roundMoney }

/** The invoice fields the builder reads. The web app's `BillingInvoice` (with `ivid` optional) fits. */
export type InvoiceSource = Pick<
  BillingInvoice,
  'id' | 'matterNumber' | 'invoiceNumber' | 'dateInvoiced' | 'dueDate' | 'clientLabel' | 'amountDue' | 'writeOff' | 'taxAmount' | 'locked' | 'status' | 'billTo'
> &
  Partial<Pick<BillingInvoice, 'includedWorkView' | 'includedWorkOmitted'>>

/** The time entry fields the builder reads. `staffCode` may be missing (the web app's placeholder rows). */
export type InvoiceEntrySource = Pick<BillingTimeEntry, 'id' | 'date' | 'description' | 'kind' | 'hours' | 'rate' | 'amount' | 'staffId' | 'staff'> & {
  staffCode?: string | null
  /** Flat Fee Work (docs/26 stage A1): the flat fee this entry's work is included in. */
  includedIn?: string | null
  /** Why a Time entry bills nothing (No Charge, Pro Bono); null or missing for any other entry. */
  noChargeReason?: BillingTimeEntry['noChargeReason']
}

/**
 * Pay-online block before a link exists (print view, samples, previews). The
 * send-invoice route replaces it with the invoice's own pay link
 * (`<pay host>/p/<token>`, issued by krPaymentRequests.ts) for the email and PDF.
 */
export const DEFAULT_INVOICE_PAY_ONLINE: PayOnlineInfo = {
  url: '',
  urlNote: 'Your secure pay link is included when this invoice is emailed.',
}

/** Absolute pay-online URL (`url` is stored without the scheme); '' when the invoice has no link yet. */
export function payOnlineHref(payOnline: PayOnlineInfo): string {
  const raw = payOnline.url.trim()
  if (!raw) return ''
  const rVal = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`
  return rVal
}

/**
 * The opening of a plan invoice, in the requester's words (Dec 4, 2026; kept as written at the requester's direction,
 * "Build both as planned").
 */
export const PLAN_INVOICE_INTRO =
  'The invoice for the services are listed below. You have been set up on a Billing Plan according to the terms of your Engagement Agreement.'

/** The closing note of a plan invoice, under the totals. */
export const PLAN_INVOICE_NOTE =
  'The amount remaining on your Billing Plan will be invoiced according to your Engagement Agreement; it is not part of the balance due.'

/** Adds `includedWork` to a row only when there is some (so Hidden leaves the shape as it was). */
function withWork<T extends object>(row: T, work: InvoiceIncludedWork | undefined): T & { includedWork?: InvoiceIncludedWork } {
  return work ? { ...row, includedWork: work } : row
}

/** The plan fields the builder reads (the record's plans). */
export type InvoicePlanSource = Pick<BillingPlan, 'id' | 'title' | 'lines'> & Partial<Pick<BillingPlan, 'wholeParts'>>

/** Fine print printed on every invoice (the licensing sentence is appended from the firm profile). */
export const DEFAULT_INVOICE_FINE_PRINT =
  'Questions about this invoice? Call the office listed above. Fees are billed under your engagement ' +
  'agreement; costs advanced on your behalf appear at the amount we paid.'

/** Totals derived from the detail lines, the invoice's tax and the applied credits. */
export interface InvoiceTotals {
  professionalFeesAndCosts: number
  totalAmount: number
  balanceDue: number
}

/**
 * Sums lines and derives the total and balance due.
 *
 * @param lines Detail lines (fees and costs together).
 * @param otherOutstandingBalances Carried balances, or null when none.
 * @param amountReceived Payments and credits already applied (positive).
 * @param taxAmount Tax charged on the invoice (default 0); added to the total amount.
 */
export function computeInvoiceTotals(
  lines: InvoiceReportLine[],
  otherOutstandingBalances: number | null,
  amountReceived: number,
  taxAmount = 0,
): InvoiceTotals {
  const professionalFeesAndCosts = roundMoney(lines.reduce((sum, line) => sum + line.amount, 0))
  const totalAmount = roundMoney(professionalFeesAndCosts + taxAmount + (otherOutstandingBalances ?? 0))
  const balanceDue = Math.max(0, roundMoney(totalAmount - amountReceived))
  const rVal: InvoiceTotals = { professionalFeesAndCosts, totalAmount, balanceDue }
  return rVal
}

/**
 * Derives the bare staff code printed in the Staff column from a Billing label.
 * Labels arrive as "CODE - Display Name"; the code is the part before " - ".
 * A label without a code falls back to the name's initials (max three letters),
 * so the column never carries a full name into the description.
 */
export function deriveStaffCode(label: string): string {
  const trimmed = label.trim()
  if (!trimmed) return ''
  const separator = trimmed.indexOf(' - ')
  if (separator > 0 && separator <= 6) {
    const rVal = trimmed.slice(0, separator).trim()
    return rVal
  }
  // A short single token is already a code (e.g. "DK").
  if (!/\s/.test(trimmed) && trimmed.length <= 6) {
    const rVal = trimmed.toUpperCase()
    return rVal
  }
  const rVal = trimmed
    .split(/\s+/)
    .map((word) => word.replace(/[^A-Za-z]/g, '').charAt(0).toUpperCase())
    .join('')
    .slice(0, 3)
  return rVal
}

/** Maps a Billing entry kind onto the printed line kind. */
function toLineKind(entry: InvoiceEntrySource): InvoiceLineKind {
  // API patch 144: an Expense Recovery prints as a Cost line, under the Expenses heading after the services.
  const rVal: InvoiceLineKind = entry.kind === 'Flat Fee Service' ? 'Flat Fee' : entry.kind === 'Expense Recovery' ? 'Cost' : 'Time'
  return rVal
}

/** The client's words for time that bills nothing: "No charge" or "Pro bono"; undefined for any other entry. */
function noChargeWords(entry: InvoiceEntrySource): InvoiceReportLine['noCharge'] {
  if (!entry.noChargeReason) return undefined
  return entry.noChargeReason === 'Pro Bono' ? 'Pro bono' : 'No charge'
}

/** 1234.5 → "1,234.50" (no currency sign), for text inside a line's description. */
function formatPlainMoney(value: number): string {
  return value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

/** 12.4 → "12.4 hours", 1 → "1 hour": the plan's own wording (docs/26 section 2.4). */
export function includedHoursText(hours: number): string {
  const shown = Number(hours.toFixed(2))
  const rVal = `${shown} ${shown === 1 ? 'hour' : 'hours'}`
  return rVal
}

/**
 * "Work included in this fee: 12.4 hours." With expenses covered by the fee (docs/26 stage A5) it adds "Costs
 * included: $45.00."; with expenses alone it reads "Costs included in this fee: $45.00."
 */
export function includedWorkSummary(hours: number, costs = 0): string {
  const costText = formatMoney(costs)
  if (!(hours > 0) && costs > 0) return `Costs included in this fee: ${costText}.`
  return costs > 0 ? `Work included in this fee: ${includedHoursText(hours)}. Costs included: ${costText}.` : `Work included in this fee: ${includedHoursText(hours)}.`
}

/**
 * The Flat Fee Work of one fee as the client is shown it, or undefined (Hidden, or no work under the fee).
 *
 * @param feeId The flat-fee time entry.
 * @param view What the client sees (Hidden builds nothing).
 * @param work Every Flat Fee Work entry of the client (those of other fees are skipped).
 * @param staffOf The printed staff code of an entry.
 */
export function includedWorkOf(feeId: string, view: IncludedWorkView, work: readonly InvoiceEntrySource[], staffOf: (entry: InvoiceEntrySource) => string): InvoiceIncludedWork | undefined {
  if (view === 'hidden') return undefined
  const own = work
    .filter((entry) => entry.includedIn === feeId && entry.hours > 0)
    .sort((a, b) => sortableDate(a.date).localeCompare(sortableDate(b.date)) || a.id.localeCompare(b.id))
  if (!own.length) return undefined
  // Docs/26 stage A5: an included expense's quantity is not hours; it counts as its cost.
  const isExpense = (entry: InvoiceEntrySource) => entry.kind === 'Expense Recovery'
  const costOf = (entry: InvoiceEntrySource) => roundMoney(entry.hours * entry.rate)
  const hours = Math.round(own.filter((entry) => !isExpense(entry)).reduce((sum, entry) => sum + entry.hours, 0) * 100) / 100
  const costs = roundMoney(own.filter(isExpense).reduce((sum, entry) => sum + costOf(entry), 0))
  const rows =
    view === 'detail'
      ? own.map((entry) => ({ id: entry.id, date: formatShortDate(entry.date), staff: staffOf(entry) || undefined, description: entry.description, hours: isExpense(entry) ? 0 : entry.hours, ...(isExpense(entry) ? { cost: costOf(entry) } : {}) }))
      : []
  const rVal: InvoiceIncludedWork = { view, hours, costs, rows, summary: includedWorkSummary(hours, costs), note: INCLUDED_WORK_NOTE }
  return rVal
}

/**
 * The progress table of each plan the invoice bills. With the plans, every line of the plan is listed (a line this
 * invoice does not bill shows what earlier invoices billed of it, by date); without them, only the lines billed here.
 */
function planProgressOf(invoice: InvoiceSource, parts: readonly BillingInvoicePlanPart[], plans: readonly InvoicePlanSource[] | undefined): InvoicePlanProgress[] {
  const invoiceDate = sortableDate(invoice.dateInvoiced)
  const planIds = [...new Set(parts.map((part) => part.planId))]
  return planIds.map((planId) => {
    const own = parts.filter((part) => part.planId === planId)
    const plan = plans?.find((candidate) => candidate.id === planId)
    const rows = plan
      ? plan.lines.map((line) => {
          const part = own.find((candidate) => candidate.planLineId === line.id)
          if (part) return { id: line.id, label: part.label, description: part.description, fee: part.fee, billedBefore: part.billedBefore, thisInvoice: part.amount, remaining: part.remainingAfter }
          const before = roundMoney(line.parts.filter((item) => item.invoiceId !== invoice.id && sortableDate(item.dateInvoiced) <= invoiceDate).reduce((sum, item) => sum + item.amount, 0))
          return { id: line.id, label: line.label, description: line.description, fee: line.fee, billedBefore: before, thisInvoice: 0, remaining: roundMoney(Math.max(0, line.fee - before)) }
        })
      : own.map((part) => ({ id: part.planLineId, label: part.label, description: part.description, fee: part.fee, billedBefore: part.billedBefore, thisInvoice: part.amount, remaining: part.remainingAfter }))
    const fee = roundMoney(rows.reduce((sum, row) => sum + row.fee, 0))
    const notYetBilled = roundMoney(rows.reduce((sum, row) => sum + row.remaining, 0))
    return { planId, title: own[0]?.planTitle || plan?.title || 'Billing plan', rows, fee, billedToDate: roundMoney(fee - notYetBilled), notYetBilled }
  })
}

/**
 * The plan invoice's own parts (repository patch 118): each plan this invoice bills, by parts or as a whole, with its
 * phases and where the engagement stands. Figures come from the API (`planParts`, `planAmounts`); without the record's
 * plans only the phases billed here are listed.
 */
function planInvoiceOf(
  invoice: InvoiceSource,
  parts: readonly BillingInvoicePlanPart[],
  amounts: readonly BillingInvoicePlanAmount[],
  plans: readonly InvoicePlanSource[] | undefined,
  otherLines: InvoiceReportLine[],
  workOf: (feeId: string) => InvoiceIncludedWork | undefined = () => undefined,
): InvoicePlanSection {
  const invoiceDate = sortableDate(invoice.dateInvoiced)
  const planIds = [...new Set([...amounts.map((item) => item.planId), ...parts.map((part) => part.planId)])]
  const summaries = planIds.map((planId): InvoicePlanSummary => {
    const plan = plans?.find((candidate) => candidate.id === planId)
    const own = parts.filter((part) => part.planId === planId)
    const amount = amounts.find((item) => item.planId === planId)
    const phases = plan
      ? plan.lines.map((line) => withWork({ id: line.id, label: line.label, description: line.description, fee: line.fee, thisInvoice: own.find((part) => part.planLineId === line.id)?.amount ?? 0 }, workOf(line.timeEntryId)))
      : own.map((part) => withWork({ id: part.planLineId, label: part.label, description: part.description, fee: part.fee, thisInvoice: part.amount }, workOf(part.timeEntryId)))
    const fee = amount?.fee ?? roundMoney(phases.reduce((sum, phase) => sum + phase.fee, 0))
    const thisInvoice = roundMoney(own.reduce((sum, part) => sum + part.amount, 0) + (amount?.amount ?? 0))
    // Billed before: the API's figure with a whole amount; else each phase's earlier parts and the earlier whole amounts.
    const wholeBefore = (plan?.wholeParts ?? []).filter((item) => item.invoiceId !== invoice.id && sortableDate(item.dateInvoiced) <= invoiceDate).reduce((sum, item) => sum + item.amount, 0)
    const phasesBefore = plan
      ? plan.lines.reduce((sum, line) => {
          const part = own.find((candidate) => candidate.planLineId === line.id)
          return sum + (part ? part.billedBefore : line.parts.filter((item) => item.invoiceId !== invoice.id && sortableDate(item.dateInvoiced) <= invoiceDate).reduce((total, item) => total + item.amount, 0))
        }, 0)
      : own.reduce((sum, part) => sum + part.billedBefore, 0)
    const billedBefore = amount ? amount.billedBefore : roundMoney(phasesBefore + wholeBefore)
    const remainingAfter = amount ? amount.remainingAfter : roundMoney(Math.max(0, fee - billedBefore - thisInvoice))
    return { planId, title: amount?.planTitle || own[0]?.planTitle || plan?.title || 'Billing plan', phases, byPhase: own.length > 0, fee, billedBefore, thisInvoice, remainingAfter }
  })
  return {
    intro: PLAN_INVOICE_INTRO,
    plans: summaries,
    otherLines,
    otherTotal: roundMoney(otherLines.reduce((sum, line) => sum + line.amount, 0)),
    note: PLAN_INVOICE_NOTE,
  }
}

export interface BuildInvoiceReportDataOptions {
  invoice: InvoiceSource
  /**
   * Billing plans (Dec 4, 2026): the parts of plan lines this invoice bills. Each prints as a flat-fee line with the
   * part's amount (not the whole fee), labeled with its plan line.
   */
  planParts?: readonly BillingInvoicePlanPart[]
  /** Plan invoices (repository patch 118): the amounts this invoice bills toward plans as a whole. */
  planAmounts?: readonly BillingInvoicePlanAmount[]
  /** The client's plans, so the progress table lists every line of each plan billed here (not only those on it). */
  billingPlans?: readonly InvoicePlanSource[]
  /** Entries attached to the invoice (already filtered by the caller). */
  entries: readonly InvoiceEntrySource[]
  clientNumber: string
  /** Letterhead, from `buildLetterhead(firmProfile, officeId)`. */
  letterhead: LetterheadProfile
  /** Recipient lines; the Billing tab only knows the client label today. */
  billToAddressLines?: string[]
  /** Recipient email, printed under the address when known. */
  billToEmail?: string
  matterTitle?: string
  responsibleAttorney?: string
  /** Resolves a staff id to the printed code when the entry carries none; receives the entry's UI label as fallback. */
  staffInitialsFor?: (staffId: string, fallback: string) => string
  amountReceived?: number
  amountReceivedNote?: string
  otherOutstandingBalances?: number | null
  /**
   * Every invoice on the client's account. When given (and the two amounts
   * above are not), "Other outstanding balances" and "Less amount received"
   * come from it (see {@link accountAmountsForInvoice}).
   */
  accountInvoices?: readonly InvoiceSource[]
  trustBalanceAfter?: number
  payOnline?: PayOnlineInfo
  /**
   * Flat Fee Work (docs/26 stage A2): what the client sees of it. Left out: the invoice's own choice, else hidden
   * (`invoiceReportFromRecord` passes the matter's).
   */
  includedWorkView?: IncludedWorkView
  /** Every Flat Fee Work entry of the client (entries with `includedIn`); only those under this invoice's fees print. */
  includedEntries?: readonly InvoiceEntrySource[]
}

/** "MM/DD/YYYY" or "YYYY-MM-DD" → "YYYY-MM-DD" (sortable); '' when unknown. */
function sortableDate(value: string | null | undefined): string {
  const date = readCalendarDate(value ?? '')
  const rVal = date ? isoDateOf(date) : ''
  return rVal
}

/** True when `other` was issued before `invoice` (invoice date, then invoice number). */
function issuedBefore(other: Pick<InvoiceSource, 'dateInvoiced' | 'invoiceNumber'>, invoice: Pick<InvoiceSource, 'dateInvoiced' | 'invoiceNumber'>): boolean {
  const a = sortableDate(other.dateInvoiced)
  const b = sortableDate(invoice.dateInvoiced)
  if (a && b && a !== b) return a < b
  const rVal = (Number(other.invoiceNumber) || 0) < (Number(invoice.invoiceNumber) || Number.MAX_SAFE_INTEGER)
  return rVal
}

/** Bill to (Dec 2, 2026): the fine print of a bill titled to someone else (the payer has no engagement agreement of their own). */
export const BILL_TO_INVOICE_FINE_PRINT =
  "Questions about this invoice? Call the office listed above. Fees are billed under the client's engagement " +
  'agreement; costs advanced appear at the amount we paid.'

/** The invoice's tax as a non-negative amount (a record without `taxAmount` has none). */
function taxOf(invoice: Pick<InvoiceSource, 'taxAmount'>): number {
  const rVal = Math.max(0, roundMoney(invoice.taxAmount ?? 0))
  return rVal
}

/**
 * Amounts that come from the rest of the account:
 * - `otherOutstandingBalances`: balances still open on the client's other sent
 *   invoices issued before this one (null when none);
 * - `amountReceived`: payments already applied to this invoice (for a partly
 *   or fully paid invoice: fees + tax − write-off − balance).
 *
 * Bill to (Dec 2, 2026): a bill titled to someone else never shows the client's other balances, and is never counted in
 * the other balances on the client's own bills.
 */
export function accountAmountsForInvoice(
  invoice: InvoiceSource,
  accountInvoices: readonly InvoiceSource[],
  professionalFeesAndCosts: number,
): { otherOutstandingBalances: number | null; amountReceived: number } {
  const others = invoice.billTo ? [] : accountInvoices
  const other = roundMoney(others
    .filter((row) => row.id !== invoice.id && !row.billTo && row.locked && (row.status === 'Unpaid' || row.status === 'Partially paid') && row.amountDue > 0.004 && issuedBefore(row, invoice))
    .reduce((sum, row) => sum + row.amountDue, 0))
  const paid = invoice.status === 'Partially paid' || invoice.status === 'Paid'
  const amountReceived = paid ? Math.max(0, roundMoney(professionalFeesAndCosts + taxOf(invoice) - Math.abs(invoice.writeOff) - invoice.amountDue)) : 0
  const rVal = { otherOutstandingBalances: other > 0 ? other : null, amountReceived }
  return rVal
}

/**
 * Re-derives the totals of a built report from authoritative account amounts
 * (the send-invoice route does this from D1). `amountReceived` includes the
 * write-off, as printed in "Less amount received".
 */
export function applyAccountTotals(report: InvoiceReportData, otherOutstandingBalances: number | null, amountReceived: number): InvoiceReportData {
  const totalAmount = roundMoney(report.professionalFeesAndCosts + (report.taxAmount ?? 0) + (otherOutstandingBalances ?? 0))
  const rVal: InvoiceReportData = {
    ...report,
    otherOutstandingBalances,
    totalAmount,
    amountReceived: roundMoney(amountReceived),
    balanceDue: Math.max(0, roundMoney(totalAmount - amountReceived)),
  }
  return rVal
}

/**
 * Builds the printable invoice model from Billing tab state.
 *
 * The production invoice does not yet store terms, recipient address, the
 * responsible attorney, or a payment link, so defaults are applied and can be
 * overridden by the caller.
 */
export function buildInvoiceReportData({
  invoice,
  entries,
  clientNumber,
  letterhead,
  billToAddressLines = [],
  billToEmail,
  matterTitle = '',
  responsibleAttorney = 'Daniel Krueger',
  staffInitialsFor,
  amountReceived = 0,
  amountReceivedNote,
  otherOutstandingBalances: otherOutstandingInput,
  accountInvoices,
  trustBalanceAfter,
  payOnline = DEFAULT_INVOICE_PAY_ONLINE,
  planParts = [],
  planAmounts = [],
  billingPlans,
  includedWorkView,
  includedEntries = [],
}: BuildInvoiceReportDataOptions): InvoiceReportData {
  // Prefer the bare code from the API; otherwise let the caller resolve it; never print the UI label.
  const staffOf = (entry: InvoiceEntrySource) => entry.staffCode || (staffInitialsFor ? staffInitialsFor(entry.staffId, entry.staff) : deriveStaffCode(entry.staff))
  const view = includedWorkView ?? includedWorkViewOf(invoice.includedWorkView, null)
  const workOf = (feeId: string) => includedWorkOf(feeId, view, includedEntries, staffOf)
  // Plan invoices: an amount toward a plan as a whole is one flat-fee line, first, as the API saves it.
  const wholeLines: InvoiceReportLine[] = planAmounts.map((item) => ({
    id: `plan-whole-${item.planId}`,
    date: formatShortDate(invoice.dateInvoiced),
    description: `Billing plan: ${item.planTitle}`,
    kind: 'Flat Fee',
    amount: item.amount,
  }))
  // Billing plans: each part is a flat-fee line of the part's amount, first, as the invoice's line items are saved.
  const planLines: InvoiceReportLine[] = planParts.map((part) => ({
    id: `plan-${part.planLineId}`,
    date: formatShortDate(part.date),
    staff: (staffInitialsFor ? staffInitialsFor(part.staffId, '') : '') || undefined,
    description: `${part.label}: ${part.description} (part of ${formatPlainMoney(part.fee)})`,
    kind: 'Flat Fee',
    amount: part.amount,
    ...withWork({}, workOf(part.timeEntryId)),
  }))
  const entryLines: InvoiceReportLine[] = entries.map((entry) => {
    const kind = toLineKind(entry)
    const staff = staffOf(entry)
    const noCharge = kind === 'Time' ? noChargeWords(entry) : undefined
    const rLine: InvoiceReportLine = {
      id: entry.id,
      date: formatShortDate(entry.date),
      staff: staff || undefined,
      // A cost names its quantity and unit cost when it is more than one: "Postage (3 × 12.50)".
      description: kind === 'Cost' && entry.hours > 0 && entry.hours !== 1 ? `${entry.description} (${entry.hours} × ${formatPlainMoney(entry.rate)})` : entry.description,
      kind,
      hours: kind === 'Time' ? entry.hours : undefined,
      rate: kind === 'Time' && !noCharge ? entry.rate : undefined,
      ...(noCharge ? { noCharge } : {}),
      amount: noCharge ? 0 : entry.amount,
      ...withWork({}, kind === 'Flat Fee' ? workOf(entry.id) : undefined),
    }
    return rLine
  })
  // Expenses follow the services (API patch 144), each group in its own order.
  const lines = [...wholeLines, ...planLines, ...entryLines.filter((line) => line.kind !== 'Cost'), ...entryLines.filter((line) => line.kind === 'Cost')]

  // Account amounts (prior open invoices, payments on this one) when the caller passes the account's invoices.
  const fees = roundMoney(lines.reduce((sum, line) => sum + line.amount, 0))
  const account = accountInvoices ? accountAmountsForInvoice(invoice, accountInvoices, fees) : null
  const otherOutstandingBalances = otherOutstandingInput !== undefined ? otherOutstandingInput : account?.otherOutstandingBalances ?? null
  const paymentsReceived = amountReceived || account?.amountReceived || 0
  // A draft write-off reduces what the client owes; it prints inside "Less amount received".
  const received = roundMoney(paymentsReceived + Math.abs(invoice.writeOff))
  const taxAmount = taxOf(invoice)
  const totals = computeInvoiceTotals(lines, otherOutstandingBalances, received, taxAmount)

  const rVal: InvoiceReportData = {
    firm: letterhead,
    invoiceNumber: invoice.invoiceNumber || 'Draft',
    invoiceDate: formatLongDate(invoice.dateInvoiced),
    dueDate: invoice.dueDate ? formatLongDate(invoice.dueDate) : addDaysLong(invoice.dateInvoiced, 30),
    // Invoice terms (repository patch 119): read from the gap between the dates; "Net 30" when there is no due date.
    terms: invoiceTermsLabel(invoice.dateInvoiced, invoice.dueDate),
    // Bill to (Dec 2, 2026): the payer the bill is titled to, and "For" the client; otherwise the client, as before.
    billTo: invoice.billTo
      ? { ...(invoice.billTo.label === 'guarantor' ? { heading: billToHeading(invoice.billTo) } : {}), name: invoice.billTo.name, addressLines: invoice.billTo.addressLines, ...(invoice.billTo.email ? { email: invoice.billTo.email } : {}) }
      : { name: invoice.clientLabel, addressLines: billToAddressLines, ...(billToEmail ? { email: billToEmail } : {}) },
    forClient: invoice.billTo ? invoice.clientLabel : null,
    matterNumber: invoice.matterNumber,
    matterTitle,
    responsibleAttorney,
    clientNumber,
    lines,
    ...(planParts.length ? { planProgress: planProgressOf(invoice, planParts, billingPlans) } : {}),
    ...(planParts.length || planAmounts.length ? { planInvoice: planInvoiceOf(invoice, planParts, planAmounts, billingPlans, entryLines, workOf) } : {}),
    professionalFeesAndCosts: totals.professionalFeesAndCosts,
    taxAmount,
    otherOutstandingBalances,
    totalAmount: totals.totalAmount,
    amountReceived: received,
    amountReceivedNote,
    balanceDue: totals.balanceDue,
    trustBalanceAfter,
    payOnline,
    finePrint: invoice.billTo ? BILL_TO_INVOICE_FINE_PRINT : DEFAULT_INVOICE_FINE_PRINT,
  }
  return rVal
}

/** Inputs for {@link invoiceReportFromRecord}: one invoice and the client's Billing record pieces. */
export interface InvoiceReportFromRecordOptions {
  invoice: InvoiceSource & { entryIds: readonly string[]; planParts?: readonly BillingInvoicePlanPart[]; planAmounts?: readonly BillingInvoicePlanAmount[] }
  /** Billing plans (Dec 4, 2026): the record's plans, for the invoice's progress table and the plan invoice. */
  billingPlans?: readonly InvoicePlanSource[]
  /** Every entry of the record; only those attached to the invoice are printed. */
  entries: readonly InvoiceEntrySource[]
  clientNumber: string
  staffOptions: readonly { id: string; label: string; staffCode?: string | null }[]
  /** Every invoice on the account: fills "Other outstanding balances" and "Less amount received". */
  accountInvoices?: readonly InvoiceSource[]
  letterhead: LetterheadProfile
  billToEmail?: string
  /** Flat Fee Work (docs/26 stage A2): the record's matters, for the matter's choice when the invoice has none. */
  matters?: readonly { matterNumber: string; includedWorkView?: IncludedWorkView | null }[]
}

/**
 * Builds the printable invoice from the Billing record: attached entries only, the bare staff code for the Staff
 * column (the dropdown label "CODE - Name" stays in the UI). Shared by the web app's print (`printDocuments.client.ts`,
 * part 7b, where this logic began as the old `printInvoiceFromBilling`) and the API's invoice email (part 7c), so the
 * printed and the emailed invoice show the same figures.
 */
export function invoiceReportFromRecord({ invoice, entries, clientNumber, staffOptions, accountInvoices, letterhead, billToEmail, billingPlans, matters }: InvoiceReportFromRecordOptions): InvoiceReportData {
  const attached = entries.filter((entry) => invoice.entryIds.includes(entry.id))
  // Flat Fee Work (docs/26 stage A2): the invoice's own choice, else its matter's, else hidden.
  const matter = matters?.find((candidate) => candidate.matterNumber === invoice.matterNumber)
  const includedWorkView = includedWorkViewOf(invoice.includedWorkView, matter?.includedWorkView)
  const rVal = buildInvoiceReportData({
    invoice,
    entries: attached,
    planParts: invoice.planParts ?? [],
    planAmounts: invoice.planAmounts ?? [],
    billingPlans,
    clientNumber,
    letterhead,
    accountInvoices,
    billToEmail,
    includedWorkView,
    // Docs/26 stage A7: the pieces of work this invoice leaves out are not printed (the work itself is unchanged).
    includedEntries: entries.filter((entry) => entry.includedIn && !(invoice.includedWorkOmitted ?? []).includes(entry.id)),
    staffInitialsFor: (staffId, fallback) => {
      const option = staffOptions.find((candidate) => candidate.id === staffId)
      return option?.staffCode ?? deriveStaffCode(option?.label ?? fallback)
    },
  })
  return rVal
}
