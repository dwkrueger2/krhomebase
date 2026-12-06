// file: apps/web/features/contacts/newContactForm.ts
/**
 * The New contact form's rules (web patch 635; the requester, Dec 2, 2026): its fields, what a paste may fill, the
 * checks before a save, the request bodies, and the shared duplicate check. Pure functions; the box is
 * `components/NewContactBox.client.tsx`.
 *
 * **The duplicate check** looks at every contact (clients, past clients, leads, other people and businesses), not only
 * active clients as Add contact does:
 *  - **exact:** the same email, phone or name, by the rule the API repeats at the save (contracts
 *    `contactDuplicates.ts`). The form stops: use that contact, or "Create anyway".
 *  - **similar:** a name close to it (`findContactMatches`), shown as a choice only.
 * Add contact and the lead dialog use the same check (`findDuplicatesOf`).
 *
 * **Read with AI** (web patch 636; the requester, Dec 2, 2026): `withReading` puts an AI reading in. Every field it changes
 * shows Check; what the person typed stays; notes go in only when Notes is empty.
 */

import { contactDuplicateReasons, usStateCode, websiteAddress, type ContactCreateBody, type ContactDuplicateReason, type ContactReading, type LeadCreateBody } from '@krhomebase/contracts'
import { buildContactMatchQuery, findContactMatches, matchEvidenceLabel, type ContactFuzzyIndexes } from './contactSearchIndex'
import { isBusinessName, readContactText, readPersonName, businessSubtype, type ContactPasteField, type ContactPasteFields } from './contactPaste'
import { normalizePhoneNumber, validateEmailAddress } from './contactValidators'
import type { KRContactRecord } from './types'

/** What the new contact is. A client may be a person or a business. */
export type NewContactType = 'person' | 'lead' | 'business' | 'client'

export const NEW_CONTACT_TYPES: ReadonlyArray<{ value: NewContactType; label: string; title: string }> = [
  { value: 'person', label: 'Non-client', title: 'A person who is not a client' },
  { value: 'lead', label: 'Lead', title: 'A person who may become a client (gets an LCID)' },
  { value: 'business', label: 'Business', title: 'A business that is not a client' },
  { value: 'client', label: 'Client', title: 'Opens a client account with the next client number and its General Matter (.0)' },
]

/** Kinds of business, as the API stores them. */
export const BUSINESS_KINDS: ReadonlyArray<{ value: string; label: string }> = [
  { value: 'unknown', label: 'Not sure' },
  { value: 'llc', label: 'LLC' },
  { value: 'corporation', label: 'Corporation' },
  { value: 'partnership', label: 'Partnership' },
  { value: 'trust', label: 'Trust' },
  { value: 'estate', label: 'Estate' },
  { value: 'nonprofit', label: 'Nonprofit' },
  { value: 'government', label: 'Government' },
  { value: 'sole_prop', label: 'Sole proprietorship' },
]

/** The form's fields: what a paste can fill, and the notes, which only the person or Read with AI writes. */
export interface NewContactFields extends ContactPasteFields {
  notes: string
}
export type NewContactField = keyof NewContactFields

/** The form. `guessed` fields show Check; `typed` fields were written by the person and a paste never changes them. */
export interface NewContactForm {
  type: NewContactType
  /** For a client: a person or a business. */
  clientKind: 'individual' | 'entity'
  /** The person chose the type themself, so a paste does not change it. */
  typeChosen: boolean
  fields: NewContactFields
  guessed: readonly NewContactField[]
  typed: readonly NewContactField[]
}

const EMPTY_FIELDS: NewContactFields = { firstName: '', middleName: '', lastName: '', suffix: '', legalName: '', entitySubtype: 'unknown', email: '', phone: '', phoneSecondary: '', website: '', addressLine1: '', addressLine2: '', city: '', state: '', postalCode: '', notes: '' }

