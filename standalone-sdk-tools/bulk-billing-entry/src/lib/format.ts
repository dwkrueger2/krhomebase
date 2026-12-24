// file: src/lib/format.ts
/**
 * The JSON file this tool reads, and the checks that need nothing but the file. Everything here is pure: no network, no
 * page. The written description of the same format is `public/instructions/billing-instructions.md`; change both.
 *
 * Checks come in two kinds. An **error** keeps the entry out. A **warning** lets the person decide.
 *
 * Flat Fee Work (tool patch 10, KR Homebase docs/26 stage A4): time worked under a flat fee, saved at 0.00 with its
 * hours and rate kept as the work's value. `includedIn` names the fee: `{ "row": 3 }`, a Flat Fee Service of the same
 * matter in this file, or `{ "bcid": "B7K2QXA" }`, a flat fee already in Billing. Its status is always Not Billable.
 *
 * Expense Recovery (tool patch 11, KR Homebase docs/26 stage A6): a cost the client repays, `hours` the quantity and
 * `rate` the unit cost; billed, its amount is quantity times unit cost. With `includedIn` a flat fee covers it: 0.00,
 * Not Billable, its cost kept and shown under the fee. Never tracked time.
 *
 * No Charge and Pro Bono (tool patch 14, KR Homebase API patch 150): time given away, saved at 0.00 with its real hours
 * and its rate kept as the work's value. No Charge is a courtesy on a paying matter; Pro Bono is the same, kept apart so
 * its hours can be totaled. It goes on the invoice, so it takes any of the three statuses. A Time entry of 0 hours stays
 * for a no-charge call or text whose notes give no time.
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
export const KINDS = ['Time', 'No Charge', 'Pro Bono', 'Flat Fee Service', 'Flat Fee Work', 'Expense Recovery'] as const
export type EntryKind = (typeof KINDS)[number]
/** The two kinds of time that bill nothing (tool patch 14). KR Homebase saves them as Time with `noChargeReason`. */
export const NO_CHARGE_KINDS = ['No Charge', 'Pro Bono'] as const
export type NoChargeKind = (typeof NO_CHARGE_KINDS)[number]
/** True for time that keeps its hours and bills nothing. */
export const isNoChargeKind = (kind: unknown): kind is NoChargeKind => (NO_CHARGE_KINDS as readonly unknown[]).includes(kind)
/** A length of time written in a description ("0:32 minutes", "1.5 hours"); a time of day ("6:42 PM") is not one. */
const LENGTH_WORDS = /\b\d+(?:[.:]\d+)?\s*(?:minutes?|mins?|hours?|hrs?)\b/i
/** KR Homebase's usual categories. Another one is allowed, with a warning. */
export const USUAL_CATEGORIES = ['EP Work', 'Review', 'Drafting', 'Client communication', 'Accounting', 'Administration', 'General'] as const
/** KR Homebase's expense categories (tool patch 11). Another one is allowed, with a warning. */
export const EXPENSE_CATEGORIES = ['Filing fees', 'Postage', 'Printing', 'Travel recovery'] as const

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
  /** Null: use the staff member's usual rate from KR Homebase. Since tool patch 9 the GPT writes the rate; null stays for older files and entries of 0 hours. */
  rate: number | null
  /** Null: work it out from hours and rate (Time only). */
  amount: number | null
  internalTimeTracked: boolean
  billingStatus: AllowedStatus
  /** Flat Fee Work, or an Expense Recovery a flat fee covers: the fee (a row of this file, or a fee already in Billing); else null. */
  includedIn: IncludedIn | null
}

/** The flat fee a Flat Fee Work entry, or a covered expense, is included in. */
export type IncludedIn = { row: number } | { bcid: string }

/** The words for where a Flat Fee Work entry's fee is ("row 3", "BCID B7K2QXA"). */
export const includedInWords = (value: IncludedIn): string => ('row' in value ? `row ${value.row}` : `BCID ${value.bcid}`)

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
const ENTRY_KEYS = new Set(['row', 'date', 'matterNumber', 'staffCode', 'activityCategory', 'description', 'kind', 'hours', 'rate', 'amount', 'internalTimeTracked', 'billingStatus', 'includedIn', 'source'])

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

  const entries = root.entries.map((value, index) => checkEntry(value, index + 1, today, findings, (root.entries as unknown[]).length))
  checkFees(entries, findings)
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

/**
 * Flat Fee Work, or a covered expense, that names a row of the file: that row must be a Flat Fee Service of the same
 * matter, with no error.
 * An entry that fails is taken out (null) with its error.
 */
