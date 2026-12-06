// file: apps/api/src/features/contact-reading/grounding.ts
/**
 * Reads the model's answer for Read with AI and keeps only what the pasted text holds (API patch 87; the requester, Dec 2,
 * 2026). Pure functions.
 *
 *  - **email, phones, website, ZIP, state:** must be written in the text. A website that is only the end of an email
 *    address does not count.
 *  - **names, business name, suffix, city:** every word must be in the text.
 *  - **street, suite:** every number must be in the text, and at least one of its words.
 *  - **notes:** a line is dropped when a number, email or web address in it is not in the text, or when it speaks of a Social
 *    Security number or a birth date.
 *  - **kind of business:** kept only with a business name.
 *  - **fax and what each phone is (API patch 109; the requester, Dec 6, 2026: "doesn't seem to pick up Fax numbers"):** a fax
 *    is checked as a phone; a fax that is also given as a phone stays a phone. A phone's kind (office, cell, home, other)
 *    is kept only with its number and only when KR Homebase knows it.
 *
 * Social Security numbers are covered before the text is sent (`coveredText`).
 *
 * **Other contacts (API patch 105; the requester, Dec 4, 2026):** the reply's `others` are read and checked the same way,
 * one by one. One with no name, or with the main contact's name or an earlier one's, is left out; at most four are kept
 * (`CONTACT_READING_MAX_OTHERS`). Their relation words are only a label: trimmed, shortened, never checked.
 */

import { CONTACT_READING_BUSINESS_KINDS, CONTACT_READING_MAX_OTHERS, CONTACT_READING_NOTES_MAX_CHARS, CONTACT_READING_PHONE_KINDS, CONTACT_READING_RELATION_MAX_CHARS, US_STATES, usStateCode, websiteAddress, type ContactReading, type ContactReadingField, type ContactReadingFields, type ContactReadingOther, type ContactReadingPhoneKind } from '@krhomebase/contracts'

/** The text as sent: a number written as a Social Security number is covered. */
export function coveredText(text: string): string {
  return text.replace(/(?<!\d)\d{3}([-. ])\d{2}\1\d{4}(?!\d)/g, '[number removed]')
}

/** Lower-case, accents and apostrophes dropped, "L.L.C." as "llc", "&" as "and". */
function plain(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/['’‘`]/g, '')
    .replace(/\b(?:[a-z]\.){2,}/g, (letters) => letters.replace(/\./g, ''))
    .replace(/&/g, ' and ')
}

const wordsOf = (value: string): string[] => plain(value).match(/[\p{L}\p{N}]+/gu) ?? []

/** "ann [at] example (dot) com" as an address. */
const plainAddresses = (text: string): string => text.replace(/\s*[[(]\s*at\s*[\])]\s*/gi, '@').replace(/\s*[[(]\s*dot\s*[\])]\s*/gi, '.').toLowerCase()

const escaped = (value: string): string => value.replace(/[.*+?^${}()|[\]\\/-]/g, '\\$&')

/** What the pasted text holds, asked of it many times. */
interface Source {
  text: string
  addresses: string
  words: ReadonlySet<string>
  numbers: readonly string[]
}

const sourceOf = (text: string): Source => ({ text, addresses: plainAddresses(text), words: new Set(wordsOf(text)), numbers: text.match(/\d+/g) ?? [] })

const everyWord = (source: Source, value: string): boolean => {
  const words = wordsOf(value)
  return words.length > 0 && words.every((word) => source.words.has(word))
}

/** The whole email, not the end of a longer one ("ann@x.com" inside "joann@x.com"). */
const hasEmail = (source: Source, email: string): boolean => new RegExp(`(?<![a-z0-9._%+'-])${escaped(email.toLowerCase())}(?![a-z0-9-]|\\.[a-z0-9])`).test(source.addresses)

/** The ten digits in order, with only phone punctuation between them. */
const hasPhone = (source: Source, digits: string): boolean => new RegExp(`(?<!\\d)(?:1[^\\dA-Za-z\\r\\n]{0,3})?${digits.split('').join('[^\\dA-Za-z\\r\\n]{0,3}')}(?!\\d)`).test(source.text)

/** The host as a word of its own, not the end of an email address. */
const hasHost = (source: Source, host: string): boolean => new RegExp(`(?<![@\\w.-])(?:www\\.)?${escaped(host)}(?![\\w-]|\\.\\w)`).test(source.addresses)

function groundedPhone(source: Source, value: string): string | null {
  const digits = value.replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '')
  return digits.length === 10 && hasPhone(source, digits) ? `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}` : null
}