/** A first capital on each word typed all in small letters ("john smith"); other words are left as typed. */
function capitalized(words: string): string {
  return words === words.toLowerCase() ? words.replace(/(^|[\s'-])(\p{Ll})/gu, (_all, before: string, letter: string) => before + letter.toUpperCase()) : words
}

/** A new form. What was typed after `++` starts the name. */
export function newContactForm(query = ''): NewContactForm {
  const words = capitalized(query.trim())
  const form: NewContactForm = { type: 'person', clientKind: 'individual', typeChosen: false, fields: { ...EMPTY_FIELDS }, guessed: [], typed: [] }
  if (!words) return form
  if (isBusinessName(words)) return { ...form, type: 'business', clientKind: 'entity', fields: { ...EMPTY_FIELDS, legalName: words, entitySubtype: businessSubtype(words) } }
  const person = readPersonName(words)
  // One word is a first name until the person says otherwise.
  return { ...form, fields: { ...EMPTY_FIELDS, ...(person ?? { firstName: words }) } }
}

/** True when the form is for a business. */
export function isBusinessForm(form: Pick<NewContactForm, 'type' | 'clientKind'>): boolean {
  return form.type === 'business' || (form.type === 'client' && form.clientKind === 'entity')
}

/** One field typed by the person: no longer a guess, and kept by the next paste. */
export function withField(form: NewContactForm, field: NewContactField, value: string): NewContactForm {
  return { ...form, fields: { ...form.fields, [field]: value }, guessed: form.guessed.filter((name) => name !== field), typed: form.typed.includes(field) ? form.typed : [...form.typed, field] }
}

/** The form after a paste: every field found goes in, except the ones the person typed. */
export function withPaste(form: NewContactForm, text: string): NewContactForm {
  const found = readContactText(text)
  const names = (Object.keys(found.fields) as ContactPasteField[]).filter((name) => !form.typed.includes(name))
  const fields = { ...form.fields }
  for (const name of names) fields[name] = found.fields[name]!
  const next: NewContactForm = { ...form, fields, guessed: [...new Set([...form.guessed.filter((name) => !(names as readonly NewContactField[]).includes(name)), ...names.filter((name) => found.guessed.includes(name))])] }
  if (!found.kind) return next
  if (!form.typeChosen) return { ...next, type: found.kind === 'entity' ? 'business' : 'person', clientKind: found.kind }
  return next
}

const BUSINESS_FIELDS: readonly ContactPasteField[] = ['legalName', 'entitySubtype']
const PERSON_FIELDS: readonly ContactPasteField[] = ['firstName', 'middleName', 'lastName', 'suffix']

/** How many of the fields on screen a paste found ("Found 5 fields"): a person's form has no business name. */
export function pasteCount(text: string, form: Pick<NewContactForm, 'type' | 'clientKind'>): number {
  const hidden = isBusinessForm(form) ? PERSON_FIELDS : BUSINESS_FIELDS
  return (Object.keys(readContactText(text).fields) as ContactPasteField[]).filter((name) => !hidden.includes(name)).length
}

/** Fields that belong together: when a reading gives one, the others of its group that were only guesses are cleared. */
const READING_GROUPS: ReadonlyArray<readonly NewContactField[]> = [PERSON_FIELDS, BUSINESS_FIELDS, ['addressLine1', 'addressLine2', 'city', 'state', 'postalCode']]

/** The same phone, whatever its punctuation; other fields by their letters. */
function sameValue(name: NewContactField, left: string, right: string): boolean {
  const key = (value: string) => (name === 'phone' || name === 'phoneSecondary' ? value.replace(/\D/g, '').slice(-10) : value.trim().toLowerCase())
  return key(left) === key(right)
}

/**
 * The form after Read with AI (see the file comment).
 *
 * @param form - The form now.
 * @param reading - The API's answer.
 * @returns The new form, and the names of the fields on screen that hold what the AI read.
 */
export function withReading(form: NewContactForm, reading: Pick<ContactReading, 'fields' | 'kind'>): { form: NewContactForm; filled: NewContactField[] } {
  const given = (Object.entries(reading.fields) as Array<[NewContactField, string | undefined]>).filter(
    // Only the form's own fields: a reading's fax and phone kinds (API patch 109) have no place in the New contact box.
    (entry): entry is [NewContactField, string] => entry[0] in EMPTY_FIELDS && Boolean(entry[1]) && !form.typed.includes(entry[0]) && (entry[0] !== 'notes' || !form.fields.notes.trim()),
  )
  const names = given.map(([name]) => name)
  const fields = { ...form.fields }
  const guessed = new Set(form.guessed)
  for (const group of READING_GROUPS) {
    if (!group.some((name) => names.includes(name))) continue
    for (const name of group) {
      if (names.includes(name) || form.typed.includes(name) || !guessed.has(name)) continue
      fields[name] = EMPTY_FIELDS[name]
      guessed.delete(name)
    }
  }
  for (const [name, value] of given) {
    // What the patterns had already found stays as it was, sure or not.
    if (sameValue(name, fields[name], value)) continue
    fields[name] = value
    guessed.add(name)
  }
  const next: NewContactForm = { ...form, fields, guessed: [...guessed] }
  if (reading.kind && !form.typeChosen) {
    next.type = reading.kind === 'entity' ? 'business' : 'person'
    next.clientKind = reading.kind
  }
  const hidden: readonly NewContactField[] = isBusinessForm(next) ? PERSON_FIELDS : BUSINESS_FIELDS
  return { form: next, filled: names.filter((name) => !hidden.includes(name)) }
}

/** What Read with AI did, in one line. */
export function readingWords(filled: number, dropped: number): string {
  if (!filled) return 'The AI found nothing to fill in.'
  return `AI read ${filled} ${filled === 1 ? 'field. Check it' : 'fields. Check them'}.${dropped ? ` ${dropped} left out: not in the text.` : ''}`
}

/** True when the form differs from where it started. */
export function newContactDirty(form: NewContactForm, start: NewContactForm): boolean {
  return form.type !== start.type || (form.type === 'client' && form.clientKind !== start.clientKind) || (Object.keys(EMPTY_FIELDS) as NewContactField[]).some((name) => form.fields[name].trim() !== start.fields[name].trim())
}

/** What must be put right before the save, or null. */
export function newContactProblem(form: NewContactForm): string | null {
  const { fields } = form
  if (isBusinessForm(form)) {
    if (!fields.legalName.trim()) return 'Business name is required.'
  } else {
    if (!fields.firstName.trim()) return 'First name is required.'
    if (!fields.lastName.trim()) return 'Last name is required.'
  }
  const email = validateEmailAddress(fields.email)
  if (!email.ok) return email.message ?? 'Email format is invalid.'
  const phone = normalizePhoneNumber(fields.phone)
  if (!phone.ok) return phone.message ?? 'Phone is invalid.'
  const second = normalizePhoneNumber(fields.phoneSecondary)
  if (!second.ok) return `Phone 2: ${second.message ?? 'Phone is invalid.'}`
  if (websiteAddress(fields.website) === null) return 'Website must be a web address, for example example.com.'
  if (usStateCode(fields.state) === null) return 'State must be a U.S. state, for example TX.'
  return null
}

/** The address and contact details every body shares; empty fields are left out. */
function sharedBody({ fields }: NewContactForm) {
  const kept = (value: string) => value.trim() || undefined
  return {
    email: validateEmailAddress(fields.email).value || undefined,
    phone: normalizePhoneNumber(fields.phone).value || undefined,
    phoneSecondary: normalizePhoneNumber(fields.phoneSecondary).value || undefined,
    website: websiteAddress(fields.website) || undefined,
    addressLine1: kept(fields.addressLine1),
    addressLine2: kept(fields.addressLine2),
    city: kept(fields.city),
    state: usStateCode(fields.state) || undefined,
    postalCode: kept(fields.postalCode),
  }
}

/** The person's names; empty ones are left out. */
function personNames({ fields }: NewContactForm) {
  return { firstName: fields.firstName.trim(), middleName: fields.middleName.trim() || undefined, lastName: fields.lastName.trim(), suffix: fields.suffix.trim() || undefined }
}

/** The body for `POST /v1/contacts` (a person, a business or a client), with the duplicate check. */
export function newContactBody(form: NewContactForm, approvedContactIds: string[]): ContactCreateBody {
  const shared = { ...sharedBody(form), notes: form.fields.notes.trim() || undefined, createClient: form.type === 'client', duplicateCheck: { approvedContactIds } }
  return isBusinessForm(form)
    ? { kind: 'entity', legalName: form.fields.legalName.trim(), entitySubtype: form.fields.entitySubtype || 'unknown', ...shared }
    : { kind: 'individual', ...personNames(form), ...shared }
}

/** The body for `POST /v1/leads` (a new person), with the duplicate check. The notes go where Create Lead puts them. */
export function newLeadBody(form: NewContactForm, approvedContactIds: string[]): LeadCreateBody {
  return { person: { ...personNames(form), ...sharedBody(form), duplicateCheck: { approvedContactIds } }, inquirySummary: form.fields.notes.trim() || undefined }
}

/** One contact that may be the same one. */
export interface PossibleDuplicate {
  contact: KRContactRecord
  /** What is the same; empty for a similar name. */
  reasons: ContactDuplicateReason[]
  /** For a similar name: how alike ("82% name match"). */
  evidence?: string
}

/** What the check found (see the file comment). */
export interface DuplicatesFound {
  exact: PossibleDuplicate[]
  similar: PossibleDuplicate[]
}

/** What a duplicate check looks for: the form's own, or another dialog's fields. */
export interface DuplicateSearch {
  kind: 'individual' | 'entity'
  firstName: string
  middleName: string
  lastName: string
  preferredName?: string
  legalName: string
  email: string
  phone: string
  phoneSecondary?: string
  /** True: similar names show as soon as one name is typed (Add contact and the lead dialog, as before). */
  early?: boolean
}

/**
 * Every contact that may already be this one (see the file comment).
 *
 * @param contacts - The browser's whole contact list.
 * @param indexes - Its match indexes (`buildContactFuzzyIndexes`), built once by the caller.
 */
export function findPossibleDuplicates(form: Pick<NewContactForm, 'type' | 'clientKind' | 'fields'>, contacts: readonly KRContactRecord[], indexes: ContactFuzzyIndexes): DuplicatesFound {
  return findDuplicatesOf({ ...form.fields, kind: isBusinessForm(form) ? 'entity' : 'individual' }, contacts, indexes)
}

/** The same check for any dialog's fields. */
export function findDuplicatesOf(search: DuplicateSearch, contacts: readonly KRContactRecord[], indexes: ContactFuzzyIndexes): DuplicatesFound {
  const { kind } = search
  const subject = { kind, firstName: search.firstName, lastName: search.lastName, preferredName: search.preferredName, legalName: search.legalName, emails: [search.email], phones: [search.phone, search.phoneSecondary] }
  const exact = contacts
    .map((contact) => ({
      contact,
      reasons: contactDuplicateReasons(subject, { kind: contact.kind, firstName: contact.firstName, lastName: contact.lastName, preferredName: contact.preferredName, legalName: contact.displayName, emails: [contact.email], phones: [contact.phone, contact.phoneSecondary] }),
    }))
    .filter((match) => match.reasons.length)
    .sort((left, right) => right.reasons.length - left.reasons.length)
    .slice(0, 50)
  const named = kind === 'entity' ? search.legalName.trim().length >= 2 : search.early ? [search.firstName, search.lastName].some((name) => name.trim().length >= 2) : Boolean(search.firstName.trim() && search.lastName.trim())
  if (!named) return { exact, similar: [] }
  const listed = new Set(exact.map((match) => match.contact.id))
  const query = buildContactMatchQuery({ kind, displayName: search.legalName, firstName: search.firstName, middleName: search.middleName, lastName: search.lastName, email: '', phone: '' })
  const similar = findContactMatches(query, contacts, indexes, { autoThreshold: 0.9, reviewThreshold: 0.55, maxCandidates: 5 })
    .filter((match) => match.result.decision !== 'NO_MATCH' && !listed.has(match.contact.id))
    .slice(0, 5)
    .map((match) => ({ contact: match.contact, reasons: [], evidence: matchEvidenceLabel(match.score, match.result.subScores) }))
  return { exact, similar }
}

const REASON_WORDS: Record<ContactDuplicateReason, string> = { email: 'email', phone: 'phone', name: 'name' }

/** "Same email · Client 077 · ann@example.com": why a match is shown and who it is, in one line. */
export function duplicateMatchWords({ contact, evidence, reasons }: PossibleDuplicate): string {
  const kind = contact.isClient ? `Client ${contact.clientNumber ?? ''}`.trim() : contact.kind === 'entity' ? 'Business' : 'Non-client'
  return [reasons.length ? duplicateReasonWords(reasons) : (evidence ?? 'Similar name'), kind, contact.email, contact.phone].filter(Boolean).join(' · ')
}

/** "Same email and phone", or "Similar name". */
export function duplicateReasonWords(reasons: readonly ContactDuplicateReason[]): string {
  if (!reasons.length) return 'Similar name'
  const words = reasons.map((reason) => REASON_WORDS[reason])
  return `Same ${words.length > 1 ? `${words.slice(0, -1).join(', ')} and ${words.at(-1)}` : words[0]}`
}