function checkFees(entries: (FileEntry | null)[], findings: Finding[]): void {
  entries.forEach((entry, index) => {
    if (!entry?.includedIn || !('row' in entry.includedIn)) return
    const fee = entries[entry.includedIn.row - 1]
    const why = !fee
      ? `Row ${entry.includedIn.row} has an error, so this entry has no fee to go under.`
      : fee.kind !== 'Flat Fee Service'
        ? `Row ${entry.includedIn.row} is not a "Flat Fee Service".`
        : fee.matterNumber.toLowerCase() !== entry.matterNumber.toLowerCase()
          ? `Row ${entry.includedIn.row} is on matter ${fee.matterNumber}; the entry must be on the fee's matter.`
          : ''
    if (!why) return
    findings.push({ level: 'error', row: entry.row, field: 'includedIn', message: why })
    entries[index] = null
  })
}

/** Checks one entry; adds its findings; answers it, or null when it has an error. */
function checkEntry(value: unknown, row: number, today: string, findings: Finding[], rowCount: number): FileEntry | null {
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
  const description = text('description', 4000)

  const kind = value.kind
  const categories: readonly string[] = kind === 'Expense Recovery' ? EXPENSE_CATEGORIES : USUAL_CATEGORIES
  if (activityCategory && !categories.some((item) => item.toLowerCase() === activityCategory.toLowerCase())) warn('activityCategory', `Not one of the usual ones (${categories.join(', ')}).`)
  if (!(KINDS as readonly unknown[]).includes(kind)) error('kind', `Must be ${KINDS.map((item) => `"${item}"`).join(', ')}.`)
  const billingStatus = value.billingStatus
  if (!(ALLOWED_STATUSES as readonly unknown[]).includes(billingStatus)) error('billingStatus', `Must be ${ALLOWED_STATUSES.map((item) => `"${item}"`).join(', ')}.`)
  if (value.internalTimeTracked !== undefined && typeof value.internalTimeTracked !== 'boolean') error('internalTimeTracked', 'Must be true or false.')
  const internalTimeTracked = value.internalTimeTracked === true

  const hours = number('hours', 24)
  const rate = number('rate', 10_000)
  const amount = number('amount', 1_000_000)
  if (kind === 'Time') {
    // A no-charge call or text with no time in the notes is kept at 0 hours and 0.00: "Delay Bill" to show it on an
    // invoice at $0.00, "Not Billable" for a record only (KR Homebase refuses it otherwise).
    if (hours === null) error('hours', 'Missing. For a no-charge call or text with no time in the notes write 0 and "Delay Bill".')
    else if (hours === 0 && !(ZERO_HOUR_STATUSES as readonly unknown[]).includes(billingStatus)) error('hours', 'An entry of 0 hours must be "Delay Bill" to show on the invoice at $0.00, or "Not Billable". When the notes give the time, use "No Charge" or "Pro Bono" with its hours.')
    const length = hours === 0 ? LENGTH_WORDS.exec(description)?.[0] : undefined
    if (length) warn('hours', `The description mentions a time, "${length}", but the entry reports 0 hours. Double-check that they do not conflict. For work not charged use "No Charge" or "Pro Bono" with its hours.`)
    if (hours === 0 && (amount ?? 0) > 0) error('amount', 'With 0 hours the amount must be 0.')
    if (hours !== null && cents(hours) % 10 !== 0) warn('hours', 'Not in tenths of an hour.')
    if (hours !== null && rate !== null && amount !== null && Math.abs(cents(amount) - cents(hours * rate)) > 1) error('amount', `Must be hours times rate: ${(cents(hours * rate) / 100).toFixed(2)}.`)
    if (internalTimeTracked) error('internalTimeTracked', 'Only for a flat fee.')
  } else if (isNoChargeKind(kind)) {
    // Tool patch 14: real hours at 0.00, whatever the rate; any of the three statuses, because it goes on the invoice.
    if (hours === null || hours === 0) error('hours', `${kind} needs the hours worked, above 0. With no time in the notes, use "Time" with 0 hours.`)
    else if (cents(hours) % 10 !== 0) warn('hours', 'Not in tenths of an hour.')
    if ((amount ?? 0) !== 0) error('amount', `${kind} bills nothing: the amount is 0.`)
    if (internalTimeTracked) error('internalTimeTracked', 'Only for a flat fee.')
    const length = LENGTH_WORDS.exec(description)?.[0]
    if (length) warn('description', `The description mentions a time, "${length}", and the entry reports ${(hours ?? 0).toFixed(2)} hours. Double-check that they do not conflict. The invoice shows the hours, so the time is usually not needed in the description.`)
  } else if (kind === 'Flat Fee Service') {
    if (amount === null) error('amount', 'A flat fee needs its amount.')
    if ((hours ?? 0) > 0 && !internalTimeTracked) error('hours', 'A flat fee has hours only when internalTimeTracked is true.')
  } else if (kind === 'Flat Fee Work') {
    // Included in a flat fee: 0.00, its hours kept, Not Billable (the fee is billed, not the work).
    if (hours === null || hours === 0) error('hours', 'Flat Fee Work needs its hours, above 0.')
    else if (cents(hours) % 10 !== 0) warn('hours', 'Not in tenths of an hour.')
    if ((amount ?? 0) !== 0) error('amount', 'Flat Fee Work is included in its fee: the amount is 0.')
    if (billingStatus !== 'Not Billable') error('billingStatus', 'Flat Fee Work is always "Not Billable": its fee is billed, not the work.')
    if (internalTimeTracked) error('internalTimeTracked', 'Only for a flat fee.')
  }
  const includedIn = readIncludedIn(value.includedIn, kind, row, rowCount, error)
  let expenseAmount: number | null = null
  if (kind === 'Expense Recovery') {
    // Tool patch 11: quantity in hours, unit cost in rate; billed it is quantity x unit cost, covered by a fee 0.00.
    if (hours === null || hours === 0) error('hours', 'An expense needs its quantity (in "hours"), above 0.')
    if (rate === null || rate === 0) error('rate', 'An expense needs its unit cost (in "rate"), above 0.')
    if (internalTimeTracked) error('internalTimeTracked', 'Only for a flat fee.')
    if (value.includedIn !== undefined && value.includedIn !== null) {
      if ((amount ?? 0) !== 0) error('amount', 'An expense its fee covers has an amount of 0.')
      if (billingStatus !== 'Not Billable') error('billingStatus', 'An expense its fee covers is always "Not Billable": its fee is billed, not the expense.')
      expenseAmount = 0
    } else if (hours !== null && rate !== null) {
      expenseAmount = cents(hours * rate) / 100
      if (amount !== null && Math.abs(cents(amount) - cents(hours * rate)) > 1) error('amount', `Must be quantity times unit cost: ${expenseAmount.toFixed(2)}.`)
    }
  }
  if (failed) return null
  const kept = kind === 'Flat Fee Work' || isNoChargeKind(kind) ? 0 : kind === 'Expense Recovery' ? expenseAmount : amount
  return { row, date, matterNumber, staffCode, activityCategory, description, kind: kind as EntryKind, hours: hours ?? 0, rate, amount: kept, internalTimeTracked, billingStatus: billingStatus as AllowedStatus, includedIn }
}

