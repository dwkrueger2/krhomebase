// file: apps/api/src/features/contact-edits/rules.ts
/**
 * Contact edits: create a contact, save the edit card, and open, renumber or close a contact's client account.
 * Ported from the old `kr-api-v1/contacts` POST and PATCH and `kr-api-v1/clients` GET, POST and PATCH
 * (plan stage 1d-3). The rules are the old ones; what changed is how a save reaches the database.
 *
 * Kept from the old routes:
 *  - Names: an individual needs a first and last name, an entity a legal name. Display name is the preferred name,
 *    or "First Last".
 *  - Email is stored lower-case; phones as `(555) 010-0000` (`+1 (…)` for 11 digits starting with 1).
 *  - SSN: the last four digits are kept in `ssn_last4`. EIN: likewise `ein_last4`.
 *  - Enum fields fall back to a safe value (`unknown`, `active`) instead of failing.
 *  - Edit card: one primary email, office phone, second phone and fax; clearing a value ends that row
 *    (`valid_to`, `is_primary` 0). The primary address is updated, or created with its link.
 *  - Related contacts (individuals) and point of contact, registered agent and related contacts (entities) are a
 *    "replace set": rows no longer chosen are ended, earlier rows chosen again are restored, new ones inserted.
 *    Every chosen person must exist.
 *  - Optimistic save: `expectedUpdatedAt` must equal the contact's current `updatedAt` (the same aggregate the
 *    list shows), else 409 `CONTACT_CONFLICT`.
 *  - Login email: when the person has one linked login account, the contact email is that account's email.
 *    Only a super admin or the account owner may change it; the owner must confirm (they are signed out); the new
 *    address must be free (compared ignoring case). Two linked accounts: 409, nothing saved.
 *  - New public codes: ICID/ECID are 7 characters, letters and digits with at least one of each (crud Worker
 *    rule). On the rare clash the whole save is retried with a new code, up to 8 times.
 *  - Client numbers: positive whole numbers, at least 3 digits (`7` becomes `007`). Next number: highest + 1.
 *    A new client gets its General Matter `<number>.0` and the matter's primary client party. Renumbering a
 *    client renames its General Matter too.
 *
 * Changed:
 *  - Each save is one database batch with its audit rows: all of it is kept or none of it (old: many separate
 *    crud Worker calls, each audited afterwards).
 *  - Saving related contacts no longer resets the label of a relationship that was already current (the old
 *    code rewrote a "Spouse" row to "Related contact" on every save). Only new or restored rows get that label.
 *  - An entity's contact methods use `use_context = 'general'` on update as on create (the old update used
 *    `business`, which the table refuses).
 *  - Creating a contact with a client account is one call (`createClient`).
 *  - A new contact may carry a second phone and a website (API patch 86; the edit card saves the website too).
 *  - A new contact may carry its address, and may ask for the duplicate check (`duplicateCheck`): a contact with the
 *    same email, phone or name refuses the save (409 `CONTACT_POSSIBLE_DUPLICATE`, ids and reasons only) until the
 *    person approves it (API patch 86; the rule is contracts `contactDuplicates.ts`).
 */

import { clientStageOf, CONTACT_POSSIBLE_DUPLICATE, contactDuplicateReasons, RELATIONSHIP_TYPE_INFO, relationshipFits, relationshipLabel, relationshipTypeOfRole, websiteAddress, type ContactDuplicateMatch, type ContactDuplicateSubject } from '@krhomebase/contracts'
import type { ClientStatusBody, ClientStatusData, ContactAddressType, ContactCreateBody, ContactCreateData, ContactPhoneKind, ContactUpdateBody, LinkTypeBody, LinkTypeData, LinkTypeParams, RelatedLinkInput, UntypedLinksData } from '@krhomebase/contracts'
import type { AddressFields, AddressLinkRow, ClientRow, ContactEditQueries, ContactKind, EntityContactRow, MethodRow, NewMethod, RelationshipRow, RelationshipSide } from './queries.ts'
import { ADDITIONAL_PHONE_LABEL, addressTypeLookupId, contactMethodSlots, otherEmailRows, otherPhoneRows, PHONE_KIND_LABEL, phoneKindOfLabel, RELATIONSHIP_SIDE_REMOVED_LOOKUP_ID } from '../contacts/rules.ts'
import { isFirmOffice } from '../billing/office.ts'
import { linkChanges, occupationOf, pairStore, roleStore } from './links.ts'
import { builtInProfile, readFirmProfile } from '../firm/rules.ts'

// ----------------------------------------------------------------------------------------------------------
// Errors

/** A refused save. `code` is the error code the route returns; `status` its HTTP status. */
export class ContactEditError extends Error {
  constructor(
    readonly code: string,
    readonly status: 403 | 404 | 409 | 422,
    message: string,
    /** `error.details` of the reply (the duplicate check's matches); left out otherwise. */
    readonly details?: unknown,
  ) {
    super(message)
  }
}

// ----------------------------------------------------------------------------------------------------------
// Constants (unchanged from the old routes and the crud Worker)

const ENTITY_SUBTYPES = new Set(['llc', 'corporation', 'partnership', 'trust', 'estate', 'nonprofit', 'government', 'sole_prop', 'unknown'])
const ENTITY_STATUSES = new Set(['active', 'inactive', 'dissolved', 'forfeited', 'reinstated', 'pending'])
const BOI_STATUSES = new Set(['filed', 'not_required', 'pending', 'unknown', 'exempt'])
const PARTNERSHIP_TYPES = new Set(['lp', 'llp', 'gp', 'lllp'])
const MANAGEMENT_STRUCTURES = new Set(['member_managed', 'manager_managed', 'board_managed', 'unknown'])

// See the lookup table as described in Schema 9.0: docs/Schema_9.0/table_lookup.html (section "How KR Homebase uses this table").
// Rows of the choice lists `entity_contact_role` and `relationship_type`.
export const RELATED_CONTACT_LOOKUP_ID = 'lk_relationship_related_contact'
export const ENTITY_ROLE_PRINCIPAL = 'lk_entity_contact_role_principal'
export const ENTITY_ROLE_REGISTERED_AGENT = 'lk_entity_contact_role_registered_agent'
export const ENTITY_ROLE_RELATED = 'lk_entity_contact_role_related_contact'

const CLIENT_NUMBER_MIN_DIGITS = 3
const PUBLIC_CODE_LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
const PUBLIC_CODE_DIGITS = '0123456789'
const PUBLIC_CODE_ALPHABET = PUBLIC_CODE_LETTERS + PUBLIC_CODE_DIGITS
const PUBLIC_CODE_LENGTH = 7
const PUBLIC_CODE_MAX_ATTEMPTS = 8

// ----------------------------------------------------------------------------------------------------------
// Small helpers

/** Trimmed text, or null when empty. */
export function clean(value: string | null | undefined): string | null {
  const trimmed = typeof value === 'string' ? value.trim() : ''
  return trimmed ? trimmed : null
}

/** The label of a second email row (API patch 129). Older second rows keep their own label ("Primary email"). */
const SECONDARY_EMAIL_LABEL = 'Secondary email'
/** The label of an email after the first two (API patch 129). */
const ADDITIONAL_EMAIL_LABEL = 'Additional email'

/** True when two emails are the same address (case and spaces ignored); an empty one is never the same. */
function sameEmail(left: string | null | undefined, right: string | null | undefined): boolean {
  const a = normalizeEmail(left)
  return Boolean(a) && a === normalizeEmail(right)
}

/** Lower-case email, or null. */
export function normalizeEmail(value: string | null | undefined): string | null {
  const text = clean(value)
  return text ? text.toLowerCase() : null
}

/** The label of a saved website. */
const WEBSITE_LABEL = 'Website'

/** The website as saved, or null when none was given; a value that is not a web address is refused (API patch 86). */
function requireWebsite(value: string | null | undefined): string | null {
  const address = websiteAddress(value)
  if (address === null) throw new ContactEditError('VALIDATION_INVALID_WEBSITE', 422, 'The website is not a web address, for example example.com.')
  return address || null
}

