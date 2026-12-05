// file: packages/contracts/src/billingPlans.ts
/**
 * Billing plans: progress billing of flat fees (the requester's plan, approved Dec 4, 2026; repository patch 116,
 * migration 116). A client signs one engagement for several pieces of work (Phase I estate plan $4,500, Phase II LLC
 * agreements $1,500, Phase III a new LLC $1,850), pays a deposit, and the rest is billed as each piece is finished.
 *
 * How it is kept:
 *  - Each piece is one flat-fee time entry, entered whole. A plan on the matter lists those entries as its lines, with a
 *    label and an order. A time entry is on one plan at most.
 *  - An invoice bills part of a line (`InvoicePlanPart`): its line item for that entry carries the part's amount. What a
 *    line has been billed is the sum of its line items on invoices that are not void, so the register, the Statement of
 *    Account and the payments need nothing new: every invoice still posts its total, as before. Voiding an invoice gives
 *    its parts back.
 *  - A line can never be billed more than its fee. A time entry is marked Billed only when its line is fully billed.
 *  - Once any part is billed (on an invoice that is not void), the plan is locked: its entries cannot be changed or
 *    deleted, and lines cannot be added or removed. Labels, the title and the notes may still change.
 *  - The discount stays on the invoice (the Write Off), not on the plan (the requester, Dec 4, 2026).
 *  - Trust is not part of plans yet.
 *
 * The routes are under `/v1/billing/clients/{clientId}/billing-plans` and are closed to outside tools. The plans ride on
 * the Billing record (`BillingRecord.billingPlans`); an invoice that bills a plan carries `planParts`.
 *
 * How a plan divides an amount (repository patch 118, migration 118; the requester, Dec 4, 2026, "3A is my preferred
 * and default method"): `allotment`.
 *  - `whole`: the invoice bills the plan as a whole, toward no one phase (`InvoicePlanAmount`). The invoice keeps one
 *    line for the plan (`invoice_line_item.billing_plan_id`, no time entry). The default for a new plan.
 *  - `in_order`: each phase in order (`allotPlanAmount`), as plans billed before patch 118. Existing plans keep it.
 *  - `proportional`: spread over the phases by what each has left (`proportionalPlanAmount`).
 *  What a plan has billed is its lines' parts plus its whole amounts, on invoices that are not void. The phases' own
 *  billed figures count only their parts; the plan's figures count both. When a plan is fully billed through a whole
 *  amount, its entries are marked Billed on the invoice that finished it.
 */

import { z } from 'zod'

const id = z.string().trim().min(1).max(120)
const money = z.number().finite()

/** The status words of a plan, worked out from what is billed (nothing is stored). */
export const BillingPlanStatus = z.enum(['Draft', 'Active', 'Completed'])
export type BillingPlanStatus = z.infer<typeof BillingPlanStatus>

/** How Bill from plan divides an amount over the plan (migration 118). */
export const BillingPlanAllotment = z.enum(['whole', 'in_order', 'proportional'])
export type BillingPlanAllotment = z.infer<typeof BillingPlanAllotment>

/** The words for each way, for the screens. */
export const BILLING_PLAN_ALLOTMENT_LABELS: Readonly<Record<BillingPlanAllotment, string>> = {
  whole: 'The invoice as a whole',
  in_order: 'Each phase in order',
  proportional: 'Each phase in proportion',
}

/** One invoice's part of a plan line, as the plan lists it. */
export const BillingPlanLinePart = z.object({
  invoiceId: z.string().describe('The invoice that billed this part.'),
  invoiceNumber: z.string().describe('Its number.'),
  dateInvoiced: z.string().describe('Its date, MM/DD/YYYY.'),
  amount: z.number().describe('The amount of the line this invoice billed.'),
  locked: z.boolean().describe('True once the invoice is finalized (sent to the client).'),
})
export type BillingPlanLinePart = z.infer<typeof BillingPlanLinePart>

/** A line of a plan: one flat-fee time entry and how much of it is billed. */
export const BillingPlanLine = z.object({
  id: z.string().describe('The plan line id (bpln_...).'),
  timeEntryId: z.string().describe('The flat-fee time entry this line bills.'),
  label: z.string().describe('The label shown on the screens and the invoice, such as "Phase I - Exhibit A".'),
  order: z.number().int().describe('Order on the plan, from 0. A deposit fills the lines in this order.'),
  description: z.string().describe("The time entry's description."),
  fee: z.number().describe("The time entry's amount: the whole fee for this piece of work."),
  billed: z.number().describe('What invoices that are not void have billed of it so far.'),
  remaining: z.number().describe('What is left to bill: fee minus billed.'),
  parts: z.array(BillingPlanLinePart).describe('The invoices that billed part of it, oldest first.'),
})
export type BillingPlanLine = z.infer<typeof BillingPlanLine>

