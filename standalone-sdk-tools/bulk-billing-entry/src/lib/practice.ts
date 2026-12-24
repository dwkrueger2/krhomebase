// file: src/lib/practice.ts
/**
 * Makes the sandbox remember. The tool sandbox itself answers every call but keeps nothing, so a batch saved there would
 * never show in History. This wraps the connection, for the sandbox only: each call still goes to the sandbox, and what
 * was saved or deleted is kept in this page's memory until it is closed or reloaded. Nothing is written to browser storage.
 */
import type { ToolHost } from '@krhomebase/tool-sdk/frame'
import type { ApiReply } from '@krhomebase/tool-sdk/types'
import type { Batch, BatchEntry, ClientRecord, SavedEntry } from './homebase.ts'

interface PracticeBatch {
  batch: Omit<Batch, 'savedCount' | 'remainingCount' | 'deletedCount'>
  saved: Set<string>
  entries: (BatchEntry & { staffId: string })[]
}

/** The part of the save request this file reads (`run.ts` writes it). */
interface SaveBody {
  matterId: string
  date: string
  description: string
  activityCategory: string
  kind: string
  hours: number
  rate: number
  amount: number
  noChargeReason?: string | null
  billingStatus: string
  staffId: string
  tracking: { batchKey: string; entryKey: string; rowNumber: number; rowCount: number; fileName: string; fileSha256: string }
}

/**
 * @param host - The connection to the tool sandbox.
 * @param userName - Shown as the person who saved.
 * @returns The same connection, with a memory.
 */
export function practiceHost(host: ToolHost, userName: string): ToolHost {
  const batches = new Map<string, PracticeBatch>()
  const records = new Map<string, ClientRecord>()

  const shown = ({ batch, saved, entries }: PracticeBatch): Batch => ({ ...batch, savedCount: saved.size, remainingCount: entries.length, deletedCount: saved.size - entries.length })

  async function get<T>(path: string): Promise<ApiReply<T>> {
    const url = new URL(path, 'https://sandbox.invalid')
    const own = /^\/v1\/billing\/time-entry-batches\/(.+)$/.exec(url.pathname)
    const kept = own ? batches.get(decodeURIComponent(own[1]!)) : undefined
    if (kept) return { ok: true, status: 200, requestId: 'practice', data: { batch: shown(kept), entries: kept.entries } as T }

    const reply = await host.api.get<T>(path)
    if (!reply.ok) return reply
    if (url.pathname === '/v1/billing/time-entry-batches') {
      const sha = url.searchParams.get('fileSha256')
      const data = reply.data as { batches: Batch[]; hasMore: boolean }
      const mine = [...batches.values()].filter((item) => !sha || item.batch.fileSha256 === sha).map(shown).reverse()
      return { ...reply, data: { ...data, batches: [...mine, ...data.batches] } as T }
    }
    const client = /^\/v1\/billing\/clients\/([^/]+)$/.exec(url.pathname)
    if (client) {
      const id = decodeURIComponent(client[1]!)
      const record = reply.data as ClientRecord
      records.set(id, record)
      const added = [...batches.values()].filter((item) => item.batch.clientId === id).flatMap((item) => item.entries)
      return { ...reply, data: { ...record, timeEntries: [...record.timeEntries, ...added] } as T }
    }
    return reply
  }

  async function post<T>(path: string, body?: unknown): Promise<ApiReply<T>> {
    const reply = await host.api.post<T>(path, body)
    const match = /^\/v1\/billing\/clients\/([^/]+)\/time-entries$/.exec(path)
    if (!reply.ok || !match) return reply
    const saved = reply.data as SavedEntry
    const entry = body as SaveBody
    const clientId = decodeURIComponent(match[1]!)
    const record = records.get(clientId)
    const id = saved.batchId ?? entry.tracking.batchKey
    const kept: PracticeBatch = batches.get(id) ?? {
      batch: {
        id,
        batchKey: entry.tracking.batchKey,
        clientId,
        clientNumber: record?.client.clientNumber ?? '',
        clientName: record?.client.displayName ?? '',
        fileName: entry.tracking.fileName,
        fileSha256: entry.tracking.fileSha256,
        rowCount: entry.tracking.rowCount,
        onInvoiceCount: 0,
        createdBy: userName,
        createdAt: new Date().toISOString(),
      },
      saved: new Set(),
      entries: [],
    }
    batches.set(id, kept)
    if (kept.entries.some((item) => item.id === saved.id)) return { ...reply, data: { ...saved, created: false } as T }
    kept.saved.add(saved.id)
    kept.entries.push({
      id: saved.id,
      bcid: saved.bcid,
      entryKey: entry.tracking.entryKey,
      rowNumber: entry.tracking.rowNumber,
      matterNumber: record?.matters.find((item) => item.id === entry.matterId)?.matterNumber ?? '',
      date: entry.date,
      description: entry.description,
      activityCategory: entry.activityCategory,
      kind: entry.kind,
      hours: entry.hours,
      rate: entry.rate,
      amount: entry.amount,
      noChargeReason: entry.noChargeReason ?? null,
      billingStatus: entry.billingStatus,
      staffId: entry.staffId,
      staff: record?.staffOptions.find((item) => item.id === entry.staffId)?.label ?? '',
      onInvoice: false,
      changed: false,
    })
    return reply
  }

  async function remove<T>(path: string): Promise<ApiReply<T>> {
    const reply = await host.api.delete<T>(path)
    const id = decodeURIComponent(path.slice(path.lastIndexOf('/') + 1))
    if (reply.ok) for (const kept of batches.values()) kept.entries = kept.entries.filter((item) => item.id !== id)
    return reply
  }

  return { ...host, api: { ...host.api, get, post, delete: remove } }
}