/** A phone as `(555) 010-0000`, `+1 (555) 010-0000` or `+44 (…)`; other text kept as typed; null when no digits. */
export function normalizePhone(value: string | null | undefined): string | null {
  const text = clean(value)
  if (!text) return null
  const digits = text.replace(/\D/g, '')
  if (!digits) return null
  if (digits.length === 10) return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`
  if (digits.length === 11 && digits.startsWith('1')) return `+1 (${digits.slice(1, 4)}) ${digits.slice(4, 7)}-${digits.slice(7)}`
  if (digits.length > 10) {
    const local = digits.slice(-10)
    return `+${digits.slice(0, -10)} (${local.slice(0, 3)}) ${local.slice(3, 6)}-${local.slice(6)}`
  }
  return text
}

/** The value when it is in the allowed set (case-insensitive), else the fallback. */
export function enumOrFallback(value: string | null | undefined, allowed: ReadonlySet<string>, fallback: string): string {
  const normalized = clean(value)?.toLowerCase()
  return normalized && allowed.has(normalized) ? normalized : fallback
}

/** Preferred name, or "First Last". */
export function individualDisplayName(firstName: string, lastName: string, preferredName?: string | null): string {
  return preferredName || `${firstName} ${lastName}`.trim()
}

/** A positive whole number with at least three digits (`7` → `007`), or null. */
export function normalizeClientNumber(value: string | null | undefined): string | null {
  const raw = typeof value === 'string' ? value.trim() : ''
  if (!/^\d+$/.test(raw)) return null
  const numeric = BigInt(raw)
  if (numeric < 1n) return null
  return numeric.toString().padStart(CLIENT_NUMBER_MIN_DIGITS, '0')
}

/** The highest existing client number plus one (unchanged rule), at least 3 digits. */
export function nextClientNumber(existing: readonly string[]): string {
  let candidate = 1n
  for (const value of existing) {
    const normalized = normalizeClientNumber(value)
    if (!normalized) continue
    const numeric = BigInt(normalized)
    if (numeric >= candidate) candidate = numeric + 1n
  }
  return candidate.toString().padStart(CLIENT_NUMBER_MIN_DIGITS, '0')
}

function randomIndex(maxExclusive: number): number {
  const limit = 256 - (256 % maxExclusive)
  const bytes = new Uint8Array(1)
  for (;;) {
    crypto.getRandomValues(bytes)
    if (bytes[0]! < limit) return bytes[0]! % maxExclusive
  }
}

/** A 7-character public code (ICID, ECID) with at least one letter and one digit, as the crud Worker made them. */
export function generatePublicCode(): string {
  const characters = [PUBLIC_CODE_LETTERS[randomIndex(PUBLIC_CODE_LETTERS.length)]!, PUBLIC_CODE_DIGITS[randomIndex(PUBLIC_CODE_DIGITS.length)]!]
  while (characters.length < PUBLIC_CODE_LENGTH) characters.push(PUBLIC_CODE_ALPHABET[randomIndex(PUBLIC_CODE_ALPHABET.length)]!)
  for (let index = characters.length - 1; index > 0; index -= 1) {
    const swap = randomIndex(index + 1)
    ;[characters[index], characters[swap]] = [characters[swap]!, characters[index]!]
  }
  return characters.join('')
}

export function isUniqueClash(error: unknown, table: string, column: string): boolean {
  const message = error instanceof Error ? error.message : String(error)
  return message.includes(`UNIQUE constraint failed: ${table}.${column}`) || message.includes(`${table}_${column}`)
}

const newId = (prefix: string) => `${prefix}_${crypto.randomUUID()}`

/** Who is saving, from the checked session. */
export type Actor = { userId: string; email: string; role: string; requestId: string }

function auditFor(q: ContactEditQueries, actor: Actor, action: string, targetTable: string, targetId: string, newJson?: unknown, clientId?: string | null) {
  return q.audit({
    requestId: actor.requestId,
    actorUserId: actor.userId,
    actorEmail: actor.email,
    actorRole: actor.role,
    resource: 'contacts',
    action,
    targetTable,
    targetId,
    clientId: clientId ?? null,
    newJson,
  })
}

// ----------------------------------------------------------------------------------------------------------
// Create

/** The statements that open a client account with its General Matter. Shared by create and client status. */
function clientAccountStatements(
  q: ContactEditQueries,
  actor: Actor,
  kind: ContactKind,
  contactId: string,
  clientNumber: string,
  displayName: string,
  prospectStatus: string,
  now: string,
  officeId: string | null = null,
  proposalSentAt: string | null = null,
) {
  const clientId = newId('cli')
  const matterId = `mat_${crypto.randomUUID()}`
  return {
    clientId,
    matterId,
    statements: [
      q.insertClient({ id: clientId, clientNumber, clientType: kind, contactId, displayName, prospectStatus, createdByUserId: actor.userId, officeId, proposalSentAt, now }),
      q.insertGeneralMatter(matterId, clientNumber, actor.userId, now),
      q.insertPrimaryClientParty(`mpa_${crypto.randomUUID()}`, matterId, clientId, now),
      auditFor(q, actor, 'CREATE', 'client', clientId, { clientNumber, clientType: kind, generalMatterNumber: `${clientNumber}.0`, ...(officeId ? { officeId } : {}) }, clientId),
    ],
  }
}

/**
 * A date of death as saved: YYYY-MM-DD, a real date, not after today; null for empty (API patch 116, migration 137).
 * Anything else refuses the save (422 VALIDATION_INVALID_DATE_OF_DEATH).
 */
export function dateOfDeathValue(value: string | null | undefined, now: string): string | null {
  const text = clean(value)
  if (!text) return null
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(text) ? new Date(`${text}T00:00:00Z`) : null
  if (!parsed || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== text || text > now.slice(0, 10)) {
    throw new ContactEditError('VALIDATION_INVALID_DATE_OF_DEATH', 422, 'Enter the date of death as a real date, not after today.')
  }
  return text
}

/**
 * The checked statements of a new client account, for a caller that saves them with its own (Proposal Sent, docs/28):
 * the number sent, else the next free one.
 */
export async function newClientAccount(
  q: ContactEditQueries,
  actor: Actor,
  account: { kind: ContactKind; contactId: string; clientNumber?: string; displayName: string; prospectStatus: string; proposalSentAt?: string; now: string },
) {
  const sent = clean(account.clientNumber)
  const requested = sent ? normalizeClientNumber(sent) : null
  if (sent && !requested) throw new ContactEditError('VALIDATION_INVALID_CLIENT_NUMBER', 422, 'Client number must be a positive whole number.')
  const clientNumber = requested ?? nextClientNumber(await q.allClientNumbers())
  await requireFreeClientNumber(q, clientNumber, null)
  return { clientNumber, ...clientAccountStatements(q, actor, account.kind, account.contactId, clientNumber, account.displayName, account.prospectStatus, account.now, null, account.proposalSentAt ?? null) }
}

/** Throws when a client number is not free. */
async function requireFreeClientNumber(q: ContactEditQueries, clientNumber: string, exceptClientId: string | null): Promise<void> {
  const assigned = (await q.clientsByNumber(clientNumber)).find((row) => row.id !== exceptClientId)
  if (assigned) throw new ContactEditError('VALIDATION_CLIENT_NUMBER_ALREADY_ASSIGNED', 422, `Client number ${clientNumber} is already assigned to ${assigned.display_name}.`)
}

/**
 * The existing contacts that look like this new one, most reasons first. Reads two lists (names, current emails and
 * phones) and compares them with the shared rule; writes nothing.
 */
export async function findDuplicateContacts(q: ContactEditQueries, subject: ContactDuplicateSubject): Promise<ContactDuplicateMatch[]> {
  const { contacts, methods } = await q.duplicateCandidates()
  const valuesOf = new Map<string, { emails: string[]; phones: string[] }>()
  for (const method of methods) {
    const key = `${method.kind}:${method.contact_id}`
    const values = valuesOf.get(key) ?? { emails: [], phones: [] }
    ;(method.contact_type === 'email' ? values.emails : values.phones).push(method.value)
    valuesOf.set(key, values)
  }
  return contacts
    .map((row) => ({
      contactId: row.id,
      reasons: contactDuplicateReasons(subject, {
        kind: row.kind,
        firstName: row.first_name,
        lastName: row.last_name,
        preferredName: row.preferred_name,
        legalName: row.legal_name,
        ...valuesOf.get(`${row.kind}:${row.id}`),
      }),
    }))
    .filter((match) => match.reasons.length > 0)
    .sort((a, b) => b.reasons.length - a.reasons.length)
    .slice(0, 50)
}

/**
 * Rows saved in the same batch as a new contact (API patch 111): the person's lead, so a person is never saved without
 * the lead asked for. Built again on each try, so a code it chooses (the LCID) is chosen again after a clash.
 */
export interface ContactCreateExtra {
  /** The statements for this try, for the new contact `contactId`. */
  statements(contactId: string, now: string): Promise<D1PreparedStatement[]>
  /**
   * A line for the new contact's notes on this try, after any notes sent (API patch 113: the lead's "See Lead L012", so
   * the person points to the lead that holds the inquiry). Read after `statements`.
   */
  contactNote?(): string | null
  /** True when the batch failed because of a code these rows chose (a taken LCID): try again. */
  retryOn(error: unknown): boolean
  /** The refusal when every try clashed on such a code. */
  exhausted(): Error
}

/**
 * The new contact's addresses (API patch 111): the first address, then `otherAddresses`, empty ones left out. The first
 * one saved is the primary, so with no first address the first of the others becomes it. New addresses only.
 */
function newContactAddressStatements(q: ContactEditQueries, actor: Actor, kind: ContactKind, contactId: string, body: ContactCreateBody, now: string): D1PreparedStatement[] {
  const addresses = [
    { fields: addressFieldsOf(body), addressType: body.addressType },
    ...(body.otherAddresses ?? []).map((entry) => ({ fields: addressFieldsOf(entry), addressType: entry.addressType })),
  ].filter((address) => Object.values(address.fields).some(Boolean))
  return addresses.flatMap((address, index) => newAddressStatements(q, actor, kind, contactId, address.fields, now, address.addressType, index === 0 ? 1 : 0))
}

/**
 * Creates an individual or entity with its email, phones, fax, website and addresses, and, when asked, its client
 * account and General Matter. One batch; retried with a new ICID/ECID if the code clashes. With `duplicateCheck`, a
 * contact that looks the same and is not in its approved list refuses the save (409 `CONTACT_POSSIBLE_DUPLICATE`).
 *
 * API patch 111 (docs/17, stage "The API saves a whole new contact in one save"): every field the edit card saves is
 * saved here too, in the same batch: a person's title, date of birth and Social Security number; a business's EIN,
 * formation and compliance fields, point of contact and registered agent; related contacts; more addresses; the new
 * client's Default office. `extra` adds rows to the same batch (the person's lead, `leads/rules.ts`), so the contact
 * and its lead are kept together or not at all.
 */
export async function createContact(q: ContactEditQueries, body: ContactCreateBody, actor: Actor, extra?: ContactCreateExtra): Promise<ContactCreateData> {
  const kind = body.kind
  const firstName = clean(body.firstName)
  const lastName = clean(body.lastName)
  const legalName = clean(body.legalName)
  if (kind === 'individual' && !firstName) throw new ContactEditError('VALIDATION_MISSING_FIRST_NAME', 422, 'First name is required.')
  if (kind === 'individual' && !lastName) throw new ContactEditError('VALIDATION_MISSING_LAST_NAME', 422, 'Last name is required.')
  if (kind === 'entity' && !legalName) throw new ContactEditError('VALIDATION_MISSING_LEGAL_NAME', 422, 'Legal name is required.')
  if (body.lead && kind !== 'individual') throw new ContactEditError('VALIDATION_LEAD_NEEDS_PERSON', 422, 'Only a person can be a lead.')
  // The route gives the lead's rows (`createContactWithLead`); a lead asked for and not saved would be lost silently.
  if (body.lead && !extra) throw new Error('createContact: a lead was asked for without its rows')
  if ((body.otherAddresses ?? []).some((entry) => clean(entry.id))) {
    throw new ContactEditError('VALIDATION_ADDRESS_NOT_FOUND', 422, 'A new contact holds no addresses yet: send more addresses without an id.')
  }
  if ((body.otherPhones ?? []).some((entry) => clean(entry.id))) {
    throw new ContactEditError('VALIDATION_PHONE_NOT_FOUND', 422, 'A new contact holds no phones yet: send more phones without an id.')
  }
  if ((body.otherEmails ?? []).some((entry) => clean(entry.id))) {
    throw new ContactEditError('VALIDATION_EMAIL_NOT_FOUND', 422, 'A new contact holds no emails yet: send more emails without an id.')
  }

  const preferredName = clean(body.preferredName)
  const displayName = kind === 'individual' ? individualDisplayName(firstName!, lastName!, preferredName) : legalName!

  let clientNumber: string | null = null
  if (body.createClient) {
    const requested = clean(body.clientNumber)
    clientNumber = requested ? normalizeClientNumber(requested) : nextClientNumber(await q.allClientNumbers())
    if (!clientNumber) throw new ContactEditError('VALIDATION_INVALID_CLIENT_NUMBER', 422, 'Client number must be a positive whole number.')
    await requireFreeClientNumber(q, clientNumber, null)
  }
  const officeId = await checkedNewClientOffice(q, clean(body.officeId), Boolean(clientNumber))

  const email = normalizeEmail(body.email)
  // API patch 129: a second email; the same address as the first is not saved twice.
  const emailSecondaryValue = normalizeEmail(body.emailSecondary)
  const emailSecondary = emailSecondaryValue && emailSecondaryValue !== email ? emailSecondaryValue : null
  // API patch 129: the emails after the first two, empty ones and repeats left out.
  const moreEmails = distinctEmails((body.otherEmails ?? []).map((entry) => entry.email), [email, emailSecondary])
  const phone = normalizePhone(body.phone)
  const phoneSecondary = normalizePhone(body.phoneSecondary)
  const fax = normalizePhone(body.fax)
  // API patch 128: the phones after the first two, empty ones left out.
  const morePhones = (body.otherPhones ?? []).flatMap((entry) => {
    const value = normalizePhone(entry.phone)
    return value ? [{ value, phoneKind: entry.phoneKind ?? null }] : []
  })
  const website = requireWebsite(body.website)
  if (body.duplicateCheck) {
    const approved = new Set(body.duplicateCheck.approvedContactIds)
    const matches = (await findDuplicateContacts(q, { kind, firstName, lastName, preferredName, legalName, emails: [email, emailSecondary, ...moreEmails], phones: [phone, phoneSecondary, ...morePhones.map((entry) => entry.value)] })).filter((match) => !approved.has(match.contactId))
    if (matches.length) throw new ContactEditError(CONTACT_POSSIBLE_DUPLICATE, 409, 'A contact with the same email, phone or name already exists.', { matches })
  }
  // `relatedLinks` (docs/28) takes the place of both id lists.
  const relatedIds = body.relatedLinks ? [] : idSet(body.relatedContactIds ?? [])
  const pointOfContactId = kind === 'entity' ? clean(body.pointOfContactId) : null
  const registeredAgentId = kind === 'entity' ? clean(body.registeredAgentId) : null
  // Every chosen person must exist; refused here, before anything is saved.
  await requireIndividuals(q, idSet([...relatedIds, pointOfContactId, registeredAgentId]))
  // API patch 127: a person's businesses; refused here too, before anything is saved. A business has none.
  const relatedEntityIds = kind === 'individual' && !body.relatedLinks ? idSet(body.relatedEntityIds ?? []) : []
  await requireEntities(q, relatedEntityIds)
  const contactId = newId(kind === 'individual' ? 'ind' : 'ent')

  for (let attempt = 1; attempt <= PUBLIC_CODE_MAX_ATTEMPTS; attempt += 1) {
    const now = new Date().toISOString()
    const recordCode = generatePublicCode()
    const statements: D1PreparedStatement[] = []
    // The extra rows are chosen first (the lead's LCID), so the contact's notes can name them; they are saved last,
    // after the contact they point to (API patch 113).
    const extraStatements = extra ? await extra.statements(contactId, now) : []
    const notes = [clean(body.notes), extra?.contactNote?.() ?? null].filter(Boolean).join('\n\n') || null
    if (kind === 'individual') {
      const ssn = clean(body.ssn)
      const ssnDigits = ssn?.replace(/\D/g, '') ?? ''
      statements.push(
        q.insertIndividual({
          id: contactId,
          icid: recordCode,
          firstName: firstName!,
          middleName: clean(body.middleName),
          lastName: lastName!,
          suffix: clean(body.suffix),
          preferredName,
          isAttorney: body.isAttorney ? 1 : 0,
          notes,
          titlePrefix: clean(body.titlePrefix),
          dob: clean(body.dob),
          ssn,
          ssnLast4: ssnDigits.length >= 4 ? ssnDigits.slice(-4) : null,
          now,
        }),
      )
      // A person entered after they died (an estate's decedent; API patch 116).
      const dateOfDeath = dateOfDeathValue(body.dateOfDeath, now)
      if (dateOfDeath) statements.push(q.setDateOfDeath(contactId, dateOfDeath, now))
    } else {
      const entitySubtype = enumOrFallback(body.entitySubtype, ENTITY_SUBTYPES, 'llc')
      const ein = clean(body.ein)
      statements.push(
        q.insertEntity({
          id: contactId,
          ecid: recordCode,
          legalName: legalName!,
          entitySubtype,
          // The legacy column predates `unknown`; new rows fill both (unchanged).
          entitySubtypeLegacy: entitySubtype === 'unknown' ? 'llc' : entitySubtype,
          ein,
          einLast4: ein?.replace(/\D/g, '').slice(-4) || null,
          stateOfFormation: clean(body.stateOfFormation)?.toUpperCase() ?? null,
          entityStatus: enumOrFallback(body.entityStatus, ENTITY_STATUSES, 'active'),
          boiStatus: enumOrFallback(body.boiStatus, BOI_STATUSES, 'unknown'),
          notes,
          partnershipType: clean(body.partnershipType) ? enumOrFallback(body.partnershipType, PARTNERSHIP_TYPES, 'lp') : null,
          managementStructure: clean(body.managementStructure) ? enumOrFallback(body.managementStructure, MANAGEMENT_STRUCTURES, 'unknown') : null,
          formationDate: clean(body.formationDate),
          sosFileNumber: clean(body.sosFileNumber),
          stateTaxpayerNumber: clean(body.stateTaxpayerNumber),
          xtNumber: clean(body.xtNumber),
          registeredAgentName: clean(body.registeredAgentName),
          boiConfirmationNumber: clean(body.boiConfirmationNumber),
          now,
        }),
      )
    }
    // The audit row never carries the SSN or date of birth.
    statements.push(auditFor(q, actor, 'CREATE', kind, contactId, { kind, displayName, recordCode }))

    let contactMethodCount = 0
    const methodBase = { contactId, useContext: kind === 'individual' ? 'client_contact' : 'general', isPrimary: 1 as const, now }
    if (email) {
      const id = newId(kind === 'individual' ? 'icm' : 'ecm')
      statements.push(q.insertMethod(kind, { ...methodBase, id, contactType: 'email', value: email, label: 'Primary email', canText: 0 }), auditFor(q, actor, 'CREATE', `${kind}_contact_method`, id))
      contactMethodCount += 1
    }
    if (emailSecondary) {
      const id = newId(kind === 'individual' ? 'icm' : 'ecm')
      statements.push(q.insertMethod(kind, { ...methodBase, isPrimary: 0, id, contactType: 'email', value: emailSecondary, label: SECONDARY_EMAIL_LABEL, canText: 0 }), auditFor(q, actor, 'CREATE', `${kind}_contact_method`, id))
      contactMethodCount += 1
    }
    if (phone) {
      const id = newId(kind === 'individual' ? 'icm' : 'ecm')
      // API patch 110: the phone's kind, when given, is its label.
      statements.push(q.insertMethod(kind, { ...methodBase, id, contactType: 'phone', value: phone, label: body.phoneKind ? PHONE_KIND_LABEL[body.phoneKind] : 'Primary phone', canText: 1 }), auditFor(q, actor, 'CREATE', `${kind}_contact_method`, id))
      contactMethodCount += 1
    }

    // API patch 86: a second phone (the additional slot) and a website, saved like the first two.
    if (phoneSecondary) {
      const id = newId(kind === 'individual' ? 'icm' : 'ecm')
      statements.push(q.insertMethod(kind, { ...methodBase, isPrimary: 0, id, contactType: 'phone', value: phoneSecondary, label: body.phoneSecondaryKind ? PHONE_KIND_LABEL[body.phoneSecondaryKind] : ADDITIONAL_PHONE_LABEL, canText: 1 }), auditFor(q, actor, 'CREATE', `${kind}_contact_method`, id))
      contactMethodCount += 1
    }
    // API patch 129: more emails, each a little later than the one before, so the read keeps their order.
    moreEmails.forEach((value, at) => {
      const id = newId(kind === 'individual' ? 'icm' : 'ecm')
      statements.push(q.insertMethod(kind, { ...methodBase, isPrimary: 0, id, contactType: 'email', value, label: ADDITIONAL_EMAIL_LABEL, canText: 0, now: laterBy(now, at + 1) }), auditFor(q, actor, 'CREATE', `${kind}_contact_method`, id))
      contactMethodCount += 1
    })
    // API patch 128: more phones, each a little later than the one before, so the read keeps their order.
    morePhones.forEach((entry, at) => {
      const id = newId(kind === 'individual' ? 'icm' : 'ecm')
      statements.push(q.insertMethod(kind, { ...methodBase, isPrimary: 0, id, contactType: 'phone', value: entry.value, label: entry.phoneKind ? PHONE_KIND_LABEL[entry.phoneKind] : ADDITIONAL_PHONE_LABEL, canText: 1, now: laterBy(now, at + 1) }), auditFor(q, actor, 'CREATE', `${kind}_contact_method`, id))
      contactMethodCount += 1
    })
    // API patch 111: the fax, saved as the edit card saves it.
    if (fax) {
      const id = newId(kind === 'individual' ? 'icm' : 'ecm')
      statements.push(q.insertMethod(kind, { ...methodBase, id, contactType: 'fax', value: fax, label: 'Primary fax', canText: 0 }), auditFor(q, actor, 'CREATE', `${kind}_contact_method`, id))
      contactMethodCount += 1
    }
    if (website) {
      const id = newId(kind === 'individual' ? 'icm' : 'ecm')
      statements.push(q.insertMethod(kind, { ...methodBase, id, contactType: 'web', value: website, label: WEBSITE_LABEL, canText: 0 }), auditFor(q, actor, 'CREATE', `${kind}_contact_method`, id))
      contactMethodCount += 1
    }

    statements.push(...newContactAddressStatements(q, actor, kind, contactId, body, now))

    // API patch 111: related contacts, and a business's point of contact and registered agent, by the edit card's rules.
    if (kind === 'individual' && relatedIds.length) statements.push(...(await individualRelationshipStatements(q, actor, contactId, relatedIds, [], now)))
    // API patch 127: a new person's businesses (Related Entities), linked as Related Contact.
    if (kind === 'individual' && relatedEntityIds.length) statements.push(...(await personEntityStatements(q, actor, contactId, relatedEntityIds, now)))
    if (kind === 'entity' && (relatedIds.length || pointOfContactId || registeredAgentId)) {
      statements.push(...(await entityContactStatements(q, actor, contactId, pointOfContactId, registeredAgentId, relatedIds, now)))
    }

    if (body.relatedLinks?.length) statements.push(...(await relatedLinkStatements(q, actor, kind, contactId, body.relatedLinks, [], now)))

    let clientId: string | null = null
    if (clientNumber) {
      const account = clientAccountStatements(q, actor, kind, contactId, clientNumber, displayName, 'engaged', now, officeId)
      clientId = account.clientId
      statements.push(...account.statements)
    }
    statements.push(...extraStatements)

    try {
      await q.run(statements)
    } catch (error) {
      if (isUniqueClash(error, kind, kind === 'individual' ? 'icid' : 'ecid') && attempt < PUBLIC_CODE_MAX_ATTEMPTS) continue
      if (clientNumber && isUniqueClash(error, 'client', 'client_number')) {
        throw new ContactEditError('VALIDATION_CLIENT_NUMBER_ALREADY_ASSIGNED', 422, `Client number ${clientNumber} was just taken. Try again.`)
      }
      if (extra?.retryOn(error)) {
        if (attempt < PUBLIC_CODE_MAX_ATTEMPTS) continue
        throw extra.exhausted()
      }
      throw error
    }
    return {
      contactId,
      kind,
      displayName,
      recordCode,
      contactMethodCount,
      clientId,
      clientNumber,
      generalMatterNumber: clientNumber ? `${clientNumber}.0` : null,
    }
  }
  throw new Error(`GENERATED_${kind === 'individual' ? 'ICID' : 'ECID'}_FAILED`)
}

/**
 * A new client's Default office (API patch 111): an office of the firm profile, as the Billing Overview's choice is
 * checked. Null when none is given. Refused without a client account, which is where the office is kept.
 */
async function checkedNewClientOffice(q: ContactEditQueries, officeId: string | null, opensClient: boolean): Promise<string | null> {
  if (!officeId) return null
  if (!opensClient) throw new ContactEditError('VALIDATION_OFFICE_NEEDS_CLIENT', 422, 'A Default office is kept on the client account: also open the client account (createClient).')
  const profile = readFirmProfile(await q.firmProfile()) ?? builtInProfile()
  if (!isFirmOffice(profile, officeId)) throw new ContactEditError('VALIDATION_OFFICE_UNKNOWN', 422, 'That office is not one of the firm\'s offices (Firm Settings, Firm Profile).')
  return officeId
}

// ----------------------------------------------------------------------------------------------------------
// Update

/**
 * One slot of the edit card: primary email, office phone (primary), second phone, fax, website. A phone's `phoneKind`
 * (API patch 110) is saved as its label (`PHONE_KIND_LABEL`); left out or null, the label stays (a new row gets Primary
 * phone or Additional phone, as before). A row whose label already says that kind (an imported "Mobile" row read as
 * cell) keeps its own words.
 */
function methodStatements(
  q: ContactEditQueries,
  actor: Actor,
  kind: ContactKind,
  contactId: string,
  rows: readonly MethodRow[],
  contactType: 'email' | 'phone' | 'fax' | 'web',
  rawValue: string | null | undefined,
  isPrimary: boolean,
  now: string,
  phoneKind?: ContactPhoneKind | null,
): D1PreparedStatement[] {
  // The current row for this slot, by the same rule the contacts read uses, so a saved value is read back in its slot
  // (FB-0012, API 1.2.0 patch 0). Before, the additional slot could pick the primary slot's row.
  const slots = contactMethodSlots(rows, contactType)
  const current = isPrimary ? slots.primary : slots.secondary
  const value = contactType === 'email' ? normalizeEmail(rawValue) : contactType === 'web' ? requireWebsite(rawValue) : normalizePhone(rawValue)

  const kindLabel = contactType === 'phone' && phoneKind ? PHONE_KIND_LABEL[phoneKind] : null
  if (current) {
    // A new kind only when the row's label does not already say it.
    const newLabel = kindLabel && value && phoneKindOfLabel(current.label) !== phoneKind ? kindLabel : null
    if (value === current.value && current.is_primary === (isPrimary ? 1 : 0) && !newLabel) return []
    return [
      q.updateMethod(kind, current.id, value ?? '', value ? (isPrimary ? 1 : 0) : 0, value ? null : now.slice(0, 10), now, newLabel),
      auditFor(q, actor, 'UPDATE', `${kind}_contact_method`, current.id, { contactType, ended: !value, ...(newLabel ? { phoneKind } : {}) }),
    ]
  }
  if (!value) return []
  const id = newId(kind === 'individual' ? 'icm' : 'ecm')
  const label = kindLabel ?? (contactType === 'email' ? (isPrimary ? 'Primary email' : SECONDARY_EMAIL_LABEL) : contactType === 'fax' ? 'Primary fax' : contactType === 'web' ? WEBSITE_LABEL : isPrimary ? 'Primary phone' : ADDITIONAL_PHONE_LABEL)
  const row: NewMethod = {
    id,
    contactId,
    contactType,
    value,
    label,
    useContext: kind === 'individual' ? 'client_contact' : 'general',
    // FB-0012 (API 1.2.0 patch 0): an Additional phone is saved as not primary. It was always saved as primary, so
    // the read (which shows only an unmarked row as the Cell phone) never showed it, and each save added another copy.
    isPrimary: isPrimary ? 1 : 0,
    canText: contactType === 'phone' ? 1 : 0,
    now,
  }
  return [q.insertMethod(kind, row), auditFor(q, actor, 'CREATE', `${kind}_contact_method`, id, { contactType })]
}

/** The address part of a create or edit body, cleaned; an empty field is null. */
function addressFieldsOf(body: Pick<ContactUpdateBody, 'addressLine1' | 'addressLine2' | 'city' | 'state' | 'postalCode'>): AddressFields {
  return {
    street1: clean(body.addressLine1),
    street2: clean(body.addressLine2),
    city: clean(body.city),
    state: clean(body.state)?.toUpperCase() ?? null,
    postalCode: clean(body.postalCode),
  }
}

async function addressStatements(q: ContactEditQueries, actor: Actor, kind: ContactKind, contactId: string, body: ContactUpdateBody, now: string): Promise<D1PreparedStatement[]> {
  const links = await q.addressLinksOf(kind, contactId)
  const currentLink = links.find((link) => !link.valid_to && link.is_primary === 1) ?? links.find((link) => !link.valid_to)
  const fields = addressFieldsOf(body)
  if (currentLink) {
    return [
      q.updateAddress(currentLink.address_id, fields, now),
      auditFor(q, actor, 'UPDATE', 'address', currentLink.address_id),
      ...addressTypeStatements(q, actor, kind, currentLink, body.addressType, now),
    ]
  }
  return newAddressStatements(q, actor, kind, contactId, fields, now, body.addressType)
}

/**
 * Says what an address the contact holds is (API patch 110): its link's `address_type_lookup_id`. Nothing when no type
 * is given or the link already names it.
 */
function addressTypeStatements(q: ContactEditQueries, actor: Actor, kind: ContactKind, link: AddressLinkRow, addressType: ContactAddressType | null | undefined, now: string): D1PreparedStatement[] {
  if (!addressType) return []
  // See the lookup table as described in Schema 9.0: docs/Schema_9.0/table_lookup.html (section "How KR Homebase uses this table").
  const lookupId = addressTypeLookupId(addressType)
  if (link.address_type_lookup_id === lookupId) return []
  return [q.setAddressLinkType(kind, link.id, lookupId, now), auditFor(q, actor, 'UPDATE', `${kind}_address`, link.id, { addressType })]
}

/**
 * The phones after `phone` and `phoneSecondary` (API patch 128; the requester, Dec 9, 2026: "add up to 10 separate phone
 * number"). `list` is the whole list, as `otherAddressStatements` takes it: an entry with the id of a phone the contact
 * holds after its first two (`otherPhoneRows`, the read's own rule) changes it (an empty number ends it), one without an
 * id is added (when not empty), and such a phone the list leaves out is ended (`valid_to`). Any other id is refused, so a
 * save never changes another contact's phone or one of the two slots. New rows are not primary, labeled by their kind or
 * Additional phone, and each is a millisecond later than the one before, so the read keeps the order sent.
 */
function otherPhoneStatements(q: ContactEditQueries, actor: Actor, kind: ContactKind, contactId: string, methods: readonly MethodRow[], list: NonNullable<ContactUpdateBody['otherPhones']>, now: string): D1PreparedStatement[] {
  const others = otherPhoneRows(methods)
  const statements: D1PreparedStatement[] = []
  const kept = new Set<string>()
  let added = 0
  for (const entry of list) {
    const value = normalizePhone(entry.phone)
    const id = clean(entry.id)
    if (id) {
      const row = others.find((candidate) => candidate.id === id)
      if (!row) throw new ContactEditError('VALIDATION_PHONE_NOT_FOUND', 422, 'A phone in the list does not belong to this contact.')
      if (!value) continue
      kept.add(row.id)
      const newLabel = entry.phoneKind && phoneKindOfLabel(row.label) !== entry.phoneKind ? PHONE_KIND_LABEL[entry.phoneKind] : null
      if (value === row.value && row.is_primary === 0 && !newLabel) continue
      statements.push(q.updateMethod(kind, row.id, value, 0, null, now, newLabel), auditFor(q, actor, 'UPDATE', `${kind}_contact_method`, row.id, { contactType: 'phone', ...(newLabel ? { phoneKind: entry.phoneKind } : {}) }))
    } else if (value) {
      added += 1
      const newRowId = newId(kind === 'individual' ? 'icm' : 'ecm')
      statements.push(
        q.insertMethod(kind, { id: newRowId, contactId, contactType: 'phone', value, label: entry.phoneKind ? PHONE_KIND_LABEL[entry.phoneKind] : ADDITIONAL_PHONE_LABEL, useContext: kind === 'individual' ? 'client_contact' : 'general', isPrimary: 0, canText: 1, now: laterBy(now, added) }),
        auditFor(q, actor, 'CREATE', `${kind}_contact_method`, newRowId),
      )
    }
  }
  for (const row of others) {
    if (kept.has(row.id)) continue
    statements.push(q.updateMethod(kind, row.id, row.value, 0, now.slice(0, 10), now), auditFor(q, actor, 'UPDATE', `${kind}_contact_method`, row.id, { contactType: 'phone', ended: true }))
  }
  return statements
}

/**
 * The emails after `email` and `emailSecondary` (API patch 129; B001, the requester, Dec 9, 2026: "we can add multiple
 * emails"). The rule of `otherPhoneStatements`: `list` is the whole list; an entry with the id of an email the contact
 * holds after its first two (`otherEmailRows`) changes it, an empty address (or one the contact already lists earlier)
 * ends it, one without an id is added, and such an email the list leaves out is ended. Any other id is refused (422
 * `VALIDATION_EMAIL_NOT_FOUND`). New rows are not primary, labeled Additional email, each a millisecond later than the
 * one before.
 */
function otherEmailStatements(q: ContactEditQueries, actor: Actor, kind: ContactKind, contactId: string, methods: readonly MethodRow[], list: NonNullable<ContactUpdateBody['otherEmails']>, before: readonly (string | null | undefined)[], now: string): D1PreparedStatement[] {
  const others = otherEmailRows(methods)
  const statements: D1PreparedStatement[] = []
  const kept = new Set<string>()
  const seen = new Set(before.map(normalizeEmail).filter((value): value is string => Boolean(value)))
  let added = 0
  for (const entry of list) {
    const raw = normalizeEmail(entry.email)
    const value = raw && !seen.has(raw) ? raw : null
    if (value) seen.add(value)
    const id = clean(entry.id)
    if (id) {
      const row = others.find((candidate) => candidate.id === id)
      if (!row) throw new ContactEditError('VALIDATION_EMAIL_NOT_FOUND', 422, 'An email in the list does not belong to this contact.')
      if (!value) continue
      kept.add(row.id)
      if (value === row.value && row.is_primary === 0) continue
      statements.push(q.updateMethod(kind, row.id, value, 0, null, now), auditFor(q, actor, 'UPDATE', `${kind}_contact_method`, row.id, { contactType: 'email' }))
    } else if (value) {
      added += 1
      const newRowId = newId(kind === 'individual' ? 'icm' : 'ecm')
      statements.push(
        q.insertMethod(kind, { id: newRowId, contactId, contactType: 'email', value, label: ADDITIONAL_EMAIL_LABEL, useContext: kind === 'individual' ? 'client_contact' : 'general', isPrimary: 0, canText: 0, now: laterBy(now, added) }),
        auditFor(q, actor, 'CREATE', `${kind}_contact_method`, newRowId),
      )
    }
  }
  for (const row of others) {
    if (kept.has(row.id)) continue
    statements.push(q.updateMethod(kind, row.id, row.value, 0, now.slice(0, 10), now), auditFor(q, actor, 'UPDATE', `${kind}_contact_method`, row.id, { contactType: 'email', ended: true }))
  }
  return statements
}

/** The emails of a list, cleaned, without empty ones, repeats or any of `before` (API patch 129). */
function distinctEmails(list: readonly (string | null | undefined)[], before: readonly (string | null | undefined)[]): string[] {
  const seen = new Set(before.map(normalizeEmail).filter((value): value is string => Boolean(value)))
  const out: string[] = []
  for (const each of list) {
    const value = normalizeEmail(each)
    if (!value || seen.has(value)) continue
    seen.add(value)
    out.push(value)
  }
  return out
}

/** An ISO time `ms` milliseconds after `now` (API patch 128: the order of phones added in one save). */
function laterBy(now: string, ms: number): string {
  const time = Date.parse(now)
  return Number.isNaN(time) ? now : new Date(time + ms).toISOString()
}

/**
 * The addresses after the primary one (API patch 108; the requester, Dec 6, 2026: "Fix the API to add another address").
 * `list` is the whole list: an entry with the id of an address the contact holds changes it (every field empty takes it
 * off), one without an id is added (when not empty), and an address the contact holds that the list leaves out is taken
 * off. Taking off ends the link (`valid_to`); the address row stays, as other records may name it. An id the contact does
 * not hold is refused, so one contact's save never changes another's address. The primary address is never touched here.
 */
async function otherAddressStatements(q: ContactEditQueries, actor: Actor, kind: ContactKind, contactId: string, list: NonNullable<ContactUpdateBody['otherAddresses']>, now: string): Promise<D1PreparedStatement[]> {
  const links = (await q.addressLinksOf(kind, contactId)).filter((link) => !link.valid_to)
  const primary = links.find((link) => link.is_primary === 1) ?? links[0]
  const others = links.filter((link) => link !== primary)
  const statements: D1PreparedStatement[] = []
  const kept = new Set<string>()
  for (const entry of list) {
    const fields = addressFieldsOf(entry)
    const empty = !Object.values(fields).some(Boolean)
    const id = clean(entry.id)
    if (id) {
      const link = others.find((candidate) => candidate.address_id === id)
      if (!link) throw new ContactEditError('VALIDATION_ADDRESS_NOT_FOUND', 422, 'An address in the list does not belong to this contact.')
      if (empty) continue
      kept.add(link.id)
      statements.push(q.updateAddress(id, fields, now), auditFor(q, actor, 'UPDATE', 'address', id), ...addressTypeStatements(q, actor, kind, link, entry.addressType, now))
    } else if (!empty) {
      const addressId = newId('addr')
      const linkId = newId(kind === 'individual' ? 'iad' : 'ead')
      statements.push(
        q.insertAddress(addressId, fields, now),
        q.insertAddressLink(kind, linkId, contactId, addressId, kind === 'individual' ? 'client_contact' : 'business', now, 0, entry.addressType ? addressTypeLookupId(entry.addressType) : null),
        auditFor(q, actor, 'CREATE', 'address', addressId),
        auditFor(q, actor, 'CREATE', `${kind}_address`, linkId),
      )
    }
  }
  for (const link of others) {
    if (kept.has(link.id)) continue
    statements.push(q.endAddressLink(kind, link.id, now), auditFor(q, actor, 'UPDATE', `${kind}_address`, link.id))
  }
  return statements
}

/**
 * A new address of a contact with its link and audit rows; nothing when every field is empty. `addressType`: API patch
 * 110. `isPrimary`: the contact's first address (1), or one more (0; API patch 111, a create with more addresses).
 */
function newAddressStatements(
  q: ContactEditQueries,
  actor: Actor,
  kind: ContactKind,
  contactId: string,
  fields: AddressFields,
  now: string,
  addressType?: ContactAddressType | null,
  isPrimary: 0 | 1 = 1,
): D1PreparedStatement[] {
  const hasAddress = Object.values(fields).some(Boolean)
  if (!hasAddress) return []
  const addressId = newId('addr')
  const linkId = newId(kind === 'individual' ? 'iad' : 'ead')
  return [
    q.insertAddress(addressId, fields, now),
    q.insertAddressLink(kind, linkId, contactId, addressId, kind === 'individual' ? 'client_contact' : 'business', now, isPrimary, addressType ? addressTypeLookupId(addressType) : null),
    auditFor(q, actor, 'CREATE', 'address', addressId),
    auditFor(q, actor, 'CREATE', `${kind}_address`, linkId),
  ]
}

/** Unique, non-empty ids. */
function idSet(ids: readonly (string | null | undefined)[]): string[] {
  return [...new Set(ids.map((id) => (typeof id === 'string' ? id.trim() : '')).filter(Boolean))]
}

async function requireIndividuals(q: ContactEditQueries, ids: string[]): Promise<void> {
  if (!ids.length) return
  const found = new Set(await q.existingIndividualIds(ids))
  if (ids.some((id) => !found.has(id))) throw new ContactEditError('VALIDATION_RELATIONSHIP_INDIVIDUAL_NOT_FOUND', 422, 'A chosen person no longer exists.')
}

async function requireEntities(q: ContactEditQueries, ids: string[]): Promise<void> {
  if (!ids.length) return
  const found = new Set(await q.existingEntityIds(ids))
  if (ids.some((id) => !found.has(id))) throw new ContactEditError('VALIDATION_RELATED_ENTITY_NOT_FOUND', 422, 'A chosen business no longer exists.')
}

/**
 * A contact's related people and businesses with their types (docs/28; `links.ts` holds the rule). Used when the save
 * sends `relatedLinks`; the id lists below still serve an older browser and outside tools, and never change a type.
 */
async function relatedLinkStatements(q: ContactEditQueries, actor: Actor, kind: ContactKind, contactId: string, links: readonly RelatedLinkInput[], removedHereOnly: string[], now: string): Promise<D1PreparedStatement[]> {
  const desired = links.filter((link) => link.contactId !== contactId)
  const wrong = desired.find((link) => !relationshipFits(link.type, `${kind}-${link.kind}`))
  if (wrong) throw new ContactEditError('VALIDATION_RELATIONSHIP_TYPE', 422, `"${RELATIONSHIP_TYPE_INFO[wrong.type].label}" does not fit a link between ${kind === 'entity' ? 'a business' : 'a person'} and ${wrong.kind === 'entity' ? 'a business' : 'a person'}.`)
  const of = (other: ContactKind) => desired.filter((link) => link.kind === other)
  await requireIndividuals(q, idSet(of('individual').map((link) => link.contactId)))
  await requireEntities(q, idSet(of('entity').map((link) => link.contactId)))
  const other: ContactKind = kind === 'individual' ? 'entity' : 'individual'
  const [pairs, roles] = [await pairStore(q, kind, contactId, now), await roleStore(q, kind, contactId, now)]
  return [
    { store: pairs, links: of(kind), prefix: 'irel' },
    { store: roles, links: of(other), prefix: 'ect' },
  ].flatMap(({ store, links: wanted, prefix }) =>
    linkChanges(store, wanted, new Set(removedHereOnly), () => newId(prefix)).flatMap((change) => [change.statement, auditFor(q, actor, change.action, store.table, change.id, change.detail)]),
  )
}

/** The links still saved only as Related contact, for the list that sorts them (docs/28). Writes nothing. */
export async function listUntypedLinks(q: ContactEditQueries): Promise<UntypedLinksData> {
  const rows = await q.untypedLinks()
  return {
    links: rows.map((row) => ({
      id: row.id,
      table: row.link_table,
      from: { kind: row.link_table === 'individual' ? 'individual' : 'entity', id: row.from_id, displayName: row.from_name, code: row.from_code },
      to: { kind: row.link_table === 'entity' ? 'entity' : 'individual', id: row.to_id, displayName: row.to_name, code: row.to_code },
    })),
  }
}

/** Sets one link's type, written from the first contact's card. The other card gets the opposite. */
export async function setLinkType(q: ContactEditQueries, actor: Actor, params: LinkTypeParams, body: LinkTypeBody, now: string): Promise<LinkTypeData> {
  const ends = await q.linkEnds(params.table, params.linkId)
  if (!ends) throw new ContactEditError('CONTACT_LINK_NOT_FOUND', 404, 'That link is no longer there. Load the list again.')
  const fromKind: ContactKind = params.table === 'individual' ? 'individual' : 'entity'
  const toKind: ContactKind = params.table === 'entity' ? 'entity' : 'individual'
  if (!relationshipFits(body.type, `${fromKind}-${toKind}`)) throw new ContactEditError('VALIDATION_RELATIONSHIP_TYPE', 422, `"${RELATIONSHIP_TYPE_INFO[body.type].label}" does not fit this link.`)
  const store = params.table === 'entity_contact' ? await roleStore(q, 'entity', ends.from_id, now) : await pairStore(q, fromKind, ends.from_id, now)
  const row = store.rows.find((link) => link.id === params.linkId)
  if (!row) throw new ContactEditError('CONTACT_LINK_NOT_FOUND', 404, 'That link is no longer there. Load the list again.')
  if (store.rows.some((link) => link !== row && !link.ended && link.otherId === row.otherId && link.type === body.type)) throw new ContactEditError('CONTACT_LINK_EXISTS', 409, 'These two contacts already have a link of that type.')
  await q.run([store.save(row, body.type, occupationOf(body)), auditFor(q, actor, 'UPDATE', store.table, row.id, { type: body.type, occupation: body.occupation ?? null, from: row.type })])
  return { id: row.id, label: relationshipLabel(body.type, body.occupation, body.occupationOther) }
}

/**
 * A person's Related Entities as a replace set (API patch 127; the requester, Dec 9, 2026: "Goal is to provide a link
 * to related entity. Not reinvent the relationship."). It is the same `entity_contact` row the business's own editor
 * writes under Related contacts, so both sides always agree. Only the Related Contact role is changed from the
 * person's side: a business where the person is the point of contact, the registered agent, an executor or a trustee
 * stays as it is (those are set on the business, and a role on an account is set under People). A business left out
 * has its Related Contact row ended; one added back has its earlier row restored, else a new row.
 */
async function personEntityStatements(q: ContactEditQueries, actor: Actor, individualId: string, entityIds: string[], now: string): Promise<D1PreparedStatement[]> {
  await requireEntities(q, entityIds)
  const every = await q.entityLinksOfPerson(individualId)
  // API patch 154: an employer or an advised business is linked already, so it gets no second, untyped link.
  const typed = new Set(every.filter((row) => !row.end_date && row.role_lookup_id !== ENTITY_ROLE_RELATED && relationshipTypeOfRole(row.role_lookup_id)).map((row) => row.entity_id))
  const links = every.filter((row) => row.role_lookup_id === ENTITY_ROLE_RELATED)
  const statements: D1PreparedStatement[] = []
  for (const row of links.filter((link) => !link.end_date && !entityIds.includes(link.entity_id))) {
    statements.push(q.endEntityContact(row.id, now), auditFor(q, actor, 'UPDATE', 'entity_contact', row.id, { ended: true, from: 'person' }))
  }
  for (const entityId of entityIds) {
    if (typed.has(entityId)) continue
    const rows = links.filter((link) => link.entity_id === entityId)
    if (rows.some((link) => !link.end_date)) continue
    const earlier = rows[0]
    if (earlier) {
      statements.push(q.restoreEntityContact(earlier.id, 0, now), auditFor(q, actor, 'UPDATE', 'entity_contact', earlier.id, { restored: true, from: 'person' }))
      continue
    }
    const id = newId('ect')
    statements.push(q.insertEntityContact(id, entityId, individualId, ENTITY_ROLE_RELATED, 0, now), auditFor(q, actor, 'CREATE', 'entity_contact', id, { role: ENTITY_ROLE_RELATED, from: 'person' }))
  }
  return statements
}

/**
 * The Related Contacts of one person as a replace set. Two people share one `individual_relationship` row, shown on
 * both lists. FB-0023 (API patch 57, the requester, Nov 23, 2026): a person left out of `relatedIds` leaves both
 * lists (the row is ended), unless they are in `removedHereOnly`; then only this person's direction is marked
 * `lk_relationship_side_removed` and the other person keeps this one on their list. When the other direction was
 * already removed, the row is ended. Adding back a person whose row is current with this direction removed puts the
 * label back (the other direction's type, else Related Contact).
 */
async function individualRelationshipStatements(
  q: ContactEditQueries,
  actor: Actor,
  individualId: string,
  relatedIds: string[],
  removedHereOnly: string[],
  now: string,
): Promise<D1PreparedStatement[]> {
  const desired = relatedIds.filter((id) => id !== individualId)
  await requireIndividuals(q, desired)
  const existing = await q.relationshipsOf(individualId)
  const otherOf = (row: { individual_a_id: string; individual_b_id: string }) => (row.individual_a_id === individualId ? row.individual_b_id : row.individual_a_id)
  // This person's direction of a row (their own list), the other person's, and whether one was removed.
  const ownSide = (row: RelationshipRow): RelationshipSide => (row.individual_a_id === individualId ? 'a_to_b' : 'b_to_a')
  const otherSide = (side: RelationshipSide): RelationshipSide => (side === 'a_to_b' ? 'b_to_a' : 'a_to_b')
  const lookupOf = (row: RelationshipRow, side: RelationshipSide) => (side === 'a_to_b' ? row.a_to_b_relationship_lookup_id : row.b_to_a_relationship_lookup_id)
  const removedOn = (row: RelationshipRow, side: RelationshipSide) => lookupOf(row, side) === RELATIONSHIP_SIDE_REMOVED_LOOKUP_ID
  const statements: D1PreparedStatement[] = []
  for (const row of existing.filter((candidate) => !candidate.valid_to)) {
    const side = ownSide(row)
    if (desired.includes(otherOf(row))) {
      // Back on this list: give this direction its label again.
      if (removedOn(row, side)) {
        const label = removedOn(row, otherSide(side)) ? RELATED_CONTACT_LOOKUP_ID : lookupOf(row, otherSide(side))
        statements.push(q.setRelationshipSide(row.id, side, label, now), auditFor(q, actor, 'UPDATE', 'individual_relationship', row.id, { side, restored: true }))
      }
      continue
    }
    if (removedOn(row, side)) continue // already off this list only: nothing to do
    if (removedHereOnly.includes(otherOf(row)) && !removedOn(row, otherSide(side))) {
      statements.push(q.setRelationshipSide(row.id, side, RELATIONSHIP_SIDE_REMOVED_LOOKUP_ID, now), auditFor(q, actor, 'UPDATE', 'individual_relationship', row.id, { side, removed: true }))
    } else {
      statements.push(q.endRelationship(row.id, now), auditFor(q, actor, 'UPDATE', 'individual_relationship', row.id, { ended: true }))
    }
  }
  for (const targetId of desired) {
    const pairs = existing.filter((row) => otherOf(row) === targetId)
    if (pairs.some((row) => !row.valid_to)) continue // already current: kept, or its label put back above
    const earlier = pairs[0]
    if (earlier) {
      statements.push(q.restoreRelationship(earlier.id, RELATED_CONTACT_LOOKUP_ID, now), auditFor(q, actor, 'UPDATE', 'individual_relationship', earlier.id, { restored: true }))
      continue
    }
    const id = newId('irel')
    statements.push(q.insertRelationship(id, individualId, targetId, RELATED_CONTACT_LOOKUP_ID, now), auditFor(q, actor, 'CREATE', 'individual_relationship', id))
  }
  return statements
}

async function entityContactStatements(
  q: ContactEditQueries,
  actor: Actor,
  entityId: string,
  pointOfContactId: string | null,
  registeredAgentId: string | null,
  relatedIds: string[] | null,
  now: string,
): Promise<D1PreparedStatement[]> {
  await requireIndividuals(q, idSet([pointOfContactId, registeredAgentId, ...(relatedIds ?? [])]))
  const existing = await q.entityContactsOf(entityId)
  const statements: D1PreparedStatement[] = []
  const end = (row: EntityContactRow) => statements.push(q.endEntityContact(row.id, now), auditFor(q, actor, 'UPDATE', 'entity_contact', row.id, { ended: true }))
  const restore = (row: EntityContactRow, isPrimary: 0 | 1) => statements.push(q.restoreEntityContact(row.id, isPrimary, now), auditFor(q, actor, 'UPDATE', 'entity_contact', row.id, { restored: true }))
  const insert = (individualId: string, role: string, isPrimary: 0 | 1) => {
    const id = newId('ect')
    statements.push(q.insertEntityContact(id, entityId, individualId, role, isPrimary, now), auditFor(q, actor, 'CREATE', 'entity_contact', id, { role }))
  }

  // Point of contact and registered agent: one current person per role.
  for (const assignment of [
    { role: ENTITY_ROLE_PRINCIPAL, individualId: pointOfContactId, isPrimary: 1 as const },
    { role: ENTITY_ROLE_REGISTERED_AGENT, individualId: registeredAgentId, isPrimary: 0 as const },
  ]) {
    const current = existing.filter((row) => row.role_lookup_id === assignment.role && !row.end_date)
    for (const row of current) if (row.individual_id !== assignment.individualId) end(row)
    if (!assignment.individualId || current.some((row) => row.individual_id === assignment.individualId)) continue
    const earlier = existing.find((row) => row.role_lookup_id === assignment.role && row.individual_id === assignment.individualId)
    if (earlier) restore(earlier, assignment.isPrimary)
    else insert(assignment.individualId, assignment.role, assignment.isPrimary)
  }

  // Related contacts: a replace set. Null: `relatedLinks` holds them (docs/28). The card lists employees and advisors
  // here too (API patch 154), so an id kept keeps its type and one left out ends it.
  if (!relatedIds) return statements
  const desired = idSet(relatedIds)
  const currentRelated = existing.filter((row) => relationshipTypeOfRole(row.role_lookup_id) && !row.end_date)
  for (const row of currentRelated) if (!desired.includes(row.individual_id)) end(row)
  for (const individualId of desired) {
    if (currentRelated.some((row) => row.individual_id === individualId)) continue
    const earlier = existing.find((row) => row.role_lookup_id === ENTITY_ROLE_RELATED && row.individual_id === individualId)
    if (earlier) restore(earlier, 0)
    else insert(individualId, ENTITY_ROLE_RELATED, 0)
  }
  return statements
}

/** The login-email decision for a person with a linked account (unchanged rules). Null: no linked account. */
export async function loginEmailChange(
  q: ContactEditQueries,
  actor: Actor,
  contactId: string,
  requestedEmail: string | null | undefined,
  confirmed: boolean | undefined,
): Promise<{ userId: string; email: string; changed: boolean } | null> {
  const users = await q.linkedUsersOf(contactId)
  if (!users.length) return null
  if (users.length !== 1) throw new ContactEditError('CONTACT_HAS_MULTIPLE_USER_ACCOUNTS', 409, 'This person has two login accounts; fix that first.')
  const user = users[0]!
  const email = (requestedEmail ?? '').trim().toLowerCase()
  if (email === user.email.trim().toLowerCase()) return { userId: user.id, email: user.email, changed: false }
  if (actor.role !== 'super_admin' && actor.userId !== user.id) throw new ContactEditError('LOGIN_EMAIL_CHANGE_FORBIDDEN', 403, 'Only a super admin or this person may change their login email.')
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new ContactEditError('VALIDATION_LOGIN_EMAIL_REQUIRED', 422, 'A valid login email is required.')
  if (actor.userId === user.id && confirmed !== true) throw new ContactEditError('LOGIN_EMAIL_CHANGE_CONFIRMATION_REQUIRED', 409, 'Confirm that you will be signed out.')
  if (await q.loginEmailTakenByOther(email, user.id)) throw new ContactEditError('VALIDATION_LOGIN_EMAIL_ALREADY_ASSIGNED', 409, 'Another account already uses that email.')
  return { userId: user.id, email, changed: true }
}

/**
 * Saves the whole edit card in one batch. The caller has checked who may save and the optimistic revision.
 *
 * @returns The display name, the save time, and whether the caller must sign in again.
 */
export async function updateContact(
  q: ContactEditQueries,
  contactId: string,
  body: ContactUpdateBody,
  actor: Actor,
): Promise<{ displayName: string; updatedAt: string; requiresLogin: boolean }> {
  const kind = body.kind
  if (!(await q.identityExists(kind, contactId))) throw new ContactEditError('CONTACT_NOT_FOUND', 404, 'No such contact.')
  const now = new Date().toISOString()
  const statements: D1PreparedStatement[] = []
  let displayName: string

  if (kind === 'individual') {
    const firstName = clean(body.firstName)
    const lastName = clean(body.lastName)
    if (!firstName || !lastName) throw new ContactEditError('VALIDATION_MISSING_INDIVIDUAL_NAME', 422, 'First and last name are required.')
    const requestedDisplay = clean(body.displayName)
    // Unchanged: a display name that differs from "First Last" is kept as the preferred name.
    const preferredName = clean(body.preferredName) || (requestedDisplay && requestedDisplay !== `${firstName} ${lastName}` ? requestedDisplay : null)
    const ssn = clean(body.ssn)
    const ssnDigits = ssn?.replace(/\D/g, '') ?? ''
    statements.push(
      q.updateIndividual(contactId, {
        titlePrefix: clean(body.titlePrefix),
        firstName,
        middleName: clean(body.middleName),
        lastName,
        suffix: clean(body.suffix),
        preferredName,
        dob: clean(body.dob),
        ssn,
        ssnLast4: ssnDigits.length >= 4 ? ssnDigits.slice(-4) : null,
        isAttorney: body.isAttorney ? 1 : 0,
        notes: clean(body.notes),
        now,
      }),
      // The audit row never carries the SSN or date of birth.
      auditFor(q, actor, 'UPDATE', 'individual', contactId, { fields: 'edit card' }),
    )
    // Date of death (API patch 116): left out keeps it, so an older browser never clears one.
    if (body.dateOfDeath !== undefined) {
      const dateOfDeath = dateOfDeathValue(body.dateOfDeath, now)
      statements.push(q.setDateOfDeath(contactId, dateOfDeath, now), auditFor(q, actor, 'UPDATE', 'individual', contactId, { dateOfDeath }))
    }
    displayName = individualDisplayName(firstName, lastName, preferredName)
    if (body.relatedLinks) statements.push(...(await relatedLinkStatements(q, actor, kind, contactId, body.relatedLinks, idSet(body.relatedContactsRemovedHereOnly ?? []), now)))
    else statements.push(...(await individualRelationshipStatements(q, actor, contactId, idSet(body.relatedContactIds ?? []), idSet(body.relatedContactsRemovedHereOnly ?? []), now)))
    // API patch 127: left out keeps the person's businesses as they are (an older browser never sends it).
    if (!body.relatedLinks && body.relatedEntityIds !== undefined) statements.push(...(await personEntityStatements(q, actor, contactId, idSet(body.relatedEntityIds), now)))
  } else {
    const legalName = clean(body.displayName)
    if (!legalName) throw new ContactEditError('VALIDATION_MISSING_ENTITY_NAME', 422, 'Legal name is required.')
    const ein = clean(body.ein)
    statements.push(
      q.updateEntity(contactId, {
        legalName,
        entitySubtype: enumOrFallback(body.entitySubtype, ENTITY_SUBTYPES, 'unknown'),
        partnershipType: clean(body.partnershipType) ? enumOrFallback(body.partnershipType, PARTNERSHIP_TYPES, 'lp') : null,
        managementStructure: clean(body.managementStructure) ? enumOrFallback(body.managementStructure, MANAGEMENT_STRUCTURES, 'unknown') : null,
        ein,
        einLast4: ein?.replace(/\D/g, '').slice(-4) || null,
        stateOfFormation: clean(body.stateOfFormation)?.toUpperCase() ?? null,
        formationDate: clean(body.formationDate),
        entityStatus: enumOrFallback(body.entityStatus, ENTITY_STATUSES, 'active'),
        sosFileNumber: clean(body.sosFileNumber),
        stateTaxpayerNumber: clean(body.stateTaxpayerNumber),
        xtNumber: clean(body.xtNumber),
        registeredAgentName: clean(body.registeredAgentName),
        boiStatus: enumOrFallback(body.boiStatus, BOI_STATUSES, 'unknown'),
        boiConfirmationNumber: clean(body.boiConfirmationNumber),
        notes: clean(body.notes),
        now,
      }),
      auditFor(q, actor, 'UPDATE', 'entity', contactId, { fields: 'edit card' }),
    )
    displayName = legalName
    statements.push(
      ...(await entityContactStatements(q, actor, contactId, clean(body.pointOfContactId), clean(body.registeredAgentId), body.relatedLinks ? null : idSet(body.relatedContactIds ?? []), now)),
      ...(body.relatedLinks ? await relatedLinkStatements(q, actor, kind, contactId, body.relatedLinks, [], now) : []),
    )
  }

  // Login email (individuals with a linked account): the account email, the primary email row, and the sign-out.
  const loginEmail = kind === 'individual' ? await loginEmailChange(q, actor, contactId, body.email, body.confirmLoginEmailChange) : null
  const methods = await q.methodsOf(kind, contactId)
  statements.push(
    ...methodStatements(q, actor, kind, contactId, methods, 'email', loginEmail ? loginEmail.email : body.email, true, now),
    // API patch 129: the second email; left out by an older browser, so unchanged. The first email again is no second one.
    ...(body.emailSecondary === undefined ? [] : methodStatements(q, actor, kind, contactId, methods, 'email', sameEmail(body.emailSecondary, loginEmail ? loginEmail.email : body.email) ? null : body.emailSecondary, false, now)),
    // API patch 110: each phone's kind, when sent, is saved as its label.
    ...methodStatements(q, actor, kind, contactId, methods, 'phone', body.phone, true, now, body.phoneKind),
    ...methodStatements(q, actor, kind, contactId, methods, 'phone', body.phoneSecondary, false, now, body.phoneSecondaryKind),
    ...methodStatements(q, actor, kind, contactId, methods, 'fax', body.fax, true, now),
    // Left out by a browser older than web patch 635: the website stays as it is.
    ...(body.website === undefined ? [] : methodStatements(q, actor, kind, contactId, methods, 'web', body.website, true, now)),
    ...(await addressStatements(q, actor, kind, contactId, body, now)),
    // API patch 108: the addresses after the primary one; left out by an older browser, so unchanged.
    ...(body.otherAddresses === undefined ? [] : await otherAddressStatements(q, actor, kind, contactId, body.otherAddresses, now)),
    // API patch 128: the phones after the first two; left out by an older browser or tool, so unchanged.
    ...(body.otherPhones === undefined ? [] : otherPhoneStatements(q, actor, kind, contactId, methods, body.otherPhones, now)),
    // API patch 129: the emails after the first two; left out by an older browser or tool, so unchanged. An address the
    // first two already hold is not saved again.
    ...(body.otherEmails === undefined ? [] : otherEmailStatements(q, actor, kind, contactId, methods, body.otherEmails, [loginEmail ? loginEmail.email : body.email, body.emailSecondary === undefined ? contactMethodSlots(methods, 'email').secondary?.value : body.emailSecondary], now)),
  )
  if (loginEmail?.changed) {
    statements.push(
      // API patch 95 (the requester, Dec 3, 2026): an invitation sent to the earlier email stops working; the Users screen
      // sends a new one to the email saved here. Before the email changes, so an invitation is found by it too.
      q.closeInvitesOf(loginEmail.userId, `Closed on ${now}: the account's login email changed.`, now),
      q.updateLoginEmail(loginEmail.userId, loginEmail.email, now),
      q.revokeSessionsOf(loginEmail.userId, now),
      auditFor(q, actor, 'UPDATE', 'user', loginEmail.userId, { loginEmailChanged: true, sessionsRevoked: true, openInvitationsClosed: true }),
    )
  }

  await q.run(statements)
  return { displayName, updatedAt: now, requiresLogin: Boolean(loginEmail?.changed && loginEmail.userId === actor.userId) }
}

