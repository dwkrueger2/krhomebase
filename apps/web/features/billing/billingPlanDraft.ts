// file: apps/web/features/billing/billingPlanDraft.ts
/**
 * Billing plans on the screens (the requester's plan, approved Dec 4, 2026; web patch 651): the pure rules behind the
 * Billing Plans tab, its plan dialog and its "Bill from plan" dialog. The API decides everything again; these only keep
 * a form from sending what would be refused, and work out the preview.
 *
 *  - Which entries may become plan lines: flat-fee entries of the plan's matter with an amount, on no invoice and on no
 *    other plan (`planEntryChoices`).
 *  - A plan draft: matter, title, notes and lines (entry and label, in order); its problem sentence and whether it
 *    differs from what was saved (`planDraftProblem`, `planDraftChanged`).
 *  - Bill from plan: a percent of the plan's whole fee or an amount, spread over the lines in order (the deposit fills
 *    Phase I first), or an amount typed per line (`billFromPlanParts`), with the contracts' `allotPlanAmount` and
 *    `planPercentAmount`, shared with the API's tests.
 *
 * The discount is not here: it stays the invoice's Write Off (the requester, Dec 4, 2026).
 *
 * How an amount is divided (web patch 654; the requester, Dec 4, 2026: "3A is my preferred and default method"): each
 * plan keeps its way (`allotment`), chosen on the plan form and changeable in Bill from plan:
 *  - `whole` (the default for a new plan): the amount goes toward the plan as a whole, one line on the invoice, not
 *    toward any phase (`billFromPlanWhole`);
 *  - `in_order`: each phase in order, the first first (plans made before patch 654 keep this);
 *  - `proportional`: each phase in proportion to what it has left (contracts `proportionalPlanAmount`).
 * Whichever way, the amount is never more than the plan has left (`planRemaining`).
 */

import {
  allotPlanAmount,
  planPercentAmount,
  proportionalPlanAmount,
  type BillingPlan,
  type BillingPlanAllotment,
  type InvoicePlanAmount,
  type InvoicePlanPart,
} from '@krhomebase/contracts'
import { formatAccountingAmount } from './formatAccountingAmount'
import type { BillingTimeEntry } from './types'

/** One line of a plan being written: the entry and its label. */
export interface PlanDraftLine {
  timeEntryId: string
  label: string
}

/** A plan being written or changed. */
export interface PlanDraft {
  matterId: string
  title: string
  notes: string
  /** How Bill from plan divides an amount (web patch 654). */
  allotment: BillingPlanAllotment
  lines: PlanDraftLine[]
}

const cents = (value: number) => Math.round(value * 100)

/** An empty draft for a new plan on a matter. */
export function emptyPlanDraft(matterId: string): PlanDraft {
  return { matterId, title: '', notes: '', allotment: 'whole', lines: [] }
}

/** The draft of a saved plan, to change it. */
export function planDraftOf(plan: Pick<BillingPlan, 'matterId' | 'title' | 'notes' | 'lines'> & Partial<Pick<BillingPlan, 'allotment'>>): PlanDraft {
  return {
    matterId: plan.matterId,
    title: plan.title,
    notes: plan.notes ?? '',
    allotment: planAllotmentOf(plan),
    lines: plan.lines.map((line) => ({ timeEntryId: line.timeEntryId, label: line.label })),
  }
}

/** A saved plan's way; an older API leaves it out, which is each phase in order (the API's own default for them). */
export function planAllotmentOf(plan: Partial<Pick<BillingPlan, 'allotment'>>): BillingPlanAllotment {
  return plan.allotment ?? 'in_order'
}

/**
 * The entries that may be lines of a plan on this matter: flat fee, an amount above zero, on no invoice, and on no plan
 * other than this one (`planId`, when changing a plan).
 */
export function planEntryChoices(entries: readonly BillingTimeEntry[], matterId: string, planId: string | null): BillingTimeEntry[] {
  return entries.filter(
    (entry) =>
      !entry.isEmpty &&
      entry.matterId === matterId &&
      entry.kind === 'Flat Fee Service' &&
      entry.amount > 0 &&
      !entry.invoiceId &&
      (!entry.plan || entry.plan.planId === planId),
  )
}

