// file: apps/web/features/contacts/contactPaste.ts
/**
 * Reads pasted text (an email signature, a message, an address block) into the fields of a new contact (New contact,
 * web patch 635; the requester, Dec 2, 2026). Patterns only: no AI, nothing is sent anywhere, and the text itself is
 * never saved or logged. (Read with AI, web patch 636, is a separate press: `features/contact-reading/`.)
 *
 * How sure each field is:
 *  - email, the phones, state and ZIP follow fixed patterns and are taken as they are, and so is a website written as one
 *    (`www.`, `https://` or "Website:"); a bare "example.com" is a guess;
 *  - street, city and every name are guesses (`guessed`), which the form marks **Check**;
 *  - what cannot be told is left out. A blank field is better than a wrong one.
 *
 * Not read: relationships, dates of birth, tax numbers.
 *
 * **What each number is (web patch 663; the requester, Dec 6, 2026: "Often people will have number and list 'c' or "cell"
 * or "o" or "ofc" or "office" ; or "f", "fax", "fx" ... fuzzy search should pick up on this as well as ai"):** the label
 * beside a number (before it, or after it in brackets or at the end of the line) says what it is. A label may be shortened
 * the way people shorten it: its first letter and then some of the word's letters in order ("ofc", "fx", "mob", "cel").
 * The first office (or unlabeled) number is the phone, a cell number the second phone, the first fax the fax
 * (`ContactPasteResult.fax`, kept apart because a fax is not a phone), and further numbers `extraPhones`.
 */

import { US_STATES, usStateCode, websiteAddress, websiteLabel } from '@krhomebase/contracts'

/** The fields a paste can fill. */
export interface ContactPasteFields {
  firstName: string
  middleName: string
  lastName: string
  suffix: string
  legalName: string
  entitySubtype: string
  email: string
  phone: string
  phoneSecondary: string
  website: string
  addressLine1: string
  addressLine2: string
  city: string
  state: string
  postalCode: string
}

export type ContactPasteField = keyof ContactPasteFields

/** What a phone number is, from its label (null: no label). */
export type ContactPhoneKind = 'office' | 'cell' | 'home' | 'fax' | 'other'

/** One number found, with what its label says it is. */
export interface ContactPastePhone {
  phone: string
  kind: ContactPhoneKind | null
}

/** What was read: the fields found, which are guesses, and whether it reads as a person or a business (null: cannot tell). */
export interface ContactPasteResult {
  fields: Partial<ContactPasteFields>
  guessed: ContactPasteField[]
  kind: 'individual' | 'entity' | null
  /** The first fax number (web patch 663); a fax is never `phone` or `phoneSecondary`. */
  fax?: string
  /** What `phone` and `phoneSecondary` are, when their labels say (web patch 663). */
  phoneKinds?: Partial<Record<'phone' | 'phoneSecondary', ContactPhoneKind>>
  /** Numbers found after the two phones and the fax, with their kinds (web patch 663). */
  extraPhones?: ContactPastePhone[]
}

/** Text longer than this is cut: a contact is never longer, and a whole email thread would only confuse the patterns. */
const MAX_TEXT = 5000

