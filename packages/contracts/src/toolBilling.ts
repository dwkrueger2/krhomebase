// file: packages/contracts/src/toolBilling.ts
/**
 * Time entries written by outside tools (`billing:write`; the requester, Dec 3, 2026).
 *
 * A tool saves entries one at a time with the same route a person's save uses
 * (`POST /v1/billing/clients/{clientId}/time-entries`). What is added for a tool:
 *  - **Tracking.** Every entry carries a batch key (one injection), an entry key (one entry in it), its row number and
 *    the name and SHA-256 of the file it came from. The file itself is never sent or kept. KR Homebase works the
 *    entry's id out from the tool, the batch key and the entry key, so sending the same entry again (after a lost
 *    reply, for example) answers the entry already saved instead of making a second one.
 *  - **Validation.** `toolTimeEntryProblem` below: stricter than a person's save, shared by the API and the sandbox.
 *  - **Own deletes.** A tool may delete only entries it saved, and only while they are not on an invoice.
 *  - **History.** A tool reads its own batches (`GET /v1/billing/time-entry-batches`).
 *  - **Flat Fee Work** (docs/26 stage A4, API patch 145): an entry names the flat fee that includes it with
 *    `includedInRef`, the fee's BCID or the entry key of a flat fee saved earlier in the same batch (a tool does not know
 *    ids before saving, so it saves a batch's fees before the work under them). Never `includedIn` (an id).
 *  - **Expenses** (docs/26 stages A5 and A6, API patch 146): kind Expense Recovery, quantity in `hours` and unit cost
 *    in `rate`; billed, its amount is quantity x unit cost; with `includedInRef` it is included in the fee at 0.00.
 *  - **No Charge and Pro Bono** (API patch 150; the requester, Dec 23, 2026): a Time entry with `noChargeReason` keeps
 *    its real hours and rate, is always 0.00 and may go on an invoice, so it takes any of a tool's statuses.
 * A tool can never set an entry to Billed, change an entry, or touch invoices, payments or trust.
 *
 * Where it is kept (columns that already existed): `import_batch` (one row a batch) and `time_entry.source_system`,
 * `source_record_id`, `import_batch_id` and `source_row_number`.
 */

import { z } from 'zod'
import { BillingEntryKind, BillingStatus, NoChargeReason, TimeEntryBody, type TimeEntryBody as TimeEntryBodyType } from './billing.ts'

/** Most entries one batch may hold. */
export const TOOL_BATCH_MAX_ENTRIES = 500

/** The billing statuses a tool may give an entry. `Billed` is set only by putting an entry on an invoice. */
export const TOOL_ENTRY_STATUSES = ['Delay Bill', 'Bill Next Invoice', 'Not Billable'] as const
/** The billing statuses a tool may give a Time entry of 0 hours and 0.00 (a no-charge call or text). */
export const TOOL_ZERO_HOUR_STATUSES = ['Delay Bill', 'Not Billable'] as const

export const ToolTimeEntryTracking = z
  .object({
    batchKey: z
      .string()
      .regex(/^[A-Za-z0-9_-]{16,64}$/, 'Use 16 to 64 letters, digits, - or _ (a UUID works).')
      .describe("The tool's own key for this batch (one injection), the same for every entry in it. Make a new one, such as a UUID, for each injection."),
    entryKey: z
      .string()
      .regex(/^[A-Za-z0-9_-]{1,64}$/, 'Use 1 to 64 letters, digits, - or _.')
      .describe("The tool's own key for this entry, different for every entry of the batch. Sending the same batch key and entry key again answers the entry already saved."),
    rowNumber: z.number().int().min(1).max(TOOL_BATCH_MAX_ENTRIES).describe('Which entry of the file this is, from 1.'),
    rowCount: z.number().int().min(1).max(TOOL_BATCH_MAX_ENTRIES).describe('How many entries the file holds.'),
    fileName: z.string().trim().min(1).max(200).describe('Name of the file the entries came from, for the history. The file itself is never sent.'),
    fileSha256: z.string().regex(/^[a-f0-9]{64}$/, 'A SHA-256 in lowercase hexadecimal.').describe('SHA-256 of the file, so the same file can be recognized if it is used again.'),
  })
  .strict()
export type ToolTimeEntryTracking = z.infer<typeof ToolTimeEntryTracking>