/**
 * Saves the contact's notes alone (API patch 130; B005, the requester, Dec 9, 2026), with its audit row, in one batch.
 * The caller has checked who may save and the optimistic revision. The audit row names the field, never the text.
 *
 * @returns The notes as saved (trimmed; null when empty) and the save time.
 */
export async function updateContactNotes(
  q: ContactEditQueries,
  contactId: string,
  kind: 'individual' | 'entity',
  text: string,
  actor: Actor,
): Promise<{ notes: string | null; updatedAt: string }> {
  if (!(await q.identityExists(kind, contactId))) throw new ContactEditError('CONTACT_NOT_FOUND', 404, 'No such contact.')
  const now = new Date().toISOString()
  const notes = clean(text)
  await q.run([q.setNotes(kind, contactId, notes, now), auditFor(q, actor, 'UPDATE', kind, contactId, { fields: 'notes', length: notes?.length ?? 0 })])
  return { notes, updatedAt: now }
}

// ----------------------------------------------------------------------------------------------------------
// Client accounts

/** Client row in the API's camelCase. */
export function serializeClient(row: ClientRow) {
  return {
    id: row.id,
    clientNumber: row.client_number,
    clientType: row.client_type,
    individualId: row.individual_id,
    entityId: row.entity_id,
    displayName: row.display_name,
    prospectStatus: row.prospect_status,
    status: row.status,
    updatedAt: row.updated_at,
    proposalSentAt: row.proposal_sent_at,
    proposalDeclinedAt: row.proposal_declined_at,
  }
}

