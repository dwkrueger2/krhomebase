// file: apps/api/src/features/billing/billingPlans.ts
/**
 * Billing plans: progress billing of flat fees (the requester's plan, approved Dec 4, 2026; repository patch 116,
 * API patch 101, migration 116). The shapes and the whole idea are in `packages/contracts/src/billingPlans.ts`.
 *
 * Kept apart from `rules.ts`, which is already long; `rules.ts` calls these for the record and for invoices.
 *
 * The rules:
 *  - A plan lists flat-fee time entries of one matter of the client, each once, with a label and an order. A time entry
 *    is on one plan at most, and joins a plan only while it is on no invoice.
 *  - What a line has billed is the sum of the visible line items of its time entry on invoices that are not void
 *    (`billedPartsOfEntries`). Nothing else stores it, so the invoice, the register and the plan cannot disagree, and a
 *    voided invoice gives its parts back by itself.
 *  - An invoice may bill part of a line (`InvoiceBody.planParts`), never more than the line has left. The time entry is
 *    marked Billed (on that invoice) only when its line is fully billed.
 *  - The plan is locked once any part is billed, on any invoice that is not void (a draft too): its entries cannot be
 *    changed or deleted, and its lines and matter cannot change. Its title, notes, labels and order still may.
 *  - A plan entry never goes on an invoice as an ordinary entry (`entryIds`).
 *  - The discount stays on the invoice (its Write Off), not on the plan (the requester, Dec 4, 2026).
 *
 * Plan invoices (repository patch 118, API patch 103, migration 118; the requester, Dec 4, 2026):
 *  - A plan has a way of dividing an amount (`allotment`): `whole` (new plans), `in_order` or `proportional`. The way is
 *    the screens' default for Bill from plan; the API takes whatever the invoice sends.
 *  - An invoice may bill a plan as a whole (`InvoiceBody.planAmounts`): one line with `billing_plan_id` and no time
 *    entry. What a plan has billed is its lines' parts plus these lines (`wholePartsOfPlans`), on invoices that are not
 *    void, so nothing else stores it either.
 *  - A plan is never billed past its fee: this invoice's parts and amount for a plan together are at most what the
 *    plan has left (`checkPlanTotals`), as each part is at most what its line has left.
 *  - When a whole amount finishes the plan, every entry of the plan not already billed elsewhere is marked Billed on
 *    that invoice; a later save that no longer finishes it releases them. A void releases them as it releases any entry.
 */

import { BillingPlanAllotment, type BillingInvoicePlanAmount, type BillingInvoicePlanPart, type BillingPlan, type BillingPlanBody, type BillingTimeEntryPlan, type InvoicePlanAmount, type InvoicePlanPart } from '@krhomebase/contracts'
import type { BilledPartRow, BillingPlanLineRow, BillingPlanLineWithPlanRow, BillingPlanRow, BillingQueries, InvoiceLineRow, InvoiceRow, MatterRow, TimeEntryRow, WholePartRow } from './queries.ts'
import { auditor, BillingError, dateForDisplay, entryAmount, invoiceLocked, matterBelongsToClient, requireClient, type Actor } from './rules.ts'

const cents = (value: number) => Math.round(value * 100)
const round = (value: number) => Math.round(value * 100) / 100
const newId = (prefix: string) => `${prefix}_${crypto.randomUUID()}`

