// file: apps/web/features/contacts/newContactDraft.ts
/**
 * One new-contact draft and one check (web patch 667; docs/17 stage 2, "One new-contact draft and one duplicate check";
 * the requester, Dec 6, 2026: "Yes build Stage 2 and 3"). Every way of making a contact turns what it holds into the
 * contact editor's draft (`KRContactDraft`) and goes through the functions here:
 *
 *  - **`newContactDraftProblem`:** what must be put right before a save (the names the API requires, the email, the
 *    phones and fax, the website, the state), or null.
 *  - **`newContactCreateBody`:** the one `POST /v1/contacts` body, with every field the API takes since API patch 111
 *    (more addresses, related contacts, a business's compliance fields, the Default office, the lead).
 *  - **`newContactWarnings`:** the one duplicate question (`personDuplicates.ts`): the same email or phone, the same
 *    name, or a name more than 80% alike, four at most.
 *
 * Who uses them: the contact editor's create mode (stage 3), the New contact box (`newContactForm.ts`, through
 * `draftFromNewContactForm`; a lead through `leadPersonOf`). Data Import keeps its own body (`contactApiBody`): its rows
 * are checked by the import's own rules, and moving it is stage 7. The New contact box keeps its lists while typing,
 * and its Create asks the same question (`quickBoxQuestion`, stage 5, web patch 670). Create Lead makes a lead only for a person already here since
 * web patch 669 (a new person's lead is made in the editor).
 *
 * Pure, so `newContactDraft.test.ts` checks it without a screen.
 */

import { CONTACT_ADDRESS_TYPES, CONTACT_PHONE_KINDS, usStateCode, websiteAddress, type ContactAddressType, type ContactCreateBody, type ContactCreateLead, type ContactPhoneKind, type LeadCreateBody, type LeadPerson } from '@krhomebase/contracts'
import { contactTypeLabel, shownAddressType } from './contactEditPaste'
import type { ContactFuzzyIndexes } from './contactSearchIndex'
import { normalizePhoneNumber, validateEmailAddress } from './contactValidators'
import { findDuplicatesOf, type DuplicateSearch, type DuplicatesFound, type NewContactForm, type NewContactType, type PossibleDuplicate } from './newContactForm'
import { duplicateWarnings, type DuplicateWarning } from './personDuplicates'
import type { KRContactDraft, KRContactKind, KRContactRecord } from './types'

/** A person or a business, from the type chosen: a business, or a client who is a business. */
export function newContactKind(type: NewContactType, clientKind: KRContactKind): KRContactKind {
  return type === 'business' || (type === 'client' && clientKind === 'entity') ? 'entity' : 'individual'
}

/** An empty draft: the editor's create mode starts from it. */
export function emptyNewContactDraft(): KRContactDraft {
  return { displayName: '', entitySubtype: 'unknown', firstName: '', middleName: '', lastName: '', suffix: '', preferredName: '', titlePrefix: '', email: '', emailSecondary: '', phone: '', phoneSecondary: '', fax: '', website: '', addressLine1: '', addressLine2: '', city: '', state: '', postalCode: '', otherAddresses: [], otherPhones: [], otherEmails: [], notes: '', isClient: false, clientNumber: '', relatedContactIds: [] }
}

/** What must be put right before the save, or null (see the file comment). */
export function newContactDraftProblem(draft: KRContactDraft, kind: KRContactKind): string | null {
  if (kind === 'entity') {
    if (!draft.displayName.trim()) return 'Business name is required.'
  } else {
    if (!draft.firstName?.trim()) return 'First name is required.'
    if (!draft.lastName?.trim()) return 'Last name is required.'
  }
  const email = validateEmailAddress(draft.email)
  if (!email.ok) return email.message ?? 'Email format is invalid.'
  // Web patch 695 (B001): the emails after the first, checked the same way; none repeats an earlier one.
  const moreEmails = emailsProblem(draft)
  if (moreEmails) return moreEmails.message
  const phone = normalizePhoneNumber(draft.phone)
  if (!phone.ok) return phone.message ?? 'Phone is invalid.'
  const second = normalizePhoneNumber(draft.phoneSecondary ?? '')
  if (!second.ok) return `Phone 2: ${second.message ?? 'Phone is invalid.'}`
  const fax = normalizePhoneNumber(draft.fax ?? '')
  if (!fax.ok) return `Fax: ${fax.message ?? 'Phone is invalid.'}`
  // Web patch 694: the phones after the first two.
  const badPhone = (draft.otherPhones ?? []).findIndex((entry) => !normalizePhoneNumber(entry.phone).ok)
  if (badPhone >= 0) return `Phone ${badPhone + 3}: ${normalizePhoneNumber(draft.otherPhones![badPhone]!.phone).message ?? 'Phone is invalid.'}`
  if (websiteAddress(draft.website) === null) return 'Website must be a web address, for example example.com.'
  if (usStateCode(draft.state) === null) return 'State must be a U.S. state, for example TX.'
  if ((draft.otherAddresses ?? []).some((address) => usStateCode(address.state) === null)) return 'The state of each address must be a U.S. state, for example TX.'
  return null
}