/** A billing plan on the record. */
export const BillingPlan = z.object({
  id: z.string().describe('The plan id (bpl_...).'),
  matterId: z.string().describe('The matter. Every entry on the plan and every invoice that bills it belong to it.'),
  matterNumber: z.string().describe('The matter number.'),
  title: z.string().describe('The plan title.'),
  notes: z.string().nullable().describe('Staff notes, never printed.'),
  status: BillingPlanStatus.describe('Draft: nothing billed yet. Active: part billed. Completed: the whole fee is billed.'),
  allotment: BillingPlanAllotment.optional().describe("How Bill from plan divides an amount. Left out by an older API: 'in_order'."),
  wholeParts: z
    .array(BillingPlanLinePart)
    .optional()
    .describe('The invoices that billed the plan as a whole (toward no one phase), oldest first. Left out or empty: none.'),
  locked: z.boolean().describe('True once any part is billed: entries and lines can no longer change.'),
  totals: z
    .object({
      fee: z.number().describe('The fees of every line together.'),
      billed: z.number().describe("Billed so far, on invoices that are not void: the lines' parts and the whole amounts."),
      remaining: z.number().describe('Not yet billed.'),
      paid: z.number().describe('Paid on the invoices that bill this plan (an invoice may also carry other work).'),
      balanceDue: z.number().describe('Still owed on the invoices that bill this plan.'),
    })
    .describe('The plan as a whole.'),
  lines: z.array(BillingPlanLine).describe('The lines in their order.'),
  createdAt: z.string().describe('When the plan was made (ISO time).'),
})
export type BillingPlan = z.infer<typeof BillingPlan>

/** A plan part on an invoice (the record's `BillingInvoice.planParts`). */
export const BillingInvoicePlanPart = z.object({
  planId: z.string().describe('The plan.'),
  planTitle: z.string().describe('The plan title.'),
  planLineId: z.string().describe('The plan line.'),
  timeEntryId: z.string().describe('The flat-fee time entry of the line.'),
  label: z.string().describe('The line label.'),
  description: z.string().describe("The time entry's description."),
  date: z.string().describe("The time entry's date, MM/DD/YYYY."),
  staffId: z.string().describe("The time entry's staff member."),
  amount: z.number().describe('The amount this invoice bills of the line.'),
  fee: z.number().describe("The line's whole fee."),
  billedBefore: z.number().describe('Billed of the line by earlier invoices that are not void.'),
  remainingAfter: z.number().describe('Left to bill after this invoice.'),
})
export type BillingInvoicePlanPart = z.infer<typeof BillingInvoicePlanPart>

/**
 * An amount an invoice bills toward a plan as a whole (the record's `BillingInvoice.planAmounts`; migration 118). The
 * invoice prints the plan's phases with their fees, then this amount against the engagement.
 */
export const BillingInvoicePlanAmount = z.object({
  planId: z.string().describe('The plan.'),
  planTitle: z.string().describe('The plan title.'),
  amount: z.number().describe('What this invoice bills toward the plan.'),
  fee: z.number().describe("The plan's whole fee."),
  billedBefore: z.number().describe('Billed of the plan by earlier invoices that are not void (parts and whole amounts).'),
  remainingAfter: z.number().describe('Left to bill on the plan after this invoice.'),
})
export type BillingInvoicePlanAmount = z.infer<typeof BillingInvoicePlanAmount>

/** A time entry's place on a plan (the record's `BillingTimeEntry.plan`). */
export const BillingTimeEntryPlan = z.object({
  planId: z.string().describe('The plan.'),
  planLineId: z.string().describe('The plan line.'),
  label: z.string().describe('The line label.'),
  billed: z.number().describe('Billed so far.'),
  remaining: z.number().describe('Left to bill.'),
  locked: z.boolean().describe('True once the plan is locked: the entry cannot be changed or deleted.'),
})
export type BillingTimeEntryPlan = z.infer<typeof BillingTimeEntryPlan>

// ----------------------------------------------------------------------------------------------------------
// Writes

export const BillingPlanParams = z.object({
  clientId: id.describe('The client account id.'),
  planId: id.describe('The plan id.'),
})

/** One line of a plan save. */
export const BillingPlanLineBody = z
  .object({
    timeEntryId: id.describe('A flat-fee time entry of the plan\'s matter that is on no invoice and no other plan.'),
    label: z.string().trim().min(1).max(120).describe('The label shown on the screens and the invoice.'),
  })
  .strict()
export type BillingPlanLineBody = z.infer<typeof BillingPlanLineBody>

/**
 * Create a plan, or save one whole (title, notes and lines; the order of `lines` is the plan's order). Once a plan is
 * locked, a save must list the same entries: labels, order, title and notes may change.
 */
