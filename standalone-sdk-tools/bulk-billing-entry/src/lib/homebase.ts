// file: src/lib/homebase.ts
/**
 * The KR Homebase calls this tool makes, and the checks of a file against the client's record. Only what the tool uses
 * is typed, from the kit's API reference (`api-reference/openapi-tools.json`, kit 1.4.0).
 */
import type { ToolHost } from '@krhomebase/tool-sdk/frame'
import type { ApiReply } from '@krhomebase/tool-sdk/types'
import { cents, isNoChargeKind, type FileEntry, type Finding, type ParsedFile } from './format.ts'

export interface ClientRecord {
  client: { id: string; clientNumber: string; displayName: string }
  matters: { id: string; matterNumber: string; title: string }[]
  timeEntries: { id: string; date: string; matterNumber: string; description: string; hours: number; amount: number; billingStatus: string; staffId: string; kind?: string; bcid?: string | null; noChargeReason?: string | null }[]
  staffOptions: { id: string; label: string; staffCode: string | null; defaultRateClassId?: string | null }[]
  rateClasses?: { id: string; label: string; rate: number }[]
  viewer: { canWrite: boolean }
}

export interface Batch {
  id: string
  batchKey: string
  clientId: string
  clientNumber: string
  clientName: string
  fileName: string
  fileSha256: string
  rowCount: number
  savedCount: number
  remainingCount: number
  deletedCount: number
  onInvoiceCount: number
  createdBy: string
  createdAt: string
}

export interface BatchEntry {
  id: string
  bcid: string | null
  entryKey: string
  rowNumber: number
  matterNumber: string
  date: string
  description: string
  activityCategory: string
  kind: string
  hours: number
  rate: number
  amount: number
  /** "No Charge" or "Pro Bono"; null or missing for any other entry (tool patch 14). */
  noChargeReason?: string | null
  billingStatus: string
  staff: string
  onInvoice: boolean
  changed: boolean
}

export interface SavedEntry {
  id: string
  bcid: string | null
  created: boolean
  batchId: string | null
}

/** An entry matched to the client's record: ready to save. */
export interface ReadyEntry extends FileEntry {
  matterId: string
  staffId: string
  staffLabel: string
  rate: number
  amount: number
}

/** An entry's billing status, with why it bills nothing: "Bill Next Invoice (Pro Bono)". */
export const statusWords = (entry: { billingStatus: string; noChargeReason?: string | null }): string => `${entry.billingStatus}${entry.noChargeReason ? ` (${entry.noChargeReason})` : ''}`

const path = (text: string) => encodeURIComponent(text)

/** A day as `YYYY-MM-DD`; KR Homebase writes `MM/DD/YYYY`, the sandbox's samples the other way. */
export function dayKey(text: string): string {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text)
  return match ? `${match[3]}-${match[1]}-${match[2]}` : text.slice(0, 10)
}

export async function findClient(host: ToolHost, clientNumber: string): Promise<ApiReply<{ clients: { id: string; clientNumber: string }[] }>> {
  return host.api.get(`/v1/clients?clientNumber=${path(clientNumber)}`)
}
export const readClient = (host: ToolHost, clientId: string) => host.api.get<ClientRecord>(`/v1/billing/clients/${path(clientId)}`)
export const listBatches = (host: ToolHost, fileSha256?: string) => host.api.get<{ batches: Batch[]; hasMore: boolean }>(`/v1/billing/time-entry-batches${fileSha256 ? `?fileSha256=${fileSha256}` : ''}`)
export const readBatch = (host: ToolHost, batchId: string) => host.api.get<{ batch: Batch; entries: BatchEntry[] }>(`/v1/billing/time-entry-batches/${path(batchId)}`)
export const deleteEntry = (host: ToolHost, clientId: string, entryId: string) => host.api.delete<{ id: string }>(`/v1/billing/clients/${path(clientId)}/time-entries/${path(entryId)}`)