/**
 * The flat fee a tool's Flat Fee Work goes under (docs/26 stage A4): exactly one of the two. Checked by
 * `toolTimeEntryProblem` (one of them) and by KR Homebase (the fee exists, is a flat fee and is on the same matter).
 */
export const ToolIncludedInRef = z
  .object({
    bcid: z
      .string()
      .regex(/^[A-Z0-9]{7}$/, 'A BCID is seven capital letters and digits.')
      .optional()
      .describe("The Billing Code ID of a flat fee already saved on the same matter (Billing shows it; a batch's own fee answers it when saved)."),
    entryKey: z
      .string()
      .regex(/^[A-Za-z0-9_-]{1,64}$/, 'Use 1 to 64 letters, digits, - or _.')
      .optional()
      .describe('The entry key of a flat fee in the same batch, saved before this entry. Not this entry\'s own key.'),
  })
  .strict()
export type ToolIncludedInRef = z.infer<typeof ToolIncludedInRef>

/** The body of a new time entry: a person's fields, and for an outside tool the tracking. */
export const TimeEntryCreateBody = TimeEntryBody.extend({
  tracking: ToolTimeEntryTracking.optional().describe('Outside tools only, and required for them. Left out by people.'),
  includedInRef: ToolIncludedInRef.optional().describe(
    "Outside tools only (docs/26 stages A4 and A6): includes this entry in the flat fee named here (one of bcid or entryKey): kind Time makes it Flat Fee Work, kind Expense Recovery an expense the fee covers. Needs hours (an expense's quantity) above 0, amount 0.00 and Not Billable; the rate (an expense's unit cost) is kept as its value, and a Time entry's rate of 0 is filled with the staff member's standard rate. Left out: an ordinary entry. People send includedIn instead.",
  ),
})
export type TimeEntryCreateBody = z.infer<typeof TimeEntryCreateBody>

export const TimeEntryCreateData = z.object({
  id: z.string().describe('Id of the entry. A tool deletes it with this id.'),
  bcid: z.string().nullable().describe('Seven-character Billing Code ID shown in Billing.'),
  created: z.boolean().describe('True when this call saved the entry; false when the same tool had saved it before (same batch key and entry key), and nothing was written.'),
  batchId: z.string().nullable().describe("The batch the entry belongs to (an outside tool's entry); null for a person's."),
})
export type TimeEntryCreateData = z.infer<typeof TimeEntryCreateData>

/** Where the first problem of a tool's entry is. */
export interface ToolTimeEntryProblem {
  field: 'tracking' | 'date' | 'description' | 'activityCategory' | 'staffId' | 'hours' | 'rate' | 'amount' | 'billingStatus' | 'includedIn' | 'includedInRef' | 'kind' | 'noChargeReason'
  message: string
}

const cents = (value: number) => Math.round(value * 100)
const twoDecimals = (value: number) => Math.abs(value * 100 - cents(value)) < 1e-6

/** True when the text is a day that exists, written `MM/DD/YYYY` or `YYYY-MM-DD`. */
export function isRealDate(text: string): boolean {
  const us = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text)
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text)
  const parts = us ? [us[3], us[1], us[2]] : iso ? [iso[1], iso[2], iso[3]] : null
  if (!parts) return false
  const [year, month, day] = parts.map(Number) as [number, number, number]
  const date = new Date(Date.UTC(year, month - 1, day))
  return year >= 2000 && year <= 2100 && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
}

/**
 * The first reason an outside tool's entry is refused, or null when it is fine. Pure: no database. The API adds the
 * checks that need one (the client, the matter, the staff member, the batch).
 *
 * @param body - The entry, already checked against `TimeEntryCreateBody`.
 * @returns The field and a plain sentence.
 */