/**
 * What is wrong with the emails after the first (web patch 695; B001: "we can add multiple emails"), or null: each is
 * checked as the first is and may not repeat an email before it. `field` names the box: `emailSecondary`, or
 * `otherEmails` with the place in that list. The contact editor and every create path use it.
 */
export function emailsProblem(draft: Pick<KRContactDraft, 'email' | 'emailSecondary' | 'otherEmails'>): { field: 'emailSecondary' | 'otherEmails'; at: number; message: string } | null {
  const seen = new Set<string>()
  const first = validateEmailAddress(draft.email)
  if (first.ok && first.value) seen.add(first.value.toLowerCase())
  const list = [draft.emailSecondary ?? '', ...(draft.otherEmails ?? []).map((entry) => entry.email)]
  for (let at = 0; at < list.length; at += 1) {
    const words = at === 0 ? 'Second email' : `Email ${at + 2}`
    const field = at === 0 ? 'emailSecondary' : 'otherEmails'
    const checked = validateEmailAddress(list[at]!)
    if (!checked.ok) return { field, at: at - 1, message: `${words}: ${checked.message ?? 'Email format is invalid.'}` }
    const value = checked.value?.toLowerCase()
    if (!value) continue
    if (seen.has(value)) return { field, at: at - 1, message: `${words}: the same as an email above it.` }
    seen.add(value)
  }
  return null
}

/** The emails after the first two as a body sends them (web patch 695): checked, empty ones left out. */
export function otherEmailsToSend(draft: Pick<KRContactDraft, 'otherEmails'>): Array<{ email: string }> {
  return (draft.otherEmails ?? []).flatMap((entry) => {
    const value = validateEmailAddress(entry.email).value
    return value ? [{ email: value }] : []
  })
}

/** How the body is made. */
export interface NewContactBodyOptions {
  type: NewContactType
  kind: KRContactKind
  /** The contacts the person saw in the duplicate question and chose to create anyway. Left out: no check at the API. */
  approvedContactIds?: readonly string[]
  /** With the Client type: the client's Default office. */
  officeId?: string | null
  /** With the Lead type: the lead's own fields. */
  lead?: ContactCreateLead
  /** `lead`: the notes are the lead's inquiry (as Create Lead and the New contact box keep them), not the contact's notes. */
  notesTo?: 'contact' | 'lead'
}

const kept = (value: string | null | undefined): string | undefined => value?.trim() || undefined

function phoneKindOf(value: string | undefined): ContactPhoneKind | undefined {
  return value && (CONTACT_PHONE_KINDS as readonly string[]).includes(value) ? (value as ContactPhoneKind) : undefined
}

function addressTypeOf(value: string | undefined): ContactAddressType | undefined {
  return value && (CONTACT_ADDRESS_TYPES as readonly string[]).includes(value) ? (value as ContactAddressType) : undefined
}

/** An address's kind as saved: the one chosen, else the default the editor shows (web patch 670, `shownAddressType`). */
function savedAddressType(kind: KRContactKind, value: string | undefined): ContactAddressType | undefined {
  return addressTypeOf(shownAddressType(kind, value))
}

