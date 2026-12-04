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
 */

import { allotPlanAmount, planPercentAmount, type BillingPlan, type InvoicePlanPart } from '@krhomebase/contracts'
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
  lines: PlanDraftLine[]
}

const cents = (value: number) => Math.round(value * 100)

/** An empty draft for a new plan on a matter. */
export function emptyPlanDraft(matterId: string): PlanDraft {
  return { matterId, title: '', notes: '', lines: [] }
}

/** The draft of a saved plan, to change it. */
export function planDraftOf(plan: Pick<BillingPlan, 'matterId' | 'title' | 'notes' | 'lines'>): PlanDraft {
  return { matterId: plan.matterId, title: plan.title, notes: plan.notes ?? '', lines: plan.lines.map((line) => ({ timeEntryId: line.timeEntryId, label: line.label })) }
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
  const key = (value: PlanDraft) => JSON.stringify([value.matterId, value.title.trim(), value.notes.trim(), value.lines.map((line) => [line.timeEntryId, line.label.trim()])])
  return key(draft) !== key(saved)
}

/** Moves a line up (-1) or down (+1); the order is the order a deposit fills them. */
export function moveDraftLine(lines: readonly PlanDraftLine[], index: number, step: -1 | 1): PlanDraftLine[] {
  const target = index + step
  if (target < 0 || target >= lines.length) return [...lines]
  const next = [...lines]
  const [moved] = next.splice(index, 1)
  next.splice(target, 0, moved!)
  return next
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
export function billFromPlanParts(plan: Pick<BillingPlan, 'lines' | 'totals'>, mode: BillFromPlanMode, value: number, byLine: Readonly<Record<string, number>> = {}): InvoicePlanPart[] {
  const open = plan.lines.map((line) => ({ planLineId: line.id, remaining: line.remaining }))
  if (mode === 'byLine') {
    return plan.lines
      .map((line) => ({ planLineId: line.id, amount: Math.min(cents(byLine[line.id] ?? 0), cents(line.remaining)) / 100 }))
      .filter((part) => part.amount > 0)
  }
  const amount = mode === 'percent' ? planPercentAmount(plan.totals.fee, plan.totals.remaining, value) : value
  return allotPlanAmount(open, amount)
}

/** The sentence that stops "Create invoice", or null. */
export function billFromPlanProblem(plan: Pick<BillingPlan, 'lines'>, mode: BillFromPlanMode, value: number, byLine: Readonly<Record<string, number>>, parts: readonly InvoicePlanPart[]): string | null {
  if (mode === 'percent' && !(value > 0 && value <= 100)) return 'Enter a percent above 0 and at most 100.'
  if (mode === 'amount' && !(value > 0)) return 'Enter the amount to bill.'
  if (mode === 'byLine') {
    const over = plan.lines.find((line) => cents(byLine[line.id] ?? 0) > cents(line.remaining))
    if (over) return `${over.label} has only ${(over.remaining).toFixed(2)} left to bill.`
  }
  if (!parts.length) return 'Nothing is left to bill on this plan, or the amount is zero.'
  return null
}