/** The address of a client's Time & Fees, to open in a new tab. */
export const timeAndFeesAddress = (host: ToolHost, clientId: string) => `${host.hostOrigin}/?section=billing:${path(clientId)}&billingTab=time-fees`

/** A refusal in plain words. */
export function refusalWords(reply: Extract<ApiReply<unknown>, { ok: false }>): string {
  const { code, message } = reply.error
  const field = (reply.error.details as { field?: unknown } | undefined)?.field
  const words: Record<string, string> = {
    BRIDGE_TIMEOUT: 'KR Homebase did not answer in time.',
    BRIDGE_CLOSED: 'Not connected to KR Homebase.',
    UNAUTHENTICATED: 'You are signed out of KR Homebase. Sign in again, then retry.',
    FORBIDDEN: 'Your role may not do this in Billing.',
    MAINTENANCE_IN_PROGRESS: 'KR Homebase is being updated. Retry in a few minutes.',
    MAINTENANCE_LOCKED: 'KR Homebase is locked for an import. Retry later.',
    VALIDATION_BILLED_TIME_ENTRY_LOCKED: 'It is on an invoice, so it cannot be deleted.',
    VALIDATION_TIME_ENTRY_NOT_FOUND: 'It is not there any more.',
  }
  return `${words[code] ?? message ?? code}${typeof field === 'string' ? ` (${field})` : ''} [${code}]`
}

/** Finds the client by number and reads its record; a plain sentence when that fails. */
export async function loadClient(host: ToolHost, clientNumber: string): Promise<{ ok: true; record: ClientRecord } | { ok: false; message: string }> {
  const found = await findClient(host, clientNumber)
  if (!found.ok) return { ok: false, message: refusalWords(found) }
  const client = found.data.clients[0]
  if (!client) return { ok: false, message: `There is no client with number ${clientNumber}.` }
  if (found.data.clients.length > 1) return { ok: false, message: `More than one client answers to number ${clientNumber}.` }
  const record = await readClient(host, client.id)
  return record.ok ? { ok: true, record: record.data } : { ok: false, message: refusalWords(record) }
}

/**
 * Matches a file's entries to the client's record: the matter, the staff member, the rate and the amount. Adds
 * findings, among them entries that look like ones already in Billing.
 */