export function toolTimeEntryProblem(body: TimeEntryBodyType & { tracking?: ToolTimeEntryTracking; includedInRef?: ToolIncludedInRef }): ToolTimeEntryProblem | null {
  const { tracking, includedInRef } = body
  if (!tracking) return { field: 'tracking', message: 'An outside tool must send the tracking of each entry.' }
  if (tracking.rowNumber > tracking.rowCount) return { field: 'tracking', message: 'The row number is past the number of entries in the file.' }
  // Flat Fee Work (docs/26 stage A4): a tool names its fee with includedInRef, never by id.
  if (body.includedIn !== undefined) return { field: 'includedIn', message: 'An outside tool names the flat fee with includedInRef (its BCID, or the entry key of a fee in the same batch), never with includedIn.' }
  if (!(TOOL_ENTRY_STATUSES as readonly string[]).includes(body.billingStatus)) return { field: 'billingStatus', message: `A tool may use only: ${TOOL_ENTRY_STATUSES.join(', ')}.` }
  if (!isRealDate(body.date)) return { field: 'date', message: 'The date is not a real day.' }
  if (!body.description.trim()) return { field: 'description', message: 'Write what the entry is for.' }
  if (!body.activityCategory?.trim()) return { field: 'activityCategory', message: 'Name the activity category.' }
  if (!body.staffId?.trim()) return { field: 'staffId', message: 'Name the staff member who did the work.' }
  if (!twoDecimals(body.hours) || body.hours > 24) return { field: 'hours', message: 'Hours are 24 or less, with at most two decimals.' }
  if (!twoDecimals(body.rate) || body.rate > 10_000) return { field: 'rate', message: 'The rate is 10,000 or less, with at most two decimals.' }
  if (!twoDecimals(body.amount) || body.amount > 1_000_000) return { field: 'amount', message: 'The amount is 1,000,000 or less, with at most two decimals.' }
  // Expense Recovery (docs/26 stage A6; the requester, Dec 23, 2026): quantity in hours, unit cost in rate, never
  // tracked time; billed it is quantity x unit cost, included in a flat fee (below) it is 0.00 and its cost is kept.
  const expense = body.kind === 'Expense Recovery'
  if (expense) {
    if (body.internalTimeTracked) return { field: 'kind', message: 'An expense has no tracked time.' }
    if (!(body.hours > 0)) return { field: 'hours', message: 'An expense needs a quantity above zero (in hours).' }
    if (!(body.rate > 0)) return { field: 'rate', message: 'An expense needs its unit cost (in rate).' }
  }
  // No Charge and Pro Bono (API patch 150): real hours and rate at 0.00, in any status a tool may give, on no fee.
  if (body.noChargeReason) {
    const reason = body.noChargeReason
    if (body.kind !== 'Time') return { field: 'noChargeReason', message: `Only a Time entry can be ${reason}.` }
    if (includedInRef) return { field: 'noChargeReason', message: `An entry is either included in a flat fee or ${reason}, not both.` }
    if (!(body.hours > 0)) return { field: 'hours', message: `A ${reason} entry needs the hours worked.` }
    if (cents(body.amount) !== 0) return { field: 'amount', message: `A ${reason} entry has an amount of 0.00.` }
    return null
  }
  if (includedInRef) {
    if (!includedInRef.bcid === !includedInRef.entryKey) return { field: 'includedInRef', message: 'Name the flat fee with one of bcid or entryKey.' }
    if (includedInRef.entryKey === tracking.entryKey) return { field: 'includedInRef', message: 'An entry cannot be included in itself: name the flat fee\'s own entry key.' }
    if (body.kind === 'Flat Fee Service') return { field: 'kind', message: 'Only a Time entry (Flat Fee Work) or an Expense Recovery is included in a flat fee.' }
    if (!(body.hours > 0)) return { field: 'hours', message: 'Flat Fee Work needs its hours.' }
    if (cents(body.amount) !== 0) return { field: 'amount', message: 'An entry included in its fee has an amount of 0.00.' }
    if (body.billingStatus !== 'Not Billable') return { field: 'billingStatus', message: 'An entry included in its fee is Not Billable: its fee is billed, not the entry.' }
    return null
  }
  if (expense) {
    if (Math.abs(cents(body.amount) - cents(body.hours * body.rate)) > 1) return { field: 'amount', message: 'An expense\'s amount must be quantity times unit cost.' }
    return null
  }
  if (body.kind === 'Time') {
    // No-charge calls and texts are kept at 0.0 hours and 0.00 (the requester, Dec 3, 2026): as Delay Bill, which waits
    // for the client's invoice at $0.00, or as Not Billable, a record only.
    if (body.hours <= 0 && !(TOOL_ZERO_HOUR_STATUSES as readonly string[]).includes(body.billingStatus)) return { field: 'hours', message: `A time entry needs hours above zero, unless it is ${TOOL_ZERO_HOUR_STATUSES.join(' or ')}.` }
    if (Math.abs(cents(body.amount) - cents(body.hours * body.rate)) > 1) return { field: 'amount', message: 'The amount must be hours times rate.' }
  } else if (body.hours > 0 && !body.internalTimeTracked) {
    return { field: 'hours', message: 'A flat fee has hours only when internal time is tracked.' }
  }
  return null
}