/** The one `POST /v1/contacts` body (see the file comment). Empty fields are left out. Check it first. */
export function newContactCreateBody(draft: KRContactDraft, options: NewContactBodyOptions): ContactCreateBody {
  const { type, kind } = options
  const notes = kept(draft.notes)
  const notesToLead = type === 'lead' && options.notesTo === 'lead'
  const otherAddresses = (draft.otherAddresses ?? [])
    .map((address) => ({ addressLine1: kept(address.addressLine1), addressLine2: kept(address.addressLine2), city: kept(address.city), state: usStateCode(address.state) || undefined, postalCode: kept(address.postalCode), addressType: savedAddressType(kind, address.addressType) }))
    .filter((address) => address.addressLine1 || address.addressLine2 || address.city || address.state || address.postalCode)
  const related = [...new Set(draft.relatedContactIds ?? [])]
  const morePhones = (draft.otherPhones ?? []).flatMap((entry) => {
    const value = normalizePhoneNumber(entry.phone).value
    return value ? [{ phone: value, phoneKind: phoneKindOf(entry.phoneKind) }] : []
  })
  const moreEmails = otherEmailsToSend(draft)
  const shared = {
    email: validateEmailAddress(draft.email).value || undefined,
    emailSecondary: validateEmailAddress(draft.emailSecondary ?? '').value || undefined,
    phone: normalizePhoneNumber(draft.phone).value || undefined,
    phoneSecondary: normalizePhoneNumber(draft.phoneSecondary ?? '').value || undefined,
    phoneKind: phoneKindOf(draft.phoneKind),
    phoneSecondaryKind: phoneKindOf(draft.phoneSecondaryKind),
    fax: normalizePhoneNumber(draft.fax ?? '').value || undefined,
    website: websiteAddress(draft.website) || undefined,
    addressLine1: kept(draft.addressLine1),
    addressLine2: kept(draft.addressLine2),
    city: kept(draft.city),
    state: usStateCode(draft.state) || undefined,
    postalCode: kept(draft.postalCode),
    // Only with a first address: the kind belongs to it.
    addressType: [draft.addressLine1, draft.addressLine2, draft.city, draft.state, draft.postalCode].some((value) => kept(value)) ? savedAddressType(kind, draft.addressType) : undefined,
    ...(otherAddresses.length ? { otherAddresses } : {}),
    // Web patch 694 (API patch 128): the phones after the first two, empty ones left out.
    ...(morePhones.length ? { otherPhones: morePhones } : {}),
    // Web patch 695 (API patch 129): the emails after the first two, empty ones left out.
    ...(moreEmails.length ? { otherEmails: moreEmails } : {}),
    ...(related.length ? { relatedContactIds: related } : {}),
    // Web patch 693 (API patch 127): a new person's businesses (Related entities); a business has none.
    ...(kind === 'individual' && draft.relatedEntityIds?.length ? { relatedEntityIds: [...new Set(draft.relatedEntityIds)] } : {}),
    notes: notesToLead ? undefined : notes,
    createClient: type === 'client',
    ...(type === 'client' ? { clientNumber: kept(draft.clientNumber), officeId: options.officeId || undefined } : {}),
    ...(options.approvedContactIds ? { duplicateCheck: { approvedContactIds: [...options.approvedContactIds] } } : {}),
    ...(type === 'lead' ? { lead: { ...options.lead, ...(notesToLead && notes ? { inquirySummary: notes } : {}) } } : {}),
  }
  if (kind === 'entity') {
    return {
      kind: 'entity',
      legalName: draft.displayName.trim(),
      entitySubtype: draft.entitySubtype || 'unknown',
      partnershipType: kept(draft.partnershipType),
      managementStructure: kept(draft.managementStructure),
      ein: kept(draft.ein),
      stateOfFormation: kept(draft.stateOfFormation)?.toUpperCase(),
      formationDate: kept(draft.formationDate),
      entityStatus: kept(draft.entityStatus),
      sosFileNumber: kept(draft.sosFileNumber),
      stateTaxpayerNumber: kept(draft.stateTaxpayerNumber),
      xtNumber: kept(draft.xtNumber),
      registeredAgentName: kept(draft.registeredAgentName),
      boiStatus: kept(draft.boiStatus),
      boiConfirmationNumber: kept(draft.boiConfirmationNumber),
      pointOfContactId: draft.pointOfContactId || undefined,
      registeredAgentId: draft.registeredAgentId || undefined,
      ...shared,
    }
  }
  return {
    kind: 'individual',
    titlePrefix: kept(draft.titlePrefix),
    firstName: draft.firstName?.trim() ?? '',
    middleName: kept(draft.middleName),
    lastName: draft.lastName?.trim() ?? '',
    suffix: kept(draft.suffix),
    preferredName: kept(draft.preferredName),
    dob: kept(draft.dob),
    dateOfDeath: kept(draft.dateOfDeath),
    ssn: kept(draft.ssn),
    ...(draft.isAttorney ? { isAttorney: true } : {}),
    ...shared,
  }
}

