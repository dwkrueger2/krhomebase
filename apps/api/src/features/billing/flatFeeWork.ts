// file: apps/api/src/features/billing/flatFeeWork.ts
/**
 * Move under a fee (docs/26_Flat_Fee_Work_Plan.md, stage A3; the requester, Dec 21, 2026): entries recorded the interim
 * way (section 3 of the plan: Time at rate 0, Not Billable, the fee named as "[Flat fee: ...]" at the start of the
 * description) become Flat Fee Work under one flat fee of the same matter, in one batch with one audit row each.
 *
 * Each entry is moved only when all of these hold (else nothing is moved, 422 `VALIDATION_MOVE_ENTRY_INVALID` with the
 * entry in `details.entryId`):
 *  - it is a Time entry (not a flat fee, not Expense Recovery) of the fee's matter, with hours above 0;
 *  - it is on no invoice (`invoice_id`, a visible line on an invoice that is not void) and not billed;
 *  - it is on no billing plan.
 * Flat Fee Work already under another fee of the matter may move too (it changes fee). Moving an entry under the fee it
 * is already under is refused, so a repeated press says so instead of writing twice.
 *
 * What changes on each entry: `included_in_entry_id` (the fee), `billing_mode` `no_charge`, Not Billable, amount 0.00,
 * the "[Flat fee: ...]" tag taken off the description (contracts `flatFeeTagOf`, so the client never reads it in Work
 * detail), and a rate of 0 filled with the staff member's default class rate (the work's value for the reports; the
 * firm's rate classes, `lk_kr_billing_rate_classes`). A rate already there is kept. The update itself is guarded
 * (`invoice_id IS NULL AND is_billed = 0`), so an invoice made in between leaves that entry as it was.
 *
 * A No Charge or Pro Bono entry (API patch 150) may be moved too: it becomes Flat Fee Work and loses its reason, because
 * an entry has either a fee or a reason. The audit row keeps the reason it had.
 *
 * `removeFromFee` (API patch 152; the requester, Dec 23, 2026) is the way back: Flat Fee Work becomes Time, No Charge or
 * Pro Bono, all entries or none, one `REMOVE_FROM_FEE` audit row each. As Time a rate of 0 stays 0, so no charge appears
 * that the person was not shown.
 */

import { flatFeeTagOf, type MoveUnderFeeBody, type MoveUnderFeeData, type RemoveFromFeeBody, type RemoveFromFeeData } from '@krhomebase/contracts'
import { auditor, BillingError, billingStatusForDatabase, matterBelongsToClient, NO_CHARGE_MODES, noChargeReasonOf, requireClient, standardRateOf, type Actor } from './rules.ts'
import type { BillingQueries, TimeEntryRow } from './queries.ts'