const EMAIL = /[A-Za-z0-9._%+'-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/
const PHONE = /(?<!\d)(?:\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]{0,2}\d{3}[\s.-]?\d{4}(?!\d)/
/**
 * The words a label may shorten, by kind (web patch 663). One letter alone is a label only when it is in `ONE_LETTER`.
 */
const KIND_WORDS: ReadonlyArray<readonly [ContactPhoneKind, readonly string[]]> = [
  ['fax', ['fax', 'facsimile', 'telefax']],
  ['cell', ['cell', 'cellular', 'cellphone', 'mobile', 'text']],
  ['home', ['home', 'house', 'residence']],
  ['office', ['office', 'work', 'business', 'direct', 'main', 'desk', 'landline']],
  ['other', ['other', 'alternate', 'alt']],
]
const ONE_LETTER: Readonly<Record<string, ContactPhoneKind>> = { f: 'fax', c: 'cell', m: 'cell', h: 'home', o: 'office', w: 'office', d: 'office' }
/** Words beside a label that say nothing about the kind ("Cell phone:", "call my cell at"). Passed over. */
const LABEL_FILLER = new Set(['phone', 'ph', 'tel', 'telephone', 'number', 'no', 'num', 'nbr', 'line', 'p', 't', 'at', 'on', 'my', 'is', 'or', 'the', 'and', 'call', 'me', 'her', 'his', 'their', 'of', 'to', 'by', 'via', 'a'])

/** Whether `label` shortens `word`: the same first letter, then some of its letters in order ("ofc" office, "fx" fax). */
function shortens(label: string, word: string): boolean {
  if (label.length > word.length || label[0] !== word[0]) return false
  let at = 1
  for (const letter of label.slice(1)) {
    at = word.indexOf(letter, at) + 1
    if (!at) return false
  }
  return true
}

/** The kind one label word names, or null. */
export function phoneKindOfWord(raw: string): ContactPhoneKind | null {
  const word = raw.toLowerCase().replace(/[^a-z]/g, '')
  if (!word) return null
  if (word.length === 1) return ONE_LETTER[word] ?? null
  for (const [kind, words] of KIND_WORDS) if (words.some((each) => shortens(word, each))) return kind
  return null
}

/** The kind the words just before a number name: the last few words, passing over filler ("Cell phone #:"). */
function kindBefore(text: string): ContactPhoneKind | null {
  const words = text.replace(/[^A-Za-z\s]+/g, ' ').trim().split(/\s+/).filter(Boolean).slice(-3).reverse()
  for (const word of words) {
    if (LABEL_FILLER.has(word.toLowerCase())) continue
    return phoneKindOfWord(word)
  }
  return null
}

/** The kind written just after a number: "(c)", "(fax)", or one word at the end of the line ("972-555-0199 fax"). */
function kindAfter(text: string): ContactPhoneKind | null {
  const bracket = /^\s*\(\s*([A-Za-z. ]{1,15}?)\s*\)/.exec(text)
  if (bracket) return kindBefore(bracket[1]!)
  const last = /^\s*[-–:]?\s*([A-Za-z]{1,10})\.?\s*(?:$|[,;|])/.exec(text)
  return last ? phoneKindOfWord(last[1]!) : null
}
const WEBSITE_LABEL = /\b(?:website|web\s*site|web|site|url)\s*[:\-–]\s*(\S+)/i
const WEBSITE = /(?:https?:\/\/|www\.)[^\s<>"'()|]+/gi
/** "example.com" on its own: a guess. Not part of an email address. */
const BARE_WEBSITE = /(?<![@\w.-])(?:[a-z0-9-]+\.)+(?:com|net|org|biz|info|us|co|io|law|gov|edu)(?:\/[^\s<>"'()|]*)?(?![\w@.-])/gi
/** Pages that are not the contact's own website: social pages, maps, meetings and mail links. */
const NOT_A_WEBSITE = /^(?:(?:[\w-]+\.)*(?:facebook|linkedin|instagram|twitter|x|youtube|tiktok|pinterest|yelp|google|goo|zoom|calendly|aka|bit|outlook|microsoft|office|safelinks|urldefense|dropbox)\.[a-z]+|(?:[\w-]+\.)*(?:protection\.outlook\.com|maps\.app\.goo\.gl))(?:\/|$)/i
const STATE_WORDS = US_STATES.flatMap((state) => [state.name, state.code]).sort((a, b) => b.length - a.length).join('|')
/** The end of an address: a state and a ZIP. */
const STATE_ZIP = new RegExp(`(?:^|[\\s,])(${STATE_WORDS})\\.?,?\\s+(\\d{5}(?:-\\d{4})?)(?!\\d)`, 'i')
const STREET_START = /^(?:\d+[A-Za-z]?(?:-\d+)?\s+\S|p\.?\s*o\.?\s*box\b)/i
const STREET_WORDS = 'street|st|avenue|ave|road|rd|drive|dr|lane|ln|boulevard|blvd|court|ct|circle|cir|place|pl|parkway|pkwy|highway|hwy|trail|trl|way|terrace|ter|loop|square|sq|freeway|fwy|expressway|expy'
const UNIT = /^(?:suite|ste\.?|unit|apt\.?|apartment|floor|fl\.?|room|rm\.?|bldg\.?|building|#)\s*\S+/i
const BUSINESS_END = /[\s,]+(?:l\.?l\.?c|p\.?l\.?l\.?c|l\.?l\.?p|l\.?p|inc|incorporated|corp|corporation|p\.?c|ltd|limited|co|company)\.?$/i
const BUSINESS_WORD = /\b(?:trust|foundation|bank|church|ministries|partnership|partners|associates|holdings|enterprises|properties|investments|electric(?:al)?|plumbing|roofing|construction|contractors?|contracting|landscaping|heating|hvac|mechanical|services|solutions|consulting|group|supply|realty|real estate|insurance|agency|automotive|repair|restaurant|clinic|dental|pharmacy|hospital|law firm|law offices?|university|school district|city of|county of|estate of)\b/i
const GREETING = /^(?:hi|hello|hey|dear|thanks|thank you|regards|best|sincerely|cheers|respectfully|good (?:morning|afternoon|evening)|sent from|begin forwarded|on .+ wrote)\b/i
const NAME_LABEL = /^(?:full\s+name|contact\s+name|client\s+name|name|contact|client|attn|attention|from)\s*[:\-–]\s*(.+)$/i
const BUSINESS_LABEL = /^(?:company(?:\s+name)?|business(?:\s+name)?|organization|entity(?:\s+name)?|firm|employer|legal\s+name)\s*[:\-–]\s*(.+)$/i
const FIRST_LABEL = /^first(?:\s+name)?\s*[:\-–]\s*(.+)$/i
const MIDDLE_LABEL = /^middle(?:\s+name)?\s*[:\-–]\s*(.+)$/i
const LAST_LABEL = /^last(?:\s+name)?\s*[:\-–]\s*(.+)$/i
const ADDRESS_LABEL = /^(?:(?:mailing|street|home|work|business|office)\s+)?address\s*[:\-–]\s*/i
const HONORIFIC = /^(?:mr|mrs|ms|miss|dr|hon|rev|prof)\.?\s+/i
const NAME_SUFFIX = /^(?:jr|sr|ii|iii|iv|v)\.?$/i
const CREDENTIAL = /^(?:esq|cpa|m\.?d|ph\.?d|j\.?d|d\.?d\.?s|r\.?n|mba|ll\.?m|cfp)\.?$/i
/** One word of a name: a capital letter, then letters, apostrophes, hyphens or a period. */
const NAME_WORD = /^\p{Lu}[\p{L}'’.-]*$/u

interface PersonName {
  firstName: string
  middleName: string
  lastName: string
  suffix: string
}

/** The name in its parts, or null when the words do not read as one person's name. "Smith, John A." is turned around. */
export function readPersonName(text: string): PersonName | null {
  let words = text.replace(HONORIFIC, '').replace(/["“”].*?["“”]|\(.*?\)/g, ' ').trim()
  if (!words || /[\d@/\\:;]/.test(words)) return null
  let suffix = ''
  const pieces = words.split(',').map((piece) => piece.trim()).filter(Boolean)
  const kept = pieces.filter((piece, index) => {
    if (index === 0) return true
    if (NAME_SUFFIX.test(piece)) { suffix = piece; return false }
    return !CREDENTIAL.test(piece)
  })
  if (kept.length > 2) return null
  words = kept.length === 2 ? `${kept[1]} ${kept[0]}` : (kept[0] ?? '')
  const parts = words.split(/\s+/).filter((word) => !CREDENTIAL.test(word))
  // "IV" or "Jr." at the end; a name's only two words are never a suffix.
  if (parts.length > 2 && NAME_SUFFIX.test(parts.at(-1)!)) suffix = parts.pop()!
  if (parts.length < 2 || parts.length > 4 || !parts.every((part) => NAME_WORD.test(part) || (parts.length > 2 && /^(?:de|la|del|van|von|der|di|da)$/i.test(part)))) return null
  // "Maria de la Cruz": the small words belong to the last name.
  const lastFrom = parts.findIndex((part, index) => index > 0 && /^(?:de|la|del|van|von|der|di|da)$/i.test(part))
  const lastStart = lastFrom > 0 ? lastFrom : parts.length - 1
  return { firstName: parts[0]!, middleName: parts.slice(1, lastStart).join(' '), lastName: parts.slice(lastStart).join(' '), suffix: suffix.replace(/\.$/, '') }
}

/** True when the words read as a business's name ("Acme, L.L.C.", "The Example Family Trust"). */
export function isBusinessName(text: string): boolean {
  const words = text.trim()
  return words.length > 2 && words.length <= 120 && !/[@]|https?:/i.test(words) && (BUSINESS_END.test(words) || BUSINESS_WORD.test(words))
}

/** The kind of business a name says it is; `unknown` when it does not say. */
export function businessSubtype(name: string): string {
  const end = (BUSINESS_END.exec(name.trim())?.[0] ?? '').replace(/[\s,.]/g, '').toLowerCase()
  if (end === 'llc' || end === 'pllc') return 'llc'
  if (['inc', 'incorporated', 'corp', 'corporation', 'pc'].includes(end)) return 'corporation'
  if (end === 'llp' || end === 'lp' || /\bpartnership\b/i.test(name)) return 'partnership'
  if (/\btrust\b/i.test(name)) return 'trust'
  if (/\bestate of\b/i.test(name)) return 'estate'
  if (/\b(?:foundation|church|ministries)\b/i.test(name)) return 'nonprofit'
  if (/\b(?:city of|county of|school district)\b/i.test(name)) return 'government'
  return 'unknown'
}

/** The state of a match, or null when it is an ordinary word ("in 75024", "me 10 ..."): a code counts in capitals or after a comma. */
function stateOf(line: string, match: RegExpExecArray): string | null {
  const words = match[1]!
  if (words.length === 2 && words !== words.toUpperCase() && !/,\s*$/.test(line.slice(0, match.index + match[0].indexOf(words)))) return null
  return usStateCode(words) || null
}

/** Street, unit and city from the words before the state. `before` is the address line's part, `above` the lines over it. */
function readStreetAndCity(before: string, above: string[]): { fields: Partial<ContactPasteFields>; used: number } {
  const pieces = before.split(',').map((piece) => piece.trim()).filter(Boolean)
  const fields: Partial<ContactPasteFields> = {}
  // "123 Main St, Suite 4, Plano"
  if (pieces.length > 1) {
    fields.city = pieces.pop()!
    if (STREET_START.test(pieces[0]!)) {
      fields.addressLine1 = pieces.shift()!
      if (pieces.length) fields.addressLine2 = pieces.join(', ')
      return { fields, used: 0 }
    }
  } else if (pieces.length === 1) {
    const only = pieces[0]!
    if (STREET_START.test(only)) {
      // "123 Main St Plano": the city is what follows the street's kind. Without one the line is kept whole.
      const split = new RegExp(`^(.*?\\b(?:${STREET_WORDS})\\.?(?:\\s+(?:n|s|e|w|ne|nw|se|sw)\\.?)?)\\s+((?:(?:suite|ste\\.?|unit|apt\\.?|#)\\s*\\S+)\\s+)?([A-Za-z .'-]+)$`, 'i').exec(only)
      if (split) {
        fields.addressLine1 = split[1]!.trim()
        if (split[2]) fields.addressLine2 = split[2].trim()
        fields.city = split[3]!.trim()
      } else fields.addressLine1 = only
      return { fields, used: 0 }
    }
    fields.city = only
  }
  // The street is on the line above, with a unit line perhaps between.
  const last = above.at(-1)?.replace(ADDRESS_LABEL, '') ?? ''
  const street = STREET_START.test(last) ? 1 : UNIT.test(last) && STREET_START.test((above.at(-2) ?? '').replace(ADDRESS_LABEL, '')) ? 2 : 0
  if (street) {
    const [line1, ...rest] = above.at(-street)!.replace(ADDRESS_LABEL, '').split(',').map((piece) => piece.trim()).filter(Boolean)
    fields.addressLine1 = line1
    const unit = [...rest, ...(street === 2 ? [last] : [])].join(', ')
    if (unit) fields.addressLine2 = unit
  }
  return { fields, used: street }
}

/**
 * Every different phone number, as `(555) 010-0000`, with what its label says it is (see the file comment): the label
 * before the number wins over one after it.
 */
export function readPhoneNumbers(lines: readonly string[]): ContactPastePhone[] {
  const found: ContactPastePhone[] = []
  for (const line of lines) {
    let from = 0
    for (const match of line.matchAll(new RegExp(PHONE, 'g'))) {
      const before = line.slice(from, match.index)
      from = match.index + match[0].length
      const digits = match[0].replace(/\D/g, '').slice(-10)
      const phone = `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`
      if (!found.some((other) => other.phone === phone)) found.push({ phone, kind: kindBefore(before) ?? kindAfter(line.slice(from)) })
    }
  }
  return found
}

/**
 * The numbers in their places: the first office or unlabeled number is the phone (else the first number), a cell number
 * the second phone (else the next number), the first fax the fax; the rest are extra.
 */
function placePhones(found: readonly ContactPastePhone[]): { phone?: ContactPastePhone; phoneSecondary?: ContactPastePhone; fax?: ContactPastePhone; extra: ContactPastePhone[] } {
  const left = [...found]
  const take = (test: (item: ContactPastePhone) => boolean): ContactPastePhone | undefined => {
    const at = left.findIndex(test)
    return at < 0 ? undefined : left.splice(at, 1)[0]
  }
  const fax = take((item) => item.kind === 'fax')
  const phone = take((item) => item.kind === null || item.kind === 'office') ?? take((item) => item.kind !== 'fax' && item.kind !== 'cell') ?? take((item) => item.kind !== 'fax')
  const phoneSecondary = take((item) => item.kind === 'cell') ?? take((item) => item.kind !== 'fax')
  return { phone, phoneSecondary, fax, extra: left }
}

/** The first website that is the contact's own: labeled or written in full (sure), else a bare name (a guess). */
function readWebsite(lines: readonly string[]): { address: string; guess: boolean } | null {
  const own = (text: string | undefined): string => {
    const address = websiteAddress(text?.replace(/[.,;:!?>)\]]+$/, ''))
    return address && !NOT_A_WEBSITE.test(websiteLabel(address)) ? address : ''
  }
  const text = lines.join('\n')
  for (const candidate of [...lines.map((line) => WEBSITE_LABEL.exec(line)?.[1]), ...(text.match(WEBSITE) ?? [])]) {
    const address = own(candidate)
    if (address) return { address, guess: false }
  }
  for (const candidate of text.match(BARE_WEBSITE) ?? []) {
    const address = own(candidate)
    if (address) return { address, guess: true }
  }
  return null
}

/** Reads pasted text into contact fields (see the file comment). */
export function readContactText(text: string): ContactPasteResult {
  const fields: Partial<ContactPasteFields> = {}
  const guessed = new Set<ContactPasteField>()
  const guess = (found: Partial<ContactPasteFields>) => {
    for (const [key, value] of Object.entries(found) as Array<[ContactPasteField, string]>) {
      if (!value) continue
      fields[key] = value
      guessed.add(key)
    }
  }
  const lines = text
    .slice(0, MAX_TEXT)
    .split(/\r?\n|\t|\s[|·•]\s/)
    .map((line) => line.replace(/ /g, ' ').trim())
    .filter(Boolean)

  // Stage 1: email, two phones, the fax and the website, wherever they are. A fax number is not a phone.
  const email = lines.map((line) => EMAIL.exec(line)?.[0]).find(Boolean)
  if (email) fields.email = email.toLowerCase()
  const placed = placePhones(readPhoneNumbers(lines))
  const phoneKinds: NonNullable<ContactPasteResult['phoneKinds']> = {}
  for (const slot of ['phone', 'phoneSecondary'] as const) {
    const item = placed[slot]
    if (!item) continue
    fields[slot] = item.phone
    if (item.kind) phoneKinds[slot] = item.kind
  }
  const website = readWebsite(lines)
  if (website) {
    fields.website = website.address
    if (website.guess) guessed.add('website')
  }

  // Stage 2: the address, found by its state and ZIP.
  const addressLines = new Set<number>()
  for (const [index, line] of lines.entries()) {
    const match = STATE_ZIP.exec(line)
    const state = match ? stateOf(line, match) : null
    if (!match || !state) continue
    fields.state = state
    fields.postalCode = match[2]!
    const { fields: street, used } = readStreetAndCity(line.slice(0, match.index).replace(ADDRESS_LABEL, '').replace(/[\s,]+$/, ''), lines.slice(0, index))
    guess(street)
    for (let offset = 0; offset <= used; offset += 1) addressLines.add(index - offset)
    break
  }

  // Stage 3: names. A label wins; then the first line that reads as a business, and the first that reads as a person.
  const labeled = (pattern: RegExp) => lines.map((line) => pattern.exec(line)?.[1]?.replace(/<.*$/, '').trim()).find(Boolean) ?? ''
  const first = labeled(FIRST_LABEL)
  const last = labeled(LAST_LABEL)
  const labeledName = labeled(NAME_LABEL)
  const labeledBusiness = labeled(BUSINESS_LABEL)
  const person = first && last ? { firstName: first, middleName: labeled(MIDDLE_LABEL), lastName: last, suffix: '' } : readPersonName(labeledName)
  let business = labeledBusiness || (!person && isBusinessName(labeledName) ? labeledName : '')
  let found = person
  let personFirst = Boolean(person)
  if (!found || !business) {
    for (const [index, line] of lines.entries()) {
      // "Ann Example <ann@example.com>": the words before the address.
      const words = (EMAIL.test(line) ? line.replace(/<[^>]*>/g, '').replace(EMAIL, '').replace(PHONE, '') : line).replace(/[\s,;:–-]+$/, '').trim()
      if (addressLines.has(index) || !words || GREETING.test(words) || /https?:|www\./i.test(words) || PHONE.test(words) || /^[A-Za-z ]+:/.test(words)) continue
      // "Ann Example, Acme LLC": a person and their business on one line.
      const comma = words.indexOf(',')
      const pair = comma > 0 ? [words.slice(0, comma).trim(), words.slice(comma + 1).trim()] : null
      if (pair && readPersonName(pair[0]!) && isBusinessName(pair[1]!) && pair[1]!.split(/\s+/).length > 1) {
        found ??= readPersonName(pair[0]!)
        personFirst ||= !business
        business ||= pair[1]!
      } else if (isBusinessName(words)) business ||= words
      else if (!found) {
        found = readPersonName(words)
        if (found && !business) personFirst = true
      }
      if (found && business) break
    }
  }
  if (found) guess({ ...found })
  if (business) {
    guess({ legalName: business })
    const subtype = businessSubtype(business)
    if (subtype !== 'unknown') guess({ entitySubtype: subtype })
  }
  const kind = found && (personFirst || !business) ? 'individual' : business ? 'entity' : null
  return {
    fields,
    guessed: [...guessed],
    kind,
    ...(placed.fax ? { fax: placed.fax.phone } : {}),
    ...(Object.keys(phoneKinds).length ? { phoneKinds } : {}),
    ...(placed.extra.length ? { extraPhones: placed.extra } : {}),
  }
}