function groundedEmail(source: Source, value: string): string | null {
  const email = value.toLowerCase()
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && hasEmail(source, email) ? email : null
}

function groundedWebsite(source: Source, value: string): string | null {
  const address = websiteAddress(value)
  if (!address) return null
  const host = new URL(address).hostname.replace(/^www\./, '')
  if (!hasHost(source, host)) return null
  // A page after the host counts only when the text has it; else the site alone.
  const rest = address.replace(/^https?:\/\/[^/?#]+/, '')
  return !rest || source.addresses.includes(`${host}${rest.toLowerCase()}`) ? address : address.slice(0, address.length - rest.length)
}

function groundedState(source: Source, value: string): string | null {
  const code = usStateCode(value)
  if (!code) return null
  const name = US_STATES.find((state) => state.code === code)!.name
  // The code must be in capitals: "in" and "or" are words.
  return new RegExp(`(?<![A-Za-z])${code}(?![A-Za-z])`).test(source.text) || everyWord(source, name) ? code : null
}

function groundedStreet(source: Source, value: string): string | null {
  const words = wordsOf(value)
  const numbers = words.filter((word) => /\d/.test(word))
  const letters = words.filter((word) => !/\d/.test(word))
  return words.length > 0 && numbers.every((word) => source.words.has(word)) && (!letters.length || letters.some((word) => source.words.has(word))) ? value : null
}

const SENSITIVE = /\bssn\b|social security|date of birth|\bdob\b|\bborn\b|\[number removed\]/i

/** The notes' lines whose numbers, emails and web addresses are all in the text. */
function groundedNotes(source: Source, value: string): string {
  return value
    .split(/\r?\n|;\s+/)
    .map((line) => line.trim())
    .filter((line) => {
      if (!line || SENSITIVE.test(line)) return false
      const emails = line.match(/[^\s@<>()]+@[^\s@<>()]+\.[a-z]{2,}/gi) ?? []
      const sites = line.match(/(?:https?:\/\/|www\.)[^\s<>()]+/gi) ?? []
      const numbers = line.match(/\d+/g) ?? []
      return (
        emails.every((email) => hasEmail(source, email)) &&
        sites.every((site) => groundedWebsite(source, site.replace(/[.,;]+$/, '')) !== null) &&
        numbers.every((number) => source.numbers.some((written) => (number.length > 2 ? written.includes(number) : written === number)))
      )
    })
    .join('\n')
    .slice(0, CONTACT_READING_NOTES_MAX_CHARS)
}

const LIMITS: Partial<Record<ContactReadingField, number>> = { firstName: 120, middleName: 120, lastName: 120, suffix: 40, legalName: 300, city: 120, notes: 4000 }

/** The one JSON object in a reply (alone, in a code block, or with words around it), or null. */
function replyObject(reply: string): Record<string, unknown> | null {
  const start = reply.indexOf('{')
  const end = reply.lastIndexOf('}')
  if (start < 0 || end <= start) return null
  try {
    const raw: unknown = JSON.parse(reply.slice(start, end + 1))
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : null
  } catch {
    return null
  }
}

/** One contact of the reply (the main one, or one of `others`) checked against the text. */
function readOne(raw: Record<string, unknown>, source: Source, text: string): Omit<ContactReading, 'others'> {
  const fields: ContactReadingFields = {}
  const dropped: ContactReadingField[] = []
  const take = (name: Exclude<ContactReadingField, 'entitySubtype' | 'phoneKind' | 'phoneSecondaryKind'>, check: (value: string) => string | null): void => {
    const given = raw[name]
    const value = typeof given === 'string' ? given.replace(/[^\S\n]+/g, ' ').trim().slice(0, LIMITS[name] ?? 200) : ''
    if (!value) return
    const kept = check(value)
    if (kept) fields[name] = kept
    else dropped.push(name)
  }
  const asWritten = (value: string): string | null => (everyWord(source, value) ? value : null)

  for (const name of ['firstName', 'middleName', 'lastName', 'suffix', 'legalName', 'city'] as const) take(name, asWritten)
  take('email', (value) => groundedEmail(source, value))
  take('phone', (value) => groundedPhone(source, value))
  take('phoneSecondary', (value) => groundedPhone(source, value))
  take('fax', (value) => groundedPhone(source, value))
  // What each phone is (API patch 109): only a kind KR Homebase knows, and only with its number.
  const kindOf = (value: unknown): ContactReadingPhoneKind | undefined => CONTACT_READING_PHONE_KINDS.find((kind) => kind === value)
  if (fields.phone && kindOf(raw.phoneKind)) fields.phoneKind = kindOf(raw.phoneKind)
  if (fields.phoneSecondary && kindOf(raw.phoneSecondaryKind)) fields.phoneSecondaryKind = kindOf(raw.phoneSecondaryKind)
  if (fields.phoneSecondary && (!fields.phone || fields.phoneSecondary === fields.phone)) {
    fields.phone = fields.phoneSecondary
    if (fields.phoneSecondaryKind) fields.phoneKind = fields.phoneSecondaryKind
    else delete fields.phoneKind
    delete fields.phoneSecondary
    delete fields.phoneSecondaryKind
  }
  // A number given as a phone and a fax stays a phone.
  if (fields.fax && (fields.fax === fields.phone || fields.fax === fields.phoneSecondary)) delete fields.fax
  take('website', (value) => groundedWebsite(source, value))
  take('addressLine1', (value) => groundedStreet(source, value))
  take('addressLine2', (value) => groundedStreet(source, value))
  take('state', (value) => groundedState(source, value))
  take('postalCode', (value) => (/^\d{5}(?:-\d{4})?$/.test(value) && new RegExp(`(?<!\\d)${value}(?!\\d)`).test(text) ? value : null))
  take('notes', (value) => groundedNotes(source, value) || null)
  const subtype = CONTACT_READING_BUSINESS_KINDS.find((kind) => kind === raw.entitySubtype)
  if (subtype && fields.legalName) fields.entitySubtype = subtype

  // The kind must have its name: a person needs a first or last name, a business its own.
  const person = Boolean(fields.firstName || fields.lastName)
  const kind = raw.kind === 'entity' && fields.legalName ? 'entity' : person ? 'individual' : fields.legalName ? 'entity' : null
  return { kind, fields, dropped }
}

/** Who a reading names, to leave out the same contact twice; '' for none. */
function nameKey({ fields, kind }: Pick<ContactReading, 'fields' | 'kind'>): string {
  if (kind === 'entity') return `entity:${wordsOf(fields.legalName ?? '').join(' ')}`
  if (kind === 'individual') return `person:${wordsOf(`${fields.firstName ?? ''} ${fields.lastName ?? ''}`).join(' ')}`
  return ''
}

/** The relation words, as a short label. */
const relationOf = (value: unknown): string => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, CONTACT_READING_RELATION_MAX_CHARS) : '')

/**
 * Reads one reply.
 *
 * @param reply - The model's words.
 * @param text - The text as it was sent.
 * @returns The main contact's fields that are in the text, its kind, the names of the fields left out, and the other
 *   contacts read the same way; null when the reply holds no JSON object.
 */
export function readContactReply(reply: string, text: string): ContactReading | null {
  const raw = replyObject(reply)
  if (!raw) return null
  const source = sourceOf(text)
  const main = readOne(raw, source, text)
  const seen = new Set([nameKey(main)].filter(Boolean))
  const others: ContactReadingOther[] = []
  for (const given of Array.isArray(raw.others) ? raw.others : []) {
    if (others.length >= CONTACT_READING_MAX_OTHERS) break
    if (!given || typeof given !== 'object' || Array.isArray(given)) continue
    const other = readOne(given as Record<string, unknown>, source, text)
    const key = nameKey(other)
    if (!key || seen.has(key)) continue
    seen.add(key)
    others.push({ ...other, relation: relationOf((given as Record<string, unknown>).relation) })
  }
  return { ...main, others }
}
