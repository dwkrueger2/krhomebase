// file: src/lib/format.ts
/**
 * The JSON file this tool reads, and the checks that need nothing but the file. Everything here is pure: no network, no
 * page. The written description of the same format is `public/instructions/billing-instructions.md`; change both.
 *
 * Checks come in two kinds. An **error** keeps the entry out. A **warning** lets the person decide.
 */

export const FORMAT_NAME = 'krhomebase-bulk-billing'
export const FORMAT_VERSION = 1
/** The made-up client of the example file; outside the sandbox a file for it is refused. */
export const EXAMPLE_CLIENT_NAME = 'Casey Testperson'

/** KR Homebase accepts at most this many entries in one batch. */
export const MAX_ENTRIES = 500
export const MAX_FILE_BYTES = 2_000_000

export const ALLOWED_STATUSES = ['Delay Bill', 'Bill Next Invoice', 'Not Billable'] as const
/** The statuses a Time entry of 0 hours may have. */
export const ZERO_HOUR_STATUSES: readonly (typeof ALLOWED_STATUSES)[number][] = ['Delay Bill', 'Not Billable']
export type AllowedStatus = (typeof ALLOWED_STATUSES)[number]
export const KINDS = ['Time', 'Flat Fee Service'] as const
export type EntryKind = (typeof KINDS)[number]
/** KR Homebase's usual categories. Another one is allowed, with a warning. */
export const USUAL_CATEGORIES = ['Review', 'Drafting', 'Client communication', 'Accounting', 'Administration', 'General'] as const

export interface Finding {
  level: 'error' | 'warning'
  /** 1-based entry the finding is about; 0 for the file itself. */
  row: number
  field: string
  message: string
}

/** One entry as the file gives it, once its own checks passed. */
export interface FileEntry {
  row: number
  date: string
  matterNumber: string
  staffCode: string
  activityCategory: string
  description: string
  kind: EntryKind
  hours: number
  /** Null: use the staff member's usual rate from KR Homebase. Since tool patch 9 the GPT writes the rate; null stays for older files and no-charge entries. */
  rate: number | null
  /** Null: work it out from hours and rate (Time only). */
  amount: number | null
  internalTimeTracked: boolean
  billingStatus: AllowedStatus
}

export interface ParsedFile {
  clientNumber: string
  clientName: string
  /** One place for every entry in the file; null where the entry has an error. */
  entries: (FileEntry | null)[]
  findings: Finding[]
}

type Json = Record<string, unknown>
const isObject = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value)
export const cents = (value: number): number => Math.round(value * 100)
const twoDecimals = (value: number): boolean => Math.abs(value * 100 - cents(value)) < 1e-6

const TOP_KEYS = new Set(['format', 'formatVersion', 'client', 'entries', 'notes'])
const CLIENT_KEYS = new Set(['clientNumber', 'clientName'])
const ENTRY_KEYS = new Set(['row', 'date', 'matterNumber', 'staffCode', 'activityCategory', 'description', 'kind', 'hours', 'rate', 'amount', 'internalTimeTracked', 'billingStatus', 'source'])

/** True when the text is a day that exists, written `YYYY-MM-DD`. */
export function isRealDay(text: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text)
  if (!match) return false
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])]
  const date = new Date(Date.UTC(year, month - 1, day))
  return year >= 2000 && year <= 2100 && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
}