/** Reads `includedIn`: needed for Flat Fee Work, allowed on an Expense Recovery (tool patch 11), refused on any other kind. */
function readIncludedIn(raw: unknown, kind: unknown, row: number, rowCount: number, error: (field: string, message: string) => void): IncludedIn | null {
  if (kind === 'Expense Recovery' && (raw === undefined || raw === null)) return null
  if (kind !== 'Flat Fee Work' && kind !== 'Expense Recovery') {
    if (raw !== undefined && raw !== null) error('includedIn', 'Only for "Flat Fee Work" or an "Expense Recovery" a flat fee covers.')
    return null
  }
  const shape = 'Write { "row": <the fee\'s row> } or { "bcid": "<the fee\'s BCID>" }.'
  if (!isObject(raw) || Object.keys(raw).length !== 1) {
    error('includedIn', `Name the flat fee this work is included in. ${shape}`)
    return null
  }
  if ('row' in raw) {
    const target = raw.row
    if (typeof target !== 'number' || !Number.isInteger(target) || target < 1 || target > rowCount) error('includedIn', `"row" must be a row of this file, 1 to ${rowCount}.`)
    else if (target === row) error('includedIn', 'An entry cannot be included in itself.')
    else return { row: target }
    return null
  }
  if ('bcid' in raw) {
    if (typeof raw.bcid === 'string' && /^[A-Z0-9]{7}$/.test(raw.bcid.trim().toUpperCase())) return { bcid: raw.bcid.trim().toUpperCase() }
    error('includedIn', 'A BCID is the seven letters and digits Billing shows for the fee.')
    return null
  }
  error('includedIn', shape)
  return null
}

/** SHA-256 of the file's bytes, lowercase hexadecimal. The file itself never leaves this page. */
export async function sha256Hex(bytes: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}