// ----------------------------------------------------------------------------------------------------------
// History: a tool reads its own batches

export const ToolEntryBatchParams = z.object({ batchId: z.string().regex(/^ibt_[a-f0-9]{32}$/, 'A batch id starts with ibt_.').describe('The batch (`ibt_...`), as the save or the list answered it.') })
export type ToolEntryBatchParams = z.infer<typeof ToolEntryBatchParams>

export const ToolEntryBatchQuery = z.object({
  clientId: z.string().trim().min(1).max(120).optional().describe("Only this client's batches."),
  fileSha256: z.string().regex(/^[a-f0-9]{64}$/).optional().describe('Only batches of this file, to see whether it was used before.'),
})
export type ToolEntryBatchQuery = z.infer<typeof ToolEntryBatchQuery>

/** Most batches one list answers (newest first). */
export const TOOL_BATCH_LIST_MAX = 100

export const ToolEntryBatch = z.object({
  id: z.string().describe('The batch.'),
  batchKey: z.string().describe("The tool's own key, to continue the batch: entries already saved are answered, not saved twice."),
  clientId: z.string().describe('The client account.'),
  clientNumber: z.string().describe('Its client number.'),
  clientName: z.string().describe('Its name.'),
  fileName: z.string().describe('Name of the file the entries came from.'),
  fileSha256: z.string().describe('SHA-256 of that file.'),
  rowCount: z.number().int().describe('How many entries the file holds.'),
  savedCount: z.number().int().describe('How many entries were saved from it, deleted ones included.'),
  remainingCount: z.number().int().describe('How many of them still exist.'),
  deletedCount: z.number().int().describe('How many of them were deleted since, here or in Billing.'),
  onInvoiceCount: z.number().int().describe('How many of the remaining ones are on an invoice and can no longer be deleted.'),
  createdBy: z.string().describe('Who started it.'),
  createdAt: z.string().describe('When its first entry was saved (ISO time).'),
})
export type ToolEntryBatch = z.infer<typeof ToolEntryBatch>

export const ToolEntryBatchListData = z.object({
  batches: z.array(ToolEntryBatch).describe(`This tool's batches, newest first, at most ${TOOL_BATCH_LIST_MAX}.`),
  hasMore: z.boolean().describe('True when older batches exist.'),
})
export type ToolEntryBatchListData = z.infer<typeof ToolEntryBatchListData>

export const ToolBatchEntry = z.object({
  id: z.string().describe('Id of the entry.'),
  bcid: z.string().nullable().describe('Seven-character Billing Code ID.'),
  entryKey: z.string().describe("The tool's key for it."),
  rowNumber: z.number().int().describe('Its place in the file.'),
  matterNumber: z.string().describe('Matter it is on now.'),
  date: z.string().describe('Date of the work, `MM/DD/YYYY`.'),
  description: z.string().describe('What it is for.'),
  activityCategory: z.string().describe('Activity category.'),
  kind: BillingEntryKind.describe('Time, Flat Fee Service or Expense Recovery (stage A6: a tool may save an expense, quantity in hours and unit cost in rate).'),
  hours: z.number().describe('Hours.'),
  rate: z.number().describe('Rate.'),
  amount: z.number().describe('Amount.'),
  noChargeReason: NoChargeReason.nullable()
    .optional()
    .describe('Why it bills nothing: "No Charge" or "Pro Bono" (API patch 150). Null or left out: an ordinary entry, or one included in a flat fee.'),
  billingStatus: BillingStatus.describe('Billing status now.'),
  staff: z.string().describe('Staff member (`CODE - Name`).'),
  onInvoice: z.boolean().describe('True when it is on an invoice: it can no longer be deleted.'),
  changed: z.boolean().describe('True when it was changed in Billing after it was saved.'),
})
export type ToolBatchEntry = z.infer<typeof ToolBatchEntry>

export const ToolEntryBatchData = z.object({
  batch: ToolEntryBatch.describe('The batch.'),
  entries: z.array(ToolBatchEntry).describe('Its entries that still exist, in file order.'),
})
export type ToolEntryBatchData = z.infer<typeof ToolEntryBatchData>