export function matchToClient(file: ParsedFile, record: ClientRecord): { ready: (ReadyEntry | null)[]; findings: Finding[] } {
  const findings: Finding[] = []
  const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()
  if (file.clientName && !same(file.clientName, record.client.displayName)) {
    findings.push({ level: 'warning', row: 0, field: 'client', message: `The file says "${file.clientName}". Client ${record.client.clientNumber} is "${record.client.displayName}". Check that this is the right client.` })
  }
  // Entries of 0.00 (no charge, pro bono, Flat Fee Work, covered expenses) are often short and alike on one day, so
  // their words count too.
  const sameKey = (date: string, matterNumber: string, staffId: string, hours: number, amount: number, description: string) =>
    [date, matterNumber, staffId, cents(hours), cents(amount), amount === 0 ? description.trim().toLowerCase() : ''].join('|')
  const already = new Set(record.timeEntries.map((entry) => sameKey(dayKey(entry.date), entry.matterNumber, entry.staffId, entry.hours, entry.amount, entry.description)))
  const ready = file.entries.map((entry): ReadyEntry | null => {
    if (!entry) return null
    let failed = false
    const error = (field: string, message: string) => {
      failed = true
      findings.push({ level: 'error', row: entry.row, field, message })
    }
    const matter = record.matters.find((item) => same(item.matterNumber, entry.matterNumber))
    if (!matter) error('matterNumber', `${entry.matterNumber} is not a matter of client ${record.client.clientNumber}. Its matters: ${record.matters.map((item) => item.matterNumber).join(', ') || 'none'}.`)
    const people = record.staffOptions.filter((item) => item.staffCode && same(item.staffCode, entry.staffCode))
    const person = people.length === 1 ? people[0]! : undefined
    if (!person) error('staffCode', people.length ? `More than one person has staff code ${entry.staffCode}.` : `No active person has staff code ${entry.staffCode}. Codes: ${record.staffOptions.map((item) => item.staffCode).filter(Boolean).join(', ')}.`)

    // Flat Fee Work (tool patch 10) or a covered expense (tool patch 11) naming a fee already in Billing: that BCID must be
    // a flat fee of the same matter.
    const named = entry.includedIn && 'bcid' in entry.includedIn ? entry.includedIn.bcid : null
    if (named && matter) {
      const fee = record.timeEntries.find((item) => (item.bcid ?? '').toUpperCase() === named)
      if (!fee) error('includedIn', `Client ${record.client.clientNumber} has no entry with BCID ${named}.`)
      else if (fee.kind !== undefined && fee.kind !== 'Flat Fee Service') error('includedIn', `BCID ${named} is not a flat fee.`)
      else if (!same(fee.matterNumber, matter.matterNumber)) error('includedIn', `BCID ${named} is on matter ${fee.matterNumber}; the entry must be on the fee's matter.`)
    }

    let rate = entry.rate
    // An entry of 0 hours needs no rate.
    if (rate === null && entry.kind === 'Time' && entry.hours === 0) rate = 0
    // Flat Fee Work, No Charge and Pro Bono keep a rate as their value; with none, the person's usual rate (KR Homebase
    // does the same).
    if (rate === null && (entry.kind === 'Flat Fee Work' || isNoChargeKind(entry.kind))) rate = record.rateClasses?.find((item) => person && item.id === person.defaultRateClassId)?.rate ?? 0
    if (rate === null && entry.kind === 'Time' && person) {
      const usual = record.rateClasses?.find((item) => item.id === person.defaultRateClassId)
      if (usual) {
        rate = usual.rate
        findings.push({ level: 'warning', row: entry.row, field: 'rate', message: `No rate in the file. Using ${person.label}'s usual rate: ${usual.label}, ${usual.rate.toFixed(2)}.` })
      } else error('rate', `No rate in the file, and ${person.label} has no usual rate.`)
    }
    // A rate the file gives that is neither the person's usual rate nor any firm rate class is likely a mistake, but
    // the notes may set it on purpose: a warning, not a refusal (tool patch 9, Dec 10, 2026).
    const classes = record.rateClasses ?? []
    if (entry.rate !== null && entry.kind === 'Time' && entry.hours > 0 && person && classes.length && !classes.some((item) => cents(item.rate) === cents(entry.rate!))) {
      const usual = classes.find((item) => item.id === person.defaultRateClassId)
      findings.push({ level: 'warning', row: entry.row, field: 'rate', message: `Rate ${entry.rate.toFixed(2)} matches no firm rate class. ${usual ? `${person.label}'s usual rate is ${usual.label}, ${usual.rate.toFixed(2)}.` : `${person.label} has no usual rate.`} Check that the notes set this rate.` })
    }
    const amount = entry.kind === 'Time' ? cents(entry.hours * (rate ?? 0)) / 100 : (entry.amount ?? 0)
    if (entry.kind === 'Time' && entry.amount !== null && Math.abs(cents(entry.amount) - cents(amount)) > 1) error('amount', `Must be hours times rate: ${amount.toFixed(2)}.`)
    if (failed || !matter || !person) return null
    if (already.has(sameKey(entry.date, matter.matterNumber, person.id, entry.hours, amount, entry.description))) {
      findings.push({ level: 'warning', row: entry.row, field: 'entry', message: 'Billing already has an entry with this date, matter, person, hours and amount.' })
    }
    return { ...entry, matterId: matter.id, staffId: person.id, staffLabel: person.label, rate: rate ?? 0, amount }
  })
  return { ready, findings }
}