function num(value: unknown, fallback = 0): number {
  const parsed = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

const isFlatFee = (entry: Pick<TimeEntryRow, 'billing_mode'>) => entry.billing_mode.startsWith('flat_fee')
const visible = (line: InvoiceLineRow) => num(line.display_on_invoice, 1) !== 0

/** The billed parts of each time entry, oldest invoice first. */
function partsByEntry(parts: BilledPartRow[]): Map<string, BilledPartRow[]> {
  const rVal = new Map<string, BilledPartRow[]>()
  for (const part of parts) rVal.set(part.time_entry_id, [...(rVal.get(part.time_entry_id) ?? []), part])
  return rVal
}

const sumParts = (parts: ReadonlyArray<{ amount: number }>) => round(parts.reduce((sum, part) => sum + num(part.amount), 0))

/** The plan's way of dividing an amount; anything unknown reads as the old way (each phase in order). */
export function planAllotment(plan: Pick<BillingPlanRow, 'allotment'>): BillingPlanAllotment {
  const parsed = BillingPlanAllotment.safeParse(plan.allotment)
  return parsed.success ? parsed.data : 'in_order'
}

/** Orders billed items by their invoice: date, then when it was made, then id (as the queries order them). */
const invoiceKey = (row: { invoice_date: string; invoice_created_at: string; invoice_id: string }) => `${row.invoice_date}|${row.invoice_created_at}|${row.invoice_id}`

/** The whole amounts of each plan, oldest invoice first. */
function wholeByPlan(rows: WholePartRow[]): Map<string, WholePartRow[]> {
  const rVal = new Map<string, WholePartRow[]>()
  for (const row of rows) rVal.set(row.billing_plan_id, [...(rVal.get(row.billing_plan_id) ?? []), row])
  return rVal
}

const partView = (part: BilledPartRow | WholePartRow) => ({
  invoiceId: part.invoice_id,
  invoiceNumber: part.invoice_number,
  dateInvoiced: dateForDisplay(part.invoice_date),
  amount: round(num(part.amount)),
  locked: invoiceLocked(part.status),
})

// ----------------------------------------------------------------------------------------------------------
// The record

/** What the Billing record needs about plans. */
export interface PlanView {
  plans: BillingPlan[]
  /** Each plan entry's place on its plan. */
  entryPlans: Map<string, BillingTimeEntryPlan>
  /** The ids of every time entry on a plan in view. */
  planEntryIds: Set<string>
  /** The plan parts an invoice bills, from its line items. */
  partsOf(invoice: InvoiceRow, lines: InvoiceLineRow[]): BillingInvoicePlanPart[]
  /** The amounts an invoice bills toward plans as a whole, from its line items (migration 118). */
  amountsOf(invoice: InvoiceRow, lines: InvoiceLineRow[]): BillingInvoicePlanAmount[]
}

/**
 * Reads the client's plans (those of the matters in view) and works out what each line has billed.
 *
 * @param entries The record's time entries (the plans' entries are among them).
 * @param invoices The record's invoices (for what was paid on the plan's invoices).
 */
export async function loadPlanView(
  queries: BillingQueries,
  clientId: string,
  inScope: (matterId: string | null) => boolean,
  entries: TimeEntryRow[],
  invoices: InvoiceRow[],
  matters: Map<string, MatterRow>,
): Promise<PlanView> {
  const planRows = (await queries.plansOfClient(clientId)).filter((plan) => inScope(plan.matter_id))
  const lineRows = await queries.linesOfPlans(planRows.map((plan) => plan.id))
  const partRows = await queries.billedPartsOfEntries(lineRows.map((line) => line.time_entry_id))
  const billed = partsByEntry(partRows)
  const wholeRows = await queries.wholePartsOfPlans(planRows.map((plan) => plan.id))
  const whole = wholeByPlan(wholeRows)
  const planOfEntry = new Map(lineRows.map((line) => [line.time_entry_id, line.billing_plan_id]))
  const entryById = new Map(entries.map((entry) => [entry.id, entry]))
  const invoiceById = new Map(invoices.map((invoice) => [invoice.id, invoice]))
  const lineByEntry = new Map(lineRows.map((line) => [line.time_entry_id, line]))
  const planById = new Map(planRows.map((plan) => [plan.id, plan]))
  const entryPlans = new Map<string, BillingTimeEntryPlan>()

  const plans = planRows.map((plan): BillingPlan => {
    const lines = lineRows.filter((line) => line.billing_plan_id === plan.id).sort((a, b) => a.sort_order - b.sort_order)
    const projected = lines.map((line) => {
      const entry = entryById.get(line.time_entry_id)
      const parts = billed.get(line.time_entry_id) ?? []
      const fee = entry ? round(entryAmount(entry)) : 0
      const done = sumParts(parts)
      return {
        id: line.id,
        timeEntryId: line.time_entry_id,
        label: line.label,
        order: num(line.sort_order),
        description: entry?.description ?? '',
        fee,
        billed: done,
        remaining: round(Math.max(0, fee - done)),
        parts: parts.map(partView),
      }
    })
    const wholeParts = (whole.get(plan.id) ?? []).map(partView)
    const locked = projected.some((line) => line.parts.length > 0) || wholeParts.length > 0
    const fee = round(projected.reduce((sum, line) => sum + line.fee, 0))
    const billedTotal = round(projected.reduce((sum, line) => sum + line.billed, 0) + sumParts(wholeParts))
    // A whole amount belongs to no one line, so the plan's remaining is its fee less everything billed.
    const remaining = round(Math.max(0, fee - billedTotal))
    const planInvoices = [...new Set([...projected.flatMap((line) => line.parts.map((part) => part.invoiceId)), ...wholeParts.map((part) => part.invoiceId)])]
      .map((id) => invoiceById.get(id))
      .filter((row): row is InvoiceRow => Boolean(row))
    for (const line of projected) entryPlans.set(line.timeEntryId, { planId: plan.id, planLineId: line.id, label: line.label, billed: line.billed, remaining: line.remaining, locked })
    return {
      id: plan.id,
      matterId: plan.matter_id,
      matterNumber: matters.get(plan.matter_id)?.matter_number ?? plan.matter_id,
      title: plan.title,
      notes: plan.notes,
      status: !locked ? 'Draft' : remaining <= 0 ? 'Completed' : 'Active',
      allotment: planAllotment(plan),
      ...(wholeParts.length ? { wholeParts } : {}),
      locked,
      totals: {
        fee,
        billed: billedTotal,
        remaining,
        paid: round(planInvoices.reduce((sum, row) => sum + num(row.amount_paid), 0)),
        balanceDue: round(planInvoices.reduce((sum, row) => sum + num(row.balance_due), 0)),
      },
      lines: projected,
      createdAt: plan.created_at,
    }
  })

  const partsOf = (invoice: InvoiceRow, lines: InvoiceLineRow[]): BillingInvoicePlanPart[] =>
    lines
      .filter((line) => visible(line) && line.time_entry_id && lineByEntry.has(line.time_entry_id))
      .map((line) => {
        const planLine = lineByEntry.get(line.time_entry_id!)!
        const plan = planById.get(planLine.billing_plan_id)
        const entry = entryById.get(planLine.time_entry_id)
        const parts = billed.get(planLine.time_entry_id) ?? []
        const at = parts.findIndex((part) => part.invoice_id === invoice.id)
        // A void invoice is not among the billed parts: it counts what was billed up to its own date.
        const before = at >= 0 ? parts.slice(0, at) : parts.filter((part) => part.invoice_date <= invoice.invoice_date)
        const fee = entry ? round(entryAmount(entry)) : 0
        const amount = round(num(line.total_amount))
        const billedBefore = sumParts(before)
        return {
          planId: planLine.billing_plan_id,
          planTitle: plan?.title ?? '',
          planLineId: planLine.id,
          timeEntryId: planLine.time_entry_id,
          label: planLine.label,
          description: entry?.description ?? '',
          date: dateForDisplay(entry?.entry_date),
          staffId: entry?.user_id ?? '',
          amount,
          fee,
          billedBefore,
          remainingAfter: round(Math.max(0, fee - billedBefore - amount)),
        }
      })

  // Everything a plan billed, in invoice order, for "billed before" on a whole amount.
  const billedItems = [
    ...partRows.map((row) => ({ planId: planOfEntry.get(row.time_entry_id) ?? '', key: invoiceKey(row), invoiceId: row.invoice_id, date: row.invoice_date, amount: num(row.amount) })),
    ...wholeRows.map((row) => ({ planId: row.billing_plan_id, key: invoiceKey(row), invoiceId: row.invoice_id, date: row.invoice_date, amount: num(row.amount) })),
  ]
  const planView = new Map(plans.map((plan) => [plan.id, plan]))

  const amountsOf = (invoice: InvoiceRow, lines: InvoiceLineRow[]): BillingInvoicePlanAmount[] =>
    lines
      .filter((line) => visible(line) && !line.time_entry_id && line.billing_plan_id && planById.has(line.billing_plan_id))
      .map((line) => {
        const planId = line.billing_plan_id!
        const plan = planView.get(planId)
        const own = billedItems.find((item) => item.planId === planId && item.invoiceId === invoice.id)
        // A void invoice is not among the billed items: it counts what was billed up to its own date.
        const before = billedItems.filter((item) => item.planId === planId && item.invoiceId !== invoice.id && (own ? item.key < own.key : item.date <= invoice.invoice_date))
        const fee = plan?.totals.fee ?? 0
        const amount = round(num(line.total_amount))
        const billedBefore = sumParts(before)
        // This invoice's parts of the plan's lines count too (an invoice may bill a phase and the whole plan).
        const here = own ? sumParts(billedItems.filter((item) => item.planId === planId && item.invoiceId === invoice.id)) : amount
        return { planId, planTitle: plan?.title ?? '', amount, fee, billedBefore, remainingAfter: round(Math.max(0, fee - billedBefore - here)) }
      })

  return { plans, entryPlans, planEntryIds: new Set(lineRows.map((line) => line.time_entry_id)), partsOf, amountsOf }
}

// ----------------------------------------------------------------------------------------------------------
// Invoices that bill a plan

/** A plan part checked and ready for the invoice's line items. */
export interface PlannedPart {
  line: BillingPlanLineWithPlanRow
  entry: TimeEntryRow
  amount: number
  /** True when this part finishes the line: the time entry is then marked Billed on this invoice. */
  fullyBilled: boolean
}

/** Refuses plan entries sent as ordinary invoice entries: their parts go in `planParts`. */
export async function refusePlanEntries(queries: BillingQueries, entryIds: readonly string[]): Promise<void> {
  const onPlan = await queries.planLinesOfEntries([...new Set(entryIds)])
  if (onPlan.length) throw new BillingError('VALIDATION_INVOICE_ENTRY_ON_PLAN', 422, 'A flat fee on a billing plan is billed through its plan, not as a whole entry.')
}

/**
 * Checks the plan parts of an invoice save. Left out on a save, the parts the invoice has keep their amounts; left out
 * on create, there are none.
 *
 * @param invoiceId The invoice being saved, or null for a new one (its own parts do not count against what is left).
 * @throws BillingError `VALIDATION_INVOICE_PLAN_PART_DUPLICATE`, `_MISMATCH`, `_OVER`.
 */
export async function invoicePlanParts(
  queries: BillingQueries,
  clientId: string,
  matterId: string,
  invoiceId: string | null,
  requested: readonly InvoicePlanPart[] | undefined,
): Promise<PlannedPart[]> {
  let wanted = requested
  if (wanted === undefined) {
    if (!invoiceId) return []
    const lines = (await queries.linesOfInvoice(invoiceId)).filter((line) => visible(line) && line.time_entry_id)
    const planLines = await queries.planLinesOfEntries(lines.map((line) => line.time_entry_id!))
    wanted = planLines.map((planLine) => ({ planLineId: planLine.id, amount: round(num(lines.find((line) => line.time_entry_id === planLine.time_entry_id)?.total_amount)) }))
  }
  if (!wanted.length) return []
  const lineIds = wanted.map((part) => part.planLineId)
  if (new Set(lineIds).size !== lineIds.length) throw new BillingError('VALIDATION_INVOICE_PLAN_PART_DUPLICATE', 422, 'A plan line may be billed once on an invoice.')
  const planLines = await queries.planLinesByIds(lineIds)
  const lineById = new Map(planLines.map((line) => [line.id, line]))
  if (planLines.length !== lineIds.length || planLines.some((line) => line.client_id !== clientId)) {
    throw new BillingError('VALIDATION_INVOICE_PLAN_PART_MISMATCH', 422, 'A billing plan line on the invoice was not found for this client.')
  }
  if (planLines.some((line) => line.matter_id !== matterId)) throw new BillingError('VALIDATION_INVOICE_PLAN_PART_MISMATCH', 422, "Every billing plan line must belong to the invoice's matter.")
  const entries = new Map((await queries.timeEntriesByIds(planLines.map((line) => line.time_entry_id))).map((entry) => [entry.id, entry]))
  const billed = partsByEntry((await queries.billedPartsOfEntries([...entries.keys()])).filter((part) => part.invoice_id !== invoiceId))
  return wanted.map((part) => {
    const line = lineById.get(part.planLineId)!
    const entry = entries.get(line.time_entry_id)
    if (!entry) throw new BillingError('VALIDATION_INVOICE_PLAN_PART_MISMATCH', 422, 'The time entry of a billing plan line was not found.')
    const feeCents = cents(entryAmount(entry))
    const otherCents = cents(sumParts(billed.get(entry.id) ?? []))
    const amountCents = cents(part.amount)
    const leftCents = Math.max(0, feeCents - otherCents)
    if (amountCents <= 0 || amountCents > leftCents) {
      throw new BillingError('VALIDATION_INVOICE_PLAN_PART_OVER', 422, `"${line.label}" has ${(leftCents / 100).toFixed(2)} left to bill.`, { planLineId: line.id, remaining: (leftCents / 100).toFixed(2) })
    }
    return { line, entry, amount: amountCents / 100, fullyBilled: otherCents + amountCents >= feeCents }
  })
}

/** A whole amount checked and ready for the invoice's line items (migration 118). */
export interface PlannedAmount {
  plan: BillingPlanRow
  amount: number
  /** The plan's time entries, for marking them Billed when this amount finishes the plan. */
  entries: TimeEntryRow[]
  /** True when, with this invoice, the whole plan is billed. */
  completes: boolean
}

/**
 * Checks the whole-plan amounts of an invoice save, and that this invoice bills no plan past its fee (its parts and
 * its amount together). Left out on a save, the amounts the invoice has keep their values; left out on create, none.
 *
 * @param parts This invoice's checked plan parts (they count against what each plan has left).
 * @throws BillingError `VALIDATION_INVOICE_PLAN_AMOUNT_DUPLICATE`, `_MISMATCH`, `_OVER`.
 */
export async function invoicePlanAmounts(
  queries: BillingQueries,
  clientId: string,
  matterId: string,
  invoiceId: string | null,
  requested: readonly InvoicePlanAmount[] | undefined,
  parts: readonly PlannedPart[],
): Promise<PlannedAmount[]> {
  let wanted = requested
  if (wanted === undefined) {
    wanted = invoiceId
      ? (await queries.linesOfInvoice(invoiceId)).filter((line) => visible(line) && !line.time_entry_id && line.billing_plan_id).map((line) => ({ planId: line.billing_plan_id!, amount: round(num(line.total_amount)) }))
      : []
  }
  const planIds = [...new Set([...wanted.map((item) => item.planId), ...parts.map((part) => part.line.billing_plan_id)])]
  if (!planIds.length) return []
  if (new Set(wanted.map((item) => item.planId)).size !== wanted.length) throw new BillingError('VALIDATION_INVOICE_PLAN_AMOUNT_DUPLICATE', 422, 'A billing plan may be billed as a whole once on an invoice.')
  const plans = new Map<string, BillingPlanRow>()
  for (const planId of planIds) {
    const plan = await queries.planById(planId)
    if (!plan || plan.client_id !== clientId) throw new BillingError('VALIDATION_INVOICE_PLAN_AMOUNT_MISMATCH', 422, 'A billing plan on the invoice was not found for this client.')
    if (plan.matter_id !== matterId) throw new BillingError('VALIDATION_INVOICE_PLAN_AMOUNT_MISMATCH', 422, "Every billing plan on the invoice must belong to the invoice's matter.")
    plans.set(planId, plan)
  }
  const lines = await queries.linesOfPlans(planIds)
  const entries = await queries.timeEntriesByIds(lines.map((line) => line.time_entry_id))
  const otherParts = (await queries.billedPartsOfEntries(entries.map((entry) => entry.id))).filter((part) => part.invoice_id !== invoiceId)
  const otherWhole = (await queries.wholePartsOfPlans(planIds)).filter((part) => part.invoice_id !== invoiceId)
  const planOfEntry = new Map(lines.map((line) => [line.time_entry_id, line.billing_plan_id]))
  const rVal: PlannedAmount[] = []
  for (const planId of planIds) {
    const plan = plans.get(planId)!
    const own = entries.filter((entry) => planOfEntry.get(entry.id) === planId)
    const feeCents = own.reduce((sum, entry) => sum + cents(entryAmount(entry)), 0)
    const otherCents = cents(sumParts(otherParts.filter((part) => planOfEntry.get(part.time_entry_id) === planId))) + cents(sumParts(otherWhole.filter((part) => part.billing_plan_id === planId)))
    const leftCents = Math.max(0, feeCents - otherCents)
    const partsCents = parts.filter((part) => part.line.billing_plan_id === planId).reduce((sum, part) => sum + cents(part.amount), 0)
    const item = wanted.find((candidate) => candidate.planId === planId)
    const amountCents = item ? cents(item.amount) : 0
    if (item && amountCents <= 0) throw new BillingError('VALIDATION_INVOICE_PLAN_AMOUNT_OVER', 422, 'An amount toward a billing plan must be at least one cent.')
    if (amountCents + partsCents > leftCents) {
      throw new BillingError('VALIDATION_INVOICE_PLAN_AMOUNT_OVER', 422, `"${plan.title}" has ${(leftCents / 100).toFixed(2)} left to bill.`, { planId, remaining: (leftCents / 100).toFixed(2) })
    }
    if (item) rVal.push({ plan, amount: amountCents / 100, entries: own, completes: otherCents + partsCents + amountCents >= feeCents })
  }
  return rVal
}

// ----------------------------------------------------------------------------------------------------------
// Time entries on a plan

/**
 * Refuses a change to a time entry on a plan when the plan is locked, and a change that would take it off the plan's
 * terms (another matter, or no longer a flat fee) while it is not. Left out `change`: the entry is being deleted.
 *
 * @throws BillingError `VALIDATION_PLAN_ENTRY_LOCKED` (409), `VALIDATION_PLAN_ENTRY_CHANGE` (422).
 */
export async function guardPlanEntry(queries: BillingQueries, entry: TimeEntryRow, change?: { matterId: string; flatFee: boolean }): Promise<void> {
  const [onPlan] = await queries.planLinesOfEntries([entry.id])
  if (!onPlan) return
  if (!change) throw new BillingError('VALIDATION_PLAN_ENTRY_LOCKED', 409, 'This flat fee is on a billing plan. Take it off the plan first.')
  if (await planIsLocked(queries, onPlan.billing_plan_id)) throw new BillingError('VALIDATION_PLAN_ENTRY_LOCKED', 409, 'This flat fee is on a billing plan that has started billing; it can no longer change.')
  if (change.matterId !== entry.matter_id || !change.flatFee) throw new BillingError('VALIDATION_PLAN_ENTRY_CHANGE', 422, 'This entry is on a billing plan: it must stay a flat fee on the same matter. Take it off the plan first.')
}

async function planIsLocked(queries: BillingQueries, planId: string): Promise<boolean> {
  const lines = await queries.linesOfPlans([planId])
  if ((await queries.billedPartsOfEntries(lines.map((line) => line.time_entry_id))).length > 0) return true
  return (await queries.wholePartsOfPlans([planId])).length > 0
}

// ----------------------------------------------------------------------------------------------------------
// Plan writes

async function requireClientPlan(queries: BillingQueries, clientId: string, planId: string): Promise<BillingPlanRow> {
  const plan = await queries.planById(planId)
  if (!plan || plan.client_id !== clientId) throw new BillingError('VALIDATION_PLAN_NOT_FOUND', 404, 'No such billing plan for this client.')
  return plan
}

/**
 * Checks a plan save's lines. Entries already on this plan (`current`) may be billed; new ones must be on no invoice.
 *
 * @throws BillingError the `VALIDATION_PLAN_…` codes of the routes.
 */
async function checkPlanLines(queries: BillingQueries, body: BillingPlanBody, planId: string | null, current: ReadonlySet<string>): Promise<void> {
  const entryIds = body.lines.map((line) => line.timeEntryId)
  if (new Set(entryIds).size !== entryIds.length) throw new BillingError('VALIDATION_PLAN_ENTRY_DUPLICATE', 422, 'A time entry may be on the plan once.')
  const entries = await queries.timeEntriesByIds(entryIds)
  if (entries.length !== entryIds.length) throw new BillingError('VALIDATION_TIME_ENTRY_NOT_FOUND', 404, 'A time entry on the plan was not found.')
  for (const entry of entries) {
    if (entry.matter_id !== body.matterId) throw new BillingError('VALIDATION_PLAN_ENTRY_MATTER', 422, "Every entry on the plan must belong to the plan's matter.")
    if (!isFlatFee(entry)) throw new BillingError('VALIDATION_PLAN_ENTRY_NOT_FLAT_FEE', 422, `"${entry.description}" is not a flat fee.`)
    if (cents(entryAmount(entry)) <= 0) throw new BillingError('VALIDATION_PLAN_ENTRY_NO_FEE', 422, `"${entry.description}" has no amount.`)
  }
  const onPlans = await queries.planLinesOfEntries(entryIds)
  if (onPlans.some((line) => line.billing_plan_id !== planId)) throw new BillingError('VALIDATION_PLAN_ENTRY_ON_OTHER_PLAN', 409, 'A time entry is already on another billing plan.')
  const added = entries.filter((entry) => !current.has(entry.id))
  const billed = await queries.billedPartsOfEntries(added.map((entry) => entry.id))
  if (billed.length || added.some((entry) => entry.invoice_id || num(entry.is_billed) !== 0)) {
    throw new BillingError('VALIDATION_PLAN_ENTRY_ON_INVOICE', 409, 'A time entry on an invoice cannot join a billing plan. Take it off the invoice first.')
  }
}

/** Creates a plan with its lines. */
export async function createBillingPlan(queries: BillingQueries, clientId: string, body: BillingPlanBody, actor: Actor): Promise<string> {
  const client = await requireClient(queries, clientId)
  if (!(await matterBelongsToClient(queries, body.matterId, client))) throw new BillingError('VALIDATION_MATTER_NOT_ASSIGNED_TO_CLIENT', 422, "That matter is not one of this client's matters.")
  await checkPlanLines(queries, body, null, new Set())
  const now = new Date().toISOString()
  const id = newId('bpl')
  const audit = auditor(queries, actor, client.id)
  const lines = body.lines.map((line, index) => ({ id: newId('bpln'), planId: id, timeEntryId: line.timeEntryId, label: line.label, sortOrder: index, now }))
  await queries.run([
    // Plan invoices (migration 118): a new plan bills the invoice as a whole unless told otherwise (the requester's 3A).
    queries.insertPlan({ id, clientId: client.id, matterId: body.matterId, title: body.title, notes: body.notes?.trim() || null, allotment: body.allotment ?? 'whole', userId: actor.userId, now }),
    ...lines.map((line) => queries.insertPlanLine(line)),
    audit('CREATE', 'billing_plan', id, body.matterId, { title: body.title, allotment: body.allotment ?? 'whole', lines: lines.map((line) => ({ id: line.id, timeEntryId: line.timeEntryId, label: line.label })) }),
  ])
  return id
}

/**
 * Saves a plan whole. A locked plan keeps its matter and its entries; its title, notes, labels and order may change.
 *
 * @throws BillingError `VALIDATION_PLAN_LOCKED` (409) and the line checks.
 */
export async function updateBillingPlan(queries: BillingQueries, clientId: string, planId: string, body: BillingPlanBody, actor: Actor): Promise<void> {
  const client = await requireClient(queries, clientId)
  const plan = await requireClientPlan(queries, client.id, planId)
  if (!(await matterBelongsToClient(queries, body.matterId, client))) throw new BillingError('VALIDATION_MATTER_NOT_ASSIGNED_TO_CLIENT', 422, "That matter is not one of this client's matters.")
  const existing: BillingPlanLineRow[] = await queries.linesOfPlans([plan.id])
  const current = new Set(existing.map((line) => line.time_entry_id))
  const wanted = new Set(body.lines.map((line) => line.timeEntryId))
  if (await planIsLocked(queries, plan.id)) {
    const same = current.size === wanted.size && [...current].every((entryId) => wanted.has(entryId))
    if (!same || body.matterId !== plan.matter_id) throw new BillingError('VALIDATION_PLAN_LOCKED', 409, 'This plan has started billing: its matter and its entries can no longer change. Labels, order, title and notes can.')
  }
  await checkPlanLines(queries, body, plan.id, current)
  const now = new Date().toISOString()
  const removed = existing.filter((line) => !wanted.has(line.time_entry_id)).map((line) => line.id)
  const statements: D1PreparedStatement[] = [
    ...(removed.length ? [queries.deletePlanLines(removed)] : []),
    queries.updatePlan(plan.id, { matterId: body.matterId, title: body.title, notes: body.notes === undefined ? plan.notes : body.notes.trim() || null, allotment: body.allotment ?? planAllotment(plan), userId: actor.userId, now }),
  ]
  body.lines.forEach((line, index) => {
    const saved = existing.find((row) => row.time_entry_id === line.timeEntryId)
    statements.push(saved ? queries.updatePlanLine(saved.id, { label: line.label, sortOrder: index, now }) : queries.insertPlanLine({ id: newId('bpln'), planId: plan.id, timeEntryId: line.timeEntryId, label: line.label, sortOrder: index, now }))
  })
  statements.push(auditor(queries, actor, client.id)('UPDATE', 'billing_plan', plan.id, body.matterId, { title: body.title, allotment: body.allotment ?? planAllotment(plan), removedLines: removed, lines: body.lines }))
  await queries.run(statements)
}

/** Removes a plan that has billed nothing; its entries become ordinary flat fees again. */
export async function deleteBillingPlan(queries: BillingQueries, clientId: string, planId: string, actor: Actor): Promise<void> {
  const client = await requireClient(queries, clientId)
  const plan = await requireClientPlan(queries, client.id, planId)
  if (await planIsLocked(queries, plan.id)) throw new BillingError('VALIDATION_PLAN_LOCKED', 409, 'This plan has started billing and cannot be removed. Void its invoices first.')
  const lines = await queries.linesOfPlans([plan.id])
  await queries.run([
    ...(lines.length ? [queries.deletePlanLines(lines.map((line) => line.id))] : []),
    // Lines of void invoices (and hidden lines) may still name the plan (migration 118): let go of it first.
    queries.releasePlanFromInvoiceLines(plan.id),
    queries.deletePlan(plan.id),
    auditor(queries, actor, client.id)('DELETE', 'billing_plan', plan.id, plan.matter_id, { title: plan.title, entries: lines.map((line) => line.time_entry_id) }),
  ])
}