/** The sentence that stops a save, or null when the draft may be sent. */
export function planDraftProblem(draft: PlanDraft): string | null {
  if (!draft.matterId) return 'Choose the matter.'
  if (!draft.title.trim()) return 'Give the plan a title.'
  if (!draft.lines.length) return 'Add at least one flat-fee entry as a line.'
  if (draft.lines.some((line) => !line.label.trim())) return 'Give every line a label, such as "Phase I - Exhibit A".'
  if (new Set(draft.lines.map((line) => line.timeEntryId)).size !== draft.lines.length) return 'An entry may be on the plan once.'
  return null
}

/** True when the draft differs from the saved one (Unsaved Changes Standard). */
export function planDraftChanged(draft: PlanDraft, saved: PlanDraft): boolean {
  const key = (value: PlanDraft) => JSON.stringify([value.matterId, value.title.trim(), value.notes.trim(), value.allotment, value.lines.map((line) => [line.timeEntryId, line.label.trim()])])
  return key(draft) !== key(saved)
}

/** The label a new line is given: "Phase 3" for the third line. */
export function defaultPhaseLabel(position: number): string {
  return `Phase ${position}`
}

/** True for a label still as KR Homebase wrote it ("Phase 2"), not one the person typed. */
export function isDefaultPhaseLabel(label: string): boolean {
  return /^Phase \d+$/.test(label.trim())
}

/**
 * Numbers the default labels by their place again (the requester, Dec 4, 2026): after a move or a removal, the first
 * line still labeled "Phase n" becomes "Phase 1" if it is first, and so on. A label the person typed is never changed.
 */
export function renumberDefaultLabels(lines: readonly PlanDraftLine[]): PlanDraftLine[] {
  return lines.map((line, index) => (isDefaultPhaseLabel(line.label) ? { ...line, label: defaultPhaseLabel(index + 1) } : line))
}

/** Moves a line up (-1) or down (+1); the order is the order a deposit fills them. Default labels follow the order. */
export function moveDraftLine(lines: readonly PlanDraftLine[], index: number, step: -1 | 1): PlanDraftLine[] {
  const target = index + step
  if (target < 0 || target >= lines.length) return [...lines]
  const next = [...lines]
  const [moved] = next.splice(index, 1)
  next.splice(target, 0, moved!)
  return renumberDefaultLabels(next)
}

/** Takes a line off the plan; the default labels after it move up a number. */
export function removeDraftLine(lines: readonly PlanDraftLine[], index: number): PlanDraftLine[] {
  return renumberDefaultLabels(lines.filter((_, at) => at !== index))
}

/** How "Bill from plan" works out what to bill. */
export type BillFromPlanMode = 'percent' | 'amount' | 'byLine'

/**
 * The parts an invoice will bill.
 *
 * @param plan The plan, with what each line has left.
 * @param mode Percent of the whole fee, an amount spread in order, or amounts per line.
 * @param value The percent (0 to 100) or the amount; ignored for `byLine`.
 * @param byLine Amounts by plan line id, for `byLine`.
 */
export function billFromPlanParts(
  plan: Pick<BillingPlan, 'lines' | 'totals'>,
  mode: BillFromPlanMode,
  value: number,
  byLine: Readonly<Record<string, number>> = {},
  allotment: Exclude<BillingPlanAllotment, 'whole'> = 'in_order',
): InvoicePlanPart[] {
  const open = plan.lines.map((line) => ({ planLineId: line.id, remaining: line.remaining }))
  if (mode === 'byLine') {
    return plan.lines
      .map((line) => ({ planLineId: line.id, amount: Math.min(cents(byLine[line.id] ?? 0), cents(line.remaining)) / 100 }))
      .filter((part) => part.amount > 0)
  }
  const amount = billFromPlanAmount(plan, mode, value)
  return allotment === 'proportional' ? proportionalPlanAmount(open, amount) : allotPlanAmount(open, amount)
}

/** What the plan has left, worked out from its totals (whole amounts included). */
export function planRemaining(plan: Pick<BillingPlan, 'totals'>): number {
  return Math.max(0, plan.totals.remaining)
}