/**
 * Opens, reactivates, renumbers or closes the client account of a contact (old `clients` PATCH).
 *  - `isClient: false`: the account is marked inactive (no account: nothing to do).
 *  - `isClient: true` with an account: it is made active, renumbered if asked (number must be free) and its
 *    General Matter renamed to match.
 *  - `isClient: true` without one: a new account with its General Matter.
 *  - While a proposal is out (docs/28) the account cannot be closed here (409 `CLIENT_PROPOSAL_OPEN`: decline it), and
 *    renumbering it leaves it Proposal Sent. A declined one made active becomes a client.
 */
export async function setClientStatus(q: ContactEditQueries, body: ClientStatusBody, actor: Actor): Promise<ClientStatusData> {
  const requestedText = clean(body.clientNumber)
  const requestedNumber = requestedText ? normalizeClientNumber(requestedText) : null
  if (body.isClient && requestedText && !requestedNumber) throw new ContactEditError('VALIDATION_INVALID_CLIENT_NUMBER', 422, 'Client number must be a positive whole number.')
  if (!(await q.identityExists(body.kind, body.contactId))) throw new ContactEditError('CONTACT_NOT_FOUND', 404, 'No such contact.')

  const requestedClientId = clean(body.clientId)
  const existing = requestedClientId ? await q.clientById(requestedClientId) : await q.clientForIdentity(body.kind, body.contactId)
  if (existing && (existing.individual_id ?? existing.entity_id) !== body.contactId) {
    throw new ContactEditError('VALIDATION_CLIENT_NOT_LINKED', 422, 'That client account belongs to someone else.')
  }
  const now = new Date().toISOString()

  if (!body.isClient) {
    if (!existing) return { clientId: null, clientNumber: null, status: null, generalMatterNumber: null }
    if (clientStageOf(serializeClient(existing)) === 'proposal_sent') throw new ContactEditError('CLIENT_PROPOSAL_OPEN', 409, 'A proposal is out on this account. Accept or decline it instead.')
    await q.run([
      q.updateClientAccount(existing.id, existing.client_number, 'inactive', existing.display_name, now),
      auditFor(q, actor, 'UPDATE', 'client', existing.id, { status: 'inactive' }, existing.id),
    ])
    return { clientId: existing.id, clientNumber: existing.client_number, status: 'inactive', generalMatterNumber: null }
  }

  const displayName = clean(body.displayName)
  if (existing) {
    const nextNumber = requestedNumber ?? existing.client_number
    if (nextNumber !== existing.client_number) await requireFreeClientNumber(q, nextNumber, existing.id)
    const statements = [
      q.updateClientAccount(existing.id, nextNumber, 'active', displayName || existing.display_name, now),
      auditFor(q, actor, 'UPDATE', 'client', existing.id, { status: 'active', clientNumber: nextNumber }, existing.id),
    ]
    if (nextNumber !== existing.client_number) {
      const matterIds = await q.generalMatterIdsFor(existing.id, `${existing.client_number}.0`)
      if (matterIds.length) statements.push(q.renumberMatters(matterIds, `${nextNumber}.0`, now), auditFor(q, actor, 'UPDATE', 'matter', matterIds[0]!, { matterNumber: `${nextNumber}.0` }, existing.id))
    }
    await q.run(statements)
    return { clientId: existing.id, clientNumber: nextNumber, status: 'active', generalMatterNumber: `${nextNumber}.0` }
  }

  if (!displayName) throw new ContactEditError('VALIDATION_MISSING_DISPLAY_NAME', 422, 'A display name is required.')
  const clientNumber = requestedNumber ?? nextClientNumber(await q.allClientNumbers())
  await requireFreeClientNumber(q, clientNumber, null)
  const account = clientAccountStatements(q, actor, body.kind, body.contactId, clientNumber, displayName, 'engaged', now)
  try {
    await q.run(account.statements)
  } catch (error) {
    if (isUniqueClash(error, 'client', 'client_number')) throw new ContactEditError('VALIDATION_CLIENT_NUMBER_ALREADY_ASSIGNED', 422, `Client number ${clientNumber} was just taken. Try again.`)
    throw error
  }
  return { clientId: account.clientId, clientNumber, status: 'active', generalMatterNumber: `${clientNumber}.0` }
}