export const BillingPlanBody = z
  .object({
    matterId: id.describe('The matter. It cannot change once the plan is locked.'),
    title: z.string().trim().min(1).max(200).describe('The plan title.'),
    notes: z.string().trim().max(4000).optional().describe('Staff notes, never printed. Empty clears them; left out keeps them on a save.'),
    allotment: BillingPlanAllotment.optional().describe("How Bill from plan divides an amount. Left out: 'whole' on create, the saved way on a save."),
    lines: z.array(BillingPlanLineBody).min(1).max(50).describe('The lines in order. A time entry may appear once.'),
  })
  .strict()
export type BillingPlanBody = z.infer<typeof BillingPlanBody>

export const BillingPlanWriteData = z.object({ id: z.string().describe('The plan id.') })
export type BillingPlanWriteData = z.infer<typeof BillingPlanWriteData>

/** A part of a plan line put on an invoice (`InvoiceBody.planParts`). */
export const InvoicePlanPart = z
  .object({
    planLineId: id.describe('The plan line to bill.'),
    amount: money.positive().describe('How much of the line this invoice bills; at most what is left of it.'),
  })
  .strict()
export type InvoicePlanPart = z.infer<typeof InvoicePlanPart>

/** An amount put on an invoice toward a plan as a whole (`InvoiceBody.planAmounts`; migration 118). */
export const InvoicePlanAmount = z
  .object({
    planId: id.describe('The plan to bill.'),
    amount: money.positive().describe("What this invoice bills toward the plan; at most what is left of the plan's fee."),
  })
  .strict()
export type InvoicePlanAmount = z.infer<typeof InvoicePlanAmount>

// ----------------------------------------------------------------------------------------------------------
// Arithmetic shared by the API and the screens (pure)

const cents = (value: number) => Math.round(value * 100)

/**
 * Spreads an amount over plan lines in their order: each line takes what it has left until the amount is used
 * (the deposit fills Phase I first). Whole cents; an amount larger than everything left bills everything left.
 *
 * @param lines The lines in plan order with what each has left.
 * @param amount The amount to bill.
 * @returns One part per line that gets something, in order.
 */
export function allotPlanAmount(lines: ReadonlyArray<{ planLineId: string; remaining: number }>, amount: number): InvoicePlanPart[] {
  let left = Math.max(0, cents(amount))
  const parts: InvoicePlanPart[] = []
  for (const line of lines) {
    if (left <= 0) break
    const take = Math.min(left, Math.max(0, cents(line.remaining)))
    if (take > 0) parts.push({ planLineId: line.planLineId, amount: take / 100 })
    left -= take
  }
  return parts
}

/**
 * The amount for a percent of a plan's whole fee, rounded to the cent and never more than what is left.
 *
 * @param fee The plan's whole fee.
 * @param remaining What is left to bill.
 * @param percent 0 to 100.
 */
export function planPercentAmount(fee: number, remaining: number, percent: number): number {
  const wanted = Math.round(cents(fee) * Math.min(100, Math.max(0, percent)) / 100)
  return Math.min(wanted, Math.max(0, cents(remaining))) / 100
}

/**
 * Spreads an amount over plan lines in proportion to what each has left (the requester's 2B, Dec 4, 2026). Whole cents:
 * each line gets its share rounded down, and the cents left over go one at a time to the lines with the largest
 * remainders (ties to the earlier line). An amount larger than everything left bills everything left.
 *
 * @param lines The lines in plan order with what each has left.
 * @param amount The amount to bill.
 * @returns One part per line that gets something, in order.
 */
export function proportionalPlanAmount(lines: ReadonlyArray<{ planLineId: string; remaining: number }>, amount: number): InvoicePlanPart[] {
  const open = lines.map((line) => ({ planLineId: line.planLineId, left: Math.max(0, cents(line.remaining)) })).filter((line) => line.left > 0)
  const totalLeft = open.reduce((sum, line) => sum + line.left, 0)
  const wanted = Math.min(Math.max(0, cents(amount)), totalLeft)
  if (wanted <= 0 || totalLeft <= 0) return []
  const shares = open.map((line, index) => {
    const exact = (line.left * wanted) / totalLeft
    return { ...line, index, take: Math.min(line.left, Math.floor(exact)), rest: exact - Math.floor(exact) }
  })
  let spare = wanted - shares.reduce((sum, line) => sum + line.take, 0)
  for (const line of [...shares].sort((a, b) => b.rest - a.rest || a.index - b.index)) {
    if (spare <= 0) break
    if (line.take < line.left) {
      line.take += 1
      spare -= 1
    }
  }
  return shares.filter((line) => line.take > 0).map((line) => ({ planLineId: line.planLineId, amount: line.take / 100 }))
}