/** What the duplicate check looks for in a draft. */
export function newContactDuplicateSearch(draft: KRContactDraft, kind: KRContactKind): DuplicateSearch {
  return { kind, firstName: draft.firstName ?? '', middleName: draft.middleName ?? '', lastName: draft.lastName ?? '', preferredName: draft.preferredName ?? '', legalName: draft.displayName, email: draft.email, emailSecondary: draft.emailSecondary ?? '', otherEmails: (draft.otherEmails ?? []).map((entry) => entry.email), phone: draft.phone, phoneSecondary: draft.phoneSecondary ?? '' }
}

/**
 * The one duplicate question for a new contact: what the check found, and the warnings to ask about (see the file
 * comment). `apiMatches`: contacts the API named when it refused a save, which the browser's list may not have.
 */
export function newContactWarnings(draft: KRContactDraft, kind: KRContactKind, contacts: readonly KRContactRecord[], indexes: ContactFuzzyIndexes, apiMatches: readonly PossibleDuplicate[] = []): { found: DuplicatesFound; warnings: DuplicateWarning[] } {
  const found = findDuplicatesOf(newContactDuplicateSearch(draft, kind), contacts, indexes)
  const listed = new Set(found.exact.map((match) => match.contact.id))
  const exact = [...found.exact, ...apiMatches.filter((match) => !listed.has(match.contact.id))]
  return { found: { exact, similar: found.similar }, warnings: duplicateWarnings(exact, found.similar) }
}

// ----------------------------------------------------------------------------------------------------------
// The New contact box (`NewContactBox`, `newContactForm.ts`): its form goes through the same draft, check and body.

/** The New contact box's form as the one draft. A business name is the draft's `displayName`. */
export function draftFromNewContactForm(form: NewContactForm): KRContactDraft {
  const { fields } = form
  return {
    ...emptyNewContactDraft(),
    displayName: fields.legalName,
    entitySubtype: fields.entitySubtype || 'unknown',
    firstName: fields.firstName,
    middleName: fields.middleName,
    lastName: fields.lastName,
    suffix: fields.suffix,
    email: fields.email,
    phone: fields.phone,
    phoneSecondary: fields.phoneSecondary,
    website: fields.website,
    addressLine1: fields.addressLine1,
    addressLine2: fields.addressLine2,
    city: fields.city,
    state: fields.state,
    postalCode: fields.postalCode,
    notes: fields.notes,
    isClient: form.type === 'client',
  }
}

/** What must be put right before the New contact box saves, or null. */
export function newContactProblem(form: NewContactForm): string | null {
  return newContactDraftProblem(draftFromNewContactForm(form), newContactKind(form.type, form.clientKind))
}

/** The New contact box's body for `POST /v1/contacts` (a person, a business or a client), with the duplicate check. */
export function newContactBody(form: NewContactForm, approvedContactIds: string[]): ContactCreateBody {
  return newContactCreateBody(draftFromNewContactForm(form), { type: form.type === 'lead' ? 'person' : form.type, kind: newContactKind(form.type, form.clientKind), approvedContactIds })
}

/** The fields of a new person `POST /v1/leads` takes (`LeadPerson`), from the one body. */
export function leadPersonOf(body: ContactCreateBody): LeadPerson {
  const pick = <K extends keyof LeadPerson>(key: K): Partial<Pick<LeadPerson, K>> => (body[key as keyof ContactCreateBody] ? { [key]: body[key as keyof ContactCreateBody] } as Partial<Pick<LeadPerson, K>> : {})
  return {
    firstName: body.firstName ?? '',
    lastName: body.lastName ?? '',
    ...pick('middleName'),
    ...pick('suffix'),
    ...pick('preferredName'),
    ...pick('email'),
    ...pick('phone'),
    ...pick('phoneSecondary'),
    ...pick('website'),
    ...pick('addressLine1'),
    ...pick('addressLine2'),
    ...pick('city'),
    ...pick('state'),
    ...pick('postalCode'),
    ...(body.duplicateCheck ? { duplicateCheck: body.duplicateCheck } : {}),
  }
}