/** The amount a percent or a typed amount bills, never more than the plan has left. */
export function billFromPlanAmount(plan: Pick<BillingPlan, 'totals'>, mode: Exclude<BillFromPlanMode, 'byLine'>, value: number): number {
  const asked = mode === 'percent' ? planPercentAmount(plan.totals.fee, plan.totals.remaining, value) : value
  return Math.min(cents(Math.max(0, asked)), cents(planRemaining(plan))) / 100
}

/**
 * Bill from plan toward the plan as a whole (web patch 654, the requester's default): one amount, sent as the
 * invoice's `planAmounts`; none when it is zero.
 */
export function billFromPlanWhole(plan: Pick<BillingPlan, 'id' | 'totals'>, mode: Exclude<BillFromPlanMode, 'byLine'>, value: number): InvoicePlanAmount[] {
  const amount = billFromPlanAmount(plan, mode, value)
  return amount > 0 ? [{ planId: plan.id, amount }] : []
}

/** The sentence that stops "Create invoice", or null. */
export function billFromPlanProblem(plan: Pick<BillingPlan, 'lines'>, mode: BillFromPlanMode, value: number, byLine: Readonly<Record<string, number>>, parts: readonly { amount: number }[]): string | null {
  if (mode === 'percent' && !(value > 0 && value <= 100)) return 'Enter a percent above 0 and at most 100.'
  if (mode === 'amount' && !(value > 0)) return 'Enter the amount to bill.'
  if (mode === 'byLine') {
    const over = plan.lines.find((line) => cents(byLine[line.id] ?? 0) > cents(line.remaining))
    if (over) return `${over.label} has only ${(over.remaining).toFixed(2)} left to bill.`
  }
  // By line with nothing typed yet (web patch 652): say what to do, not that nothing is left.
  if (!parts.length && mode === 'byLine' && plan.lines.some((line) => cents(line.remaining) > 0)) return 'Type the amount to bill on at least one line.'
  if (!parts.length) return 'Nothing is left to bill on this plan, or the amount is zero.'
  return null
}

/**
 * What to do next on a plan (the requester, Dec 4, 2026, web patch 652: "make the Billing Plans tab easier to follow").
 * `kind` says which button the tab offers beside the sentence:
 *  - `draft`: a draft invoice bills part of the plan; it must be checked and locked before a payment can be posted to it
 *    (payments go only to locked invoices, the requester's rule of Nov 16, 2026). `invoiceId` is the first draft.
 *  - `bill`: nothing is billed yet, or the invoices are paid and work is left: Bill from plan.
 *  - `payment`: locked invoices of the plan still have money owed: post it in Payments.
 *  - `done`: every line is billed and paid.
 */
export interface PlanNextStep {
  kind: 'draft' | 'bill' | 'payment' | 'done'
  /** One sentence; `**bold**` names a button. */
  text: string
  invoiceId?: string
  invoiceNumber?: string
}

/** @returns The next step on the plan, worked out from the API's figures only. */
export function planNextStep(plan: Pick<BillingPlan, 'lines' | 'totals'> & Partial<Pick<BillingPlan, 'wholeParts'>>): PlanNextStep {
  const draft = [...(plan.wholeParts ?? []), ...plan.lines.flatMap((line) => line.parts)].find((part) => !part.locked)
  if (draft) {
    return {
      kind: 'draft',
      text: `Next: open draft invoice #${draft.invoiceNumber}, check it, then **Lock** it in Invoices. A payment can be posted only to a locked invoice.`,
      invoiceId: draft.invoiceId,
      invoiceNumber: draft.invoiceNumber,
    }
  }
  const owed = cents(plan.totals.balanceDue) > 0
  const left = cents(plan.totals.remaining) > 0
  if (cents(plan.totals.billed) === 0) return { kind: 'bill', text: 'Next: press **Bill from plan** to make the first invoice, for example a 50% deposit.' }
  if (owed) {
    const amount = formatAccountingAmount(plan.totals.balanceDue)
    return {
      kind: 'payment',
      text: left ? `Next: post the client’s payment in **Payments** (${amount} owed). Bill the rest with **Bill from plan** as the work is done.` : `Every line is billed. Next: post the client’s payment in **Payments** (${amount} owed).`,
    }
  }
  if (left) return { kind: 'bill', text: 'Its invoices are paid. When more work is done, press **Bill from plan** and bill it **By line**.' }
  return { kind: 'done', text: 'Done: every line is billed and paid.' }
}