/** Today in this browser, `YYYY-MM-DD`. */
export function todayText(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

/**
 * Reads the text of a file.
 *
 * @param text - The file's text.
 * @param today - Today, `YYYY-MM-DD` (for the date warnings).
 * @returns The entries and every finding; or `fatal`, one sentence, when the file is not this format at all.
 */
export function parseFile(text: string, today: string): { ok: true; file: ParsedFile } | { ok: false; fatal: string } {
  let root: unknown
  try {
    root = JSON.parse(text.replace(/^﻿/, ''))
  } catch (error) {
    return { ok: false, fatal: `This is not valid JSON. ${error instanceof Error ? error.message : ''}`.trim() }
  }
  if (!isObject(root)) return { ok: false, fatal: 'The file must hold one JSON object.' }
  if (root.format !== FORMAT_NAME) return { ok: false, fatal: `"format" must be "${FORMAT_NAME}". This file was not made for this tool.` }
  if (root.formatVersion !== FORMAT_VERSION) return { ok: false, fatal: `"formatVersion" must be ${FORMAT_VERSION}.` }
  if (!isObject(root.client) || typeof root.client.clientNumber !== 'string' || !/^[A-Za-z0-9-]{1,12}$/.test(root.client.clientNumber.trim())) {
    return { ok: false, fatal: '"client.clientNumber" must be the client number, as text (for example "501").' }
  }
  if (!Array.isArray(root.entries) || !root.entries.length) return { ok: false, fatal: '"entries" must be a list with at least one entry.' }
  if (root.entries.length > MAX_ENTRIES) return { ok: false, fatal: `The file holds ${root.entries.length} entries. The most is ${MAX_ENTRIES}: split it.` }

  const findings: Finding[] = []
  for (const key of Object.keys(root)) if (!TOP_KEYS.has(key)) findings.push({ level: 'error', row: 0, field: key, message: `"${key}" is not part of the format.` })
  for (const key of Object.keys(root.client)) if (!CLIENT_KEYS.has(key)) findings.push({ level: 'error', row: 0, field: `client.${key}`, message: `"client.${key}" is not part of the format.` })

  const entries = root.entries.map((value, index) => checkEntry(value, index + 1, today, findings))
  // The same entry twice in one file is usually a mistake in the source.
  const seen = new Map<string, number>()
  for (const entry of entries) {
    if (!entry) continue
    const key = [entry.date, entry.matterNumber, entry.staffCode.toLowerCase(), entry.hours, entry.amount, entry.description.toLowerCase()].join('|')
    const first = seen.get(key)
    if (first) findings.push({ level: 'warning', row: entry.row, field: 'entry', message: `Looks the same as entry ${first} in this file.` })
    else seen.set(key, entry.row)
  }
  return {
    ok: true,
    file: { clientNumber: root.client.clientNumber.trim(), clientName: typeof root.client.clientName === 'string' ? root.client.clientName.trim() : '', entries, findings },
  }
}

/** Checks one entry; adds its findings; answers it, or null when it has an error. */
function checkEntry(value: unknown, row: number, today: string, findings: Finding[]): FileEntry | null {
  let failed = false
  const error = (field: string, message: string) => {
    failed = true
    findings.push({ level: 'error', row, field, message })
  }
  const warn = (field: string, message: string) => findings.push({ level: 'warning', row, field, message })
  if (!isObject(value)) {
    error('entry', 'The entry is not a JSON object.')
    return null
  }
  for (const key of Object.keys(value)) if (!ENTRY_KEYS.has(key)) error(key, `"${key}" is not part of the format.`)

  const text = (key: string, max: number): string => {
    const raw = value[key]
    if (typeof raw !== 'string' || !raw.trim()) {
      error(key, 'Missing.')
      return ''
    }
    if (raw.trim().length > max) error(key, `Longer than ${max} characters.`)
    return raw.trim()
  }
  const number = (key: string, max: number): number | null => {
    const raw = value[key]
    if (raw === undefined || raw === null) return null
    if (typeof raw !== 'number' || !Number.isFinite(raw)) {
      error(key, 'Must be a number without quotes.')
      return null
    }
    if (raw < 0) error(key, 'Must not be negative.')
    else if (raw > max) error(key, `Must be ${max.toLocaleString('en-US')} or less.`)
    else if (!twoDecimals(raw)) error(key, 'At most two decimals.')
    return raw
  }

  const date = text('date', 10)
  if (date && !isRealDay(date)) error('date', 'Must be a real day, written YYYY-MM-DD.')
  else if (date > today) warn('date', 'This day is in the future.')
  else if (date && Number(today.slice(0, 4)) * 12 + Number(today.slice(5, 7)) - (Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7))) > 12) warn('date', 'More than a year ago.')
  const matterNumber = text('matterNumber', 40)
  const staffCode = text('staffCode', 40)
  const activityCategory = text('activityCategory', 120)
  if (activityCategory && !(USUAL_CATEGORIES as readonly string[]).some((item) => item.toLowerCase() === activityCategory.toLowerCase())) warn('activityCategory', `Not one of the usual ones (${USUAL_CATEGORIES.join(', ')}).`)
  const description = text('description', 4000)

  const kind = value.kind
  if (kind !== 'Time' && kind !== 'Flat Fee Service') error('kind', 'Must be "Time" or "Flat Fee Service".')
  const billingStatus = value.billingStatus
  if (!(ALLOWED_STATUSES as readonly unknown[]).includes(billingStatus)) error('billingStatus', `Must be ${ALLOWED_STATUSES.map((item) => `"${item}"`).join(', ')}.`)
  if (value.internalTimeTracked !== undefined && typeof value.internalTimeTracked !== 'boolean') error('internalTimeTracked', 'Must be true or false.')
  const internalTimeTracked = value.internalTimeTracked === true

  const hours = number('hours', 24)
  const rate = number('rate', 10_000)
  const amount = number('amount', 1_000_000)
  if (kind === 'Time') {
    // A no-charge call or text is kept at 0 hours and 0.00: "Delay Bill" to show it on an invoice at $0.00, "Not Billable"
    // for a record only (KR Homebase refuses it otherwise).
    if (hours === null) error('hours', 'Missing. For a no-charge call or text write 0 and "Delay Bill".')
    else if (hours === 0 && !(ZERO_HOUR_STATUSES as readonly unknown[]).includes(billingStatus)) error('hours', 'A no-charge entry (0 hours) must be "Delay Bill" to show on the invoice at $0.00, or "Not Billable".')
    if (hours === 0 && (amount ?? 0) > 0) error('amount', 'With 0 hours the amount must be 0.')
    if (hours !== null && cents(hours) % 10 !== 0) warn('hours', 'Not in tenths of an hour.')
    if (hours !== null && rate !== null && amount !== null && Math.abs(cents(amount) - cents(hours * rate)) > 1) error('amount', `Must be hours times rate: ${(cents(hours * rate) / 100).toFixed(2)}.`)
    if (internalTimeTracked) error('internalTimeTracked', 'Only for a flat fee.')
  } else if (kind === 'Flat Fee Service') {
    if (amount === null) error('amount', 'A flat fee needs its amount.')
    if ((hours ?? 0) > 0 && !internalTimeTracked) error('hours', 'A flat fee has hours only when internalTimeTracked is true.')
  }
  if (failed) return null
  return { row, date, matterNumber, staffCode, activityCategory, description, kind: kind as EntryKind, hours: hours ?? 0, rate, amount, internalTimeTracked, billingStatus: billingStatus as AllowedStatus }
}

/** SHA-256 of the file's bytes, lowercase hexadecimal. The file itself never leaves this page. */
export async function sha256Hex(bytes: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}