/** The refusal for one entry, naming it so the screen can point at it. */
function refuse(entry: Pick<TimeEntryRow, 'id' | 'bcid'>, message: string): BillingError {
  return new BillingError('VALIDATION_MOVE_ENTRY_INVALID', 422, `${entry.bcid ? `#${entry.bcid}: ` : ''}${message}`, { entryId: entry.id })
}

/**
 * Moves the entries under the fee. Reads first, refuses the whole move on the first entry that may not move, then
 * writes every entry and its audit row in one batch.
 *
 * @throws BillingError `VALIDATION_CLIENT_NOT_FOUND` (404), `VALIDATION_INCLUDED_FEE_NOT_FOUND` (422),
 *   `VALIDATION_MOVE_ENTRY_INVALID` (422).
 */
export async function moveUnderFee(queries: BillingQueries, clientId: string, body: MoveUnderFeeBody, actor: Actor): Promise<MoveUnderFeeData> {
  const client = await requireClient(queries, clientId)
  const fee = await queries.timeEntryById(body.feeId)
  if (!fee || !fee.billing_mode.startsWith('flat_fee') || fee.entry_kind === 'expense_recovery' || !(await matterBelongsToClient(queries, fee.matter_id, client))) {
    throw new BillingError('VALIDATION_INCLUDED_FEE_NOT_FOUND', 422, 'Choose a flat fee of this client.', { field: 'feeId' })
  }
  const wanted = [...new Set(body.entryIds)]
  // One read each (a trip to the database is costly after a quiet moment): the entries, their plan lines, their visible
  // lines on live invoices (an older save may have listed an entry without setting `invoice_id`), and the rate classes.
  const [entries, planLines, billedParts, ratesJson] = await Promise.all([
    queries.timeEntriesByIds(wanted),
    queries.planLinesOfEntries(wanted),
    queries.billedPartsOfEntries(wanted),
    queries.billingRates(),
  ])
  const byId = new Map(entries.map((entry) => [entry.id, entry]))
  const onPlan = new Set(planLines.map((line) => line.time_entry_id))
  const onInvoice = new Set(billedParts.map((part) => part.time_entry_id))
  for (const entryId of wanted) {
    const entry = byId.get(entryId)
    if (!entry) throw new BillingError('VALIDATION_MOVE_ENTRY_INVALID', 422, 'One of the entries no longer exists. Read the client again.', { entryId })
    if (entry.matter_id !== fee.matter_id) throw refuse(entry, "Only entries of the fee's own matter move under it.")
    if (entry.id === fee.id || entry.billing_mode.startsWith('flat_fee') || entry.entry_kind === 'expense_recovery') throw refuse(entry, 'Only time entries move under a fee.')
    if (!(Number(entry.hours) > 0)) throw refuse(entry, 'Flat Fee Work needs its hours. Give the entry its hours first.')
    if (entry.included_in_entry_id === fee.id) throw refuse(entry, 'This entry is already under this fee.')
    if (entry.invoice_id || Number(entry.is_billed) === 1 || entry.billing_status === 'billed' || onInvoice.has(entry.id)) throw refuse(entry, 'This entry is billed or on an invoice. Take it off the invoice first.')
    if (onPlan.has(entry.id)) throw refuse(entry, 'This entry is on a billing plan.')
  }

  const standardRate = (userId: string): number => standardRateOf(ratesJson, userId)
  const now = new Date().toISOString()
  const audit = auditor(queries, actor, client.id)
  let rateFilled = 0
  const statements = wanted.flatMap((entryId) => {
    const entry = byId.get(entryId)!
    const kept = Number(entry.rate) > 0
    const rate = kept ? Number(entry.rate) : standardRate(entry.user_id)
    if (!kept && rate > 0) rateFilled += 1
    const description = flatFeeTagOf(entry.description).rest.trim() || entry.description
    return [
      queries.moveUnderFee(entry.id, fee.id, rate, description, now),
      audit('MOVE_UNDER_FEE', 'time_entry', entry.id, entry.matter_id, { feeId: fee.id, previousFeeId: entry.included_in_entry_id ?? null, previousReason: noChargeReasonOf(entry), rate, rateFilled: !kept && rate > 0 }),
    ]
  })
  await queries.run(statements)
  return { feeId: fee.id, moved: wanted.length, rateFilled }
}

/**
 * Takes Flat Fee Work out of its fee. Reads first, refuses the whole change on the first entry that may not change, then
 * writes every entry and its audit row in one batch.
 *
 * @throws BillingError `VALIDATION_CLIENT_NOT_FOUND` (404), `VALIDATION_MOVE_ENTRY_INVALID` (422).
 */
export async function removeFromFee(queries: BillingQueries, clientId: string, body: RemoveFromFeeBody, actor: Actor): Promise<RemoveFromFeeData> {
  const client = await requireClient(queries, clientId)
  const wanted = [...new Set(body.entryIds)]
  const [entries, billedParts, ratesJson] = await Promise.all([queries.timeEntriesByIds(wanted), queries.billedPartsOfEntries(wanted), queries.billingRates()])
  const byId = new Map(entries.map((entry) => [entry.id, entry]))
  const onInvoice = new Set(billedParts.map((part) => part.time_entry_id))
  const matters = new Map<string, boolean>()
  for (const entryId of wanted) {
    const entry = byId.get(entryId)
    if (entry && !matters.has(entry.matter_id)) matters.set(entry.matter_id, Boolean(await matterBelongsToClient(queries, entry.matter_id, client)))
    // Another client's entry reads as missing: the answer says nothing about it.
    if (!entry || !matters.get(entry.matter_id)) throw new BillingError('VALIDATION_MOVE_ENTRY_INVALID', 422, 'One of the entries no longer exists. Read the client again.', { entryId })
    if (!entry.included_in_entry_id || entry.entry_kind === 'expense_recovery') throw refuse(entry, 'Only Flat Fee Work can be taken out of a flat fee.')
    if (entry.invoice_id || Number(entry.is_billed) === 1 || entry.billing_status === 'billed' || onInvoice.has(entry.id)) throw refuse(entry, 'This entry is billed or on an invoice. Take it off the invoice first.')
  }

  const reason = body.as === 'Time' ? null : body.as
  const now = new Date().toISOString()
  const audit = auditor(queries, actor, client.id)
  let cents = 0
  let rateFilled = 0
  const statements = wanted.flatMap((entryId) => {
    const entry = byId.get(entryId)!
    const saved = Number(entry.rate) || 0
    const rate = reason && saved <= 0 ? standardRateOf(ratesJson, entry.user_id) : saved
    if (rate !== saved) rateFilled += 1
    const entryCents = reason ? 0 : Math.round(Number(entry.hours) * rate * 100)
    cents += entryCents
    const values = { rate, amount: entryCents / 100, billingMode: reason ? NO_CHARGE_MODES[reason] : 'hourly_billable', billingStatus: billingStatusForDatabase(body.billingStatus), now }
    return [queries.removeFromFee(entry.id, values), audit('REMOVE_FROM_FEE', 'time_entry', entry.id, entry.matter_id, { previousFeeId: entry.included_in_entry_id, as: body.as, ...values })]
  })
  await queries.run(statements)
  return { removed: wanted.length, amount: cents / 100, rateFilled }
}