/** The New contact box's body for `POST /v1/leads` (a new person), with the duplicate check. The notes are the inquiry. */
export function newLeadBody(form: NewContactForm, approvedContactIds: string[]): LeadCreateBody {
  const body = newContactCreateBody(draftFromNewContactForm(form), { type: 'lead', kind: 'individual', approvedContactIds, notesTo: 'lead' })
  return { person: leadPersonOf(body), inquirySummary: body.lead?.inquirySummary }
}

/**
 * The quick box's question before Create (web patch 670, docs/17 stage 5, "The WorkStream quick box shares the draft"):
 * the likely duplicates of the matches it found, asked about as the editor asks ("Create contact ...?", the 2 by 2
 * grid), and the contacts then told to the API as seen. Used by the WorkStream New contact box and the editor's people
 * in the text, which both draw `NewContactBox`.
 *
 * @param exact - The same email, phone or name (with any the API named).
 * @param similar - Similar names.
 */
export function quickBoxQuestion(exact: readonly PossibleDuplicate[], similar: readonly PossibleDuplicate[]): { warnings: DuplicateWarning[]; seen: PossibleDuplicate[] } {
  const warnings = duplicateWarnings(exact, similar)
  const seen = [...exact, ...warnings.filter((warning) => !exact.some((match) => match.contact.id === warning.contact.id)).map((warning) => ({ contact: warning.contact, reasons: [] }))]
  return { warnings, seen }
}

/** The name a quick box's question asks about ("Create contact Dee Newton?"). */
export function quickBoxName(form: NewContactForm): string {
  const { fields } = form
  const name = form.type === 'business' ? fields.legalName : [fields.firstName, fields.middleName, fields.lastName, fields.suffix].filter((part) => part.trim()).join(' ')
  return name.trim() || 'without a name'
}

// ----------------------------------------------------------------------------------------------------------
// The contact editor's create mode (docs/17 stage 3; `ContactCreateEditorDialog`).

/**
 * The record the editor draws while a contact is new: nothing saved, no id, its details "loaded" (there are none to
 * load). Only its kind follows the type chosen.
 */
export function newContactRecord(kind: KRContactKind): KRContactRecord {
  return {
    id: '', kind, typeLabel: kind === 'entity' ? 'Business' : 'Individual', displayName: '', titlePrefix: null, firstName: null, middleName: null, lastName: null, suffix: null, preferredName: null, dob: null, ssn: null, ssnLast4: null, isMinor: false, isAttorney: false, email: null, phone: null,
    addressLine1: '', addressLine2: '', city: '', state: '', postalCode: '', status: 'active', notes: null, isClient: false, clientId: null, clientNumber: null, clientStatus: null, createdAt: '', updatedAt: null, detailsLoaded: true, relatedMatters: [], relatedContacts: [],
  }
}

/** The editor's header while a contact is new: "New Non-Client", "New Lead", "New Client", "New Entity - LLC". */
export function newContactTitle(type: NewContactType, kind: KRContactKind, draft: Pick<KRContactDraft, 'entitySubtype' | 'isClient'>): string {
  if (type === 'lead') return 'New Lead'
  return `New ${contactTypeLabel({ kind, isClient: false, clientStatus: null, leadLcid: null }, { entitySubtype: draft.entitySubtype, isClient: type === 'client' })}`
}

/**
 * The type after the **Is Client** box was ticked or cleared in create mode: ticked is Client; cleared is Business
 * for a business and Non-client for a person (a lead stays a lead only while the box stays clear).
 */
export function newContactTypeForClientBox(type: NewContactType, kind: KRContactKind, isClient: boolean): NewContactType {
  if (isClient) return 'client'
  if (type !== 'client') return type
  return kind === 'entity' ? 'business' : 'person'
}
