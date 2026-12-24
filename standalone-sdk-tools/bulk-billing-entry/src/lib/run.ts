// file: src/lib/run.ts
/**
 * Saves the chosen entries one at a time and keeps track of each. Every entry is sent with the batch key and its own
 * key, so sending it again (after a lost answer, or with Retry) can never save it twice: KR Homebase answers the entry
 * already saved.
 *
 * Flat Fee Work (tool patch 10) is sent as a Time entry with `includedInRef`: the entry key of its fee in this batch, or
 * the fee's BCID. The flat fees go first, so a fee is saved before the work under it. An Expense Recovery (tool patch 11)
 * is sent as it is; one a flat fee covers carries `includedInRef` too and is saved after the fees, as work is.
 * No Charge and Pro Bono (tool patch 14) are sent as a Time entry with `noChargeReason`, their real hours and 0.00.
 */
import type { ToolHost } from '@krhomebase/tool-sdk/frame'
import { isNoChargeKind } from './format.ts'
import { refusalWords, type ReadyEntry, type SavedEntry } from './homebase.ts'

export type RowState = 'waiting' | 'saving' | 'saved' | 'already_saved' | 'failed' | 'deleted'

export interface RowResult {
  state: RowState
  /** Why it failed, in plain words. */
  message?: string
  entryId?: string
  bcid?: string | null
  attempts: number
}

export interface BatchFacts {
  batchKey: string
  clientId: string
  fileName: string
  fileSha256: string
  rowCount: number
}

export const entryKeyOf = (row: number): string => `row-${row}`

/** The entries in the order they are saved: everything not under a fee first, then what is (Flat Fee Work, covered expenses), each group in file order. */
export function saveOrder<T extends { kind: string; includedIn?: unknown }>(entries: readonly T[]): T[] {
  const under = (entry: T) => entry.kind === 'Flat Fee Work' || Boolean(entry.includedIn)
  return [...entries.filter((entry) => !under(entry)), ...entries.filter(under)]
}

/** Refusals worth another try: nobody has to change anything first. */
const RETRY_CODES = new Set(['BRIDGE_TIMEOUT', 'BILLING_UNAVAILABLE', 'RATE_LIMITED', 'BAD_REPLY', 'SESSION_VALIDATION_UNAVAILABLE'])
/** Refusals that would meet every other entry too: the run stops. */
const STOP_CODES = new Set(['UNAUTHENTICATED', 'FORBIDDEN', 'TOOL_FORBIDDEN', 'MAINTENANCE_IN_PROGRESS', 'MAINTENANCE_LOCKED', 'BRIDGE_CLOSED', 'VALIDATION_TOOL_BATCH_MISMATCH', 'VALIDATION_CLIENT_NOT_FOUND'])
const WAITS_MS = [1000, 3000]
const pause = (ms: number) => new Promise((done) => setTimeout(done, ms))

/**
 * Runs the entries in order.
 *
 * @param host - The KR Homebase connection.
 * @param batch - The batch they belong to.
 * @param entries - The entries to save.
 * @param onRow - Told about every change of an entry's state.
 * @param isStopped - Asked before each entry; true ends the run after the one being saved.
 * @returns A sentence when the run stopped early; otherwise null.
 */
export async function saveEntries(host: ToolHost, batch: BatchFacts, entries: readonly ReadyEntry[], onRow: (row: number, result: RowResult) => void, isStopped: () => boolean): Promise<string | null> {
  for (const entry of saveOrder(entries)) {
    if (isStopped()) return 'Stopped. Entries not sent yet are still waiting; press Save to go on.'
    let attempts = 0
    for (;;) {
      attempts += 1
      onRow(entry.row, { state: 'saving', attempts })
      const reply = await host.api.post<SavedEntry>(`/v1/billing/clients/${encodeURIComponent(batch.clientId)}/time-entries`, {
        matterId: entry.matterId,
        date: entry.date,
        description: entry.description,
        activityCategory: entry.activityCategory,
        kind: entry.kind === 'Flat Fee Work' || isNoChargeKind(entry.kind) ? 'Time' : entry.kind,
        ...(isNoChargeKind(entry.kind) ? { noChargeReason: entry.kind } : {}),
        hours: entry.hours,
        rate: entry.rate,
        amount: entry.amount,
        billingStatus: entry.billingStatus,
        staffId: entry.staffId,
        ...(entry.internalTimeTracked ? { internalTimeTracked: true } : {}),
        ...(entry.includedIn ? { includedInRef: 'row' in entry.includedIn ? { entryKey: entryKeyOf(entry.includedIn.row) } : { bcid: entry.includedIn.bcid } } : {}),
        tracking: { batchKey: batch.batchKey, entryKey: entryKeyOf(entry.row), rowNumber: entry.row, rowCount: batch.rowCount, fileName: batch.fileName, fileSha256: batch.fileSha256 },
      })
      if (reply.ok) {
        onRow(entry.row, { state: reply.data.created ? 'saved' : 'already_saved', entryId: reply.data.id, bcid: reply.data.bcid, attempts })
        break
      }
      const retry = RETRY_CODES.has(reply.error.code) || (reply.status >= 500 && !STOP_CODES.has(reply.error.code))
      const wait = WAITS_MS[attempts - 1]
      if (retry && wait !== undefined && !isStopped()) {
        await pause(wait)
        continue
      }
      onRow(entry.row, { state: 'failed', message: refusalWords(reply), attempts })
      if (STOP_CODES.has(reply.error.code)) return `Stopped: ${refusalWords(reply)} The other entries were not sent.`
      break
    }
  }
  return null
}
