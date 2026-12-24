// file: apps/api/src/features/contacts/rules.ts
/**
 * Contacts: turning database rows into contact cards. Ported from the old
 * `apps/kr-homebase/.../api/kr-api-v1/contacts/route.ts` (GET). The row types, `serializeContacts` and its
 * helpers are copied unchanged, so every contact looks exactly as before: display name, type label, primary
 * email and phone, primary address, client account (direct or through a group), point of contact,
 * registered agent and related people. Resolved duplicates (`contact_resolution`) are left out.
 *
 * One field is new: `clientDisplayName`, the client account's own name, so the browser can build the billing
 * client list from contacts (plan item 3) and list a joint client once, under its own name.
 *
 * Added here (the old route did these inline): `applyLinkedAccounts` (the login account's email wins),
 * `toListItem` (drops the full SSN and date of birth from the list; see packages/contracts/src/contacts.ts),
 * `contactCollectionVersion` (the same SHA-256 as before, with Web Crypto instead of node:crypto) and
 * `changedSinceFloor`.
 */

import { clientMemberRoleLabel, clientStageOf, CONTACT_ADDRESS_TYPES, CONTACT_MAX_OTHER_EMAILS, CONTACT_MAX_OTHER_PHONES, ENTITY_ONLY_ROLES, occupationOfLookup, RELATIONSHIP_TYPE_INFO, relationshipLabel, relationshipTypeOfLookup, relationshipTypeOfRole, type AdvisorOccupation, type ContactAccountMembership, type ContactAddressType, type ContactDetail, type ContactListItem, type ContactOtherEmail, type ContactOtherPhone, type ContactPhoneKind, type RelationshipType } from '@krhomebase/contracts'
import type { ContactMatterRow, ContactPhotoRow, ContactTables } from './queries.ts'

/** A contact card before the login-account fields are added. */
export type SerializedContact = Omit<ContactDetail, 'linkedUserId' | 'isCurrentUser' | 'canEditLoginEmail'>

/** A login account linked to a person (columns of `user`). */
export type LinkedContactUser = { id: string; individual_id: string | null; email: string; updated_at: string | null }

/** A selectable individual projected for relationship fields in the editor. */
type PublicRelatedContact = {
  id: string
  displayName: string
  icid: string | null
  relationship?: string | null
  type?: RelationshipType | null
  occupation?: AdvisorOccupation | null
  occupationOther?: string | null
}

/** Individual row projection used by contacts aggregation. */
export type IndividualRow = {
  id: string
  icid: string | null
  title_prefix: string | null
  first_name: string
  middle_name: string | null
  last_name: string
  suffix: string | null
  preferred_name: string | null
  dob: string | null
  ssn: string | null
  ssn_last4: string | null
  is_minor: number | null
  is_attorney: number | null
  notes: string | null
  created_at: string
  updated_at: string | null
  /** The newest lead not yet converted (API patch 112); read only with one contact, null in the list. */
  lead_lcid?: string | null
  /** The date of death (migration 137, API patch 116), or null. */
  date_of_death?: string | null
}

/** Entity row projection used by contacts aggregation. */
export type EntityRow = {
  id: string
  ecid: string | null
  legal_name: string
  entity_subtype: string
  partnership_type?: string | null
  management_structure?: string | null
  ein?: string | null
  ein_last4?: string | null
  state_of_formation?: string | null
  formation_date?: string | null
  entity_status: string
  sos_file_number?: string | null
  state_taxpayer_number?: string | null
  xt_number?: string | null
  registered_agent_name?: string | null
  boi_status: string
  boi_confirmation_number?: string | null
  notes: string | null
  created_at: string
  updated_at: string | null
}

/** Contact-method row projection used by contacts aggregation. */
export type ContactMethodRow = {
  id: string
  individual_id?: string | null
  entity_id?: string | null
  contact_type: string
  value: string
  label: string | null
  is_primary: number
  valid_to?: string | null
  created_at: string
  updated_at?: string | null
}

/** Entity-to-individual relationship used to display a primary point of contact. */
export type EntityContactRow = {
  id: string
  entity_id: string
  individual_id: string
  role_lookup_id: string
  is_primary: number
  end_date?: string | null
  /** An advisor link's occupation (migration 183). */
  occupation_lookup_id?: string | null
  occupation_other?: string | null
  created_at?: string | null
  updated_at?: string | null
}

/** Two businesses linked, a type for each direction (`entity_relationship`, migration 183; docs/28). */
export type EntityRelationshipRow = {
  id: string
  entity_a_id: string
  entity_b_id: string
  a_to_b_relationship_lookup_id: string
  b_to_a_relationship_lookup_id: string
  valid_to?: string | null
  occupation_lookup_id?: string | null
  occupation_other?: string | null
  updated_at?: string | null
  created_at: string
}

/** Individual-to-individual relationship row used by related-contact projections. */
export type IndividualRelationshipRow = {
  id: string
  individual_a_id: string
  individual_b_id: string
  a_to_b_relationship_lookup_id: string
  b_to_a_relationship_lookup_id: string
  relationship_status: string
  valid_to?: string | null
  is_primary: number
  occupation_lookup_id?: string | null
  occupation_other?: string | null
  updated_at?: string | null
  created_at: string
}

/** Address row projected for contact-card enrichment. */
export type AddressRow = {
  id: string
  street1: string | null
  street2: string | null
  city: string | null
  state: string | null
  postal_code: string | null
  created_at?: string | null
  updated_at?: string | null
}

/** Link row connecting a contact identity to its primary address. */
export type ContactAddressLinkRow = {
  id: string
  individual_id?: string | null
  entity_id?: string | null
  address_id: string
  /** What the address is: an `address_type` row of the `lookup` table (API patch 110). Older reads may leave it out. */
  address_type_lookup_id?: string | null
  is_primary: number
  valid_to?: string | null
}

/** Client row projection used to mark contacts that have a client account. */
export type ContactClientRow = {
  id: string
  client_number: string
  client_type: string
  individual_id: string | null
  entity_id: string | null
  /** The client account's own name ("Ann & Bob Example" for a joint client). Added for the billing client list. */
  display_name?: string | null
  status: string
  updated_at?: string | null
  /** Practice account (migration 155; docs/19): 1 marks it. */
  is_practice?: number | null
  /** The staff member the practice account belongs to (API patch 133). */
  practice_owner_user_id?: string | null
  /** Where the account stands (migration 183; contracts `clientStageOf`). */
  prospect_status?: string | null
  proposal_sent_at?: string | null
  proposal_declined_at?: string | null
}

/** Client-member row used to mark group-client contacts. */
export type ContactClientMemberRow = {
  client_id: string
  individual_id: string | null
  entity_id: string | null
  end_date: string | null
  updated_at?: string | null
  /** API patch 116 (the list and slice loads read them; the delta's id-only reads do not). */
  member_role?: string | null
  is_primary?: number | null
  receives_bills?: number | null
  signs_engagement?: number | null
}

/** Durable source-to-target mapping used to suppress resolved duplicates. */
export type ContactResolutionRow = {
  source_kind: 'individual' | 'entity'
  source_contact_id: string
  operation: 'merge' | 'copy_and_inactivate' | 'inactivate'
}


// See the lookup table as described in Schema 9.0: docs/Schema_9.0/table_lookup.html (section "How KR Homebase uses this table").
// Rows of the choice lists `entity_contact_role` and `relationship_type`.
const ENTITY_CONTACT_ROLE_PRINCIPAL = 'lk_entity_contact_role_principal'
const ENTITY_CONTACT_ROLE_REGISTERED_AGENT = 'lk_entity_contact_role_registered_agent'
// See the lookup table as described in Schema 9.0: docs/Schema_9.0/table_lookup.html (section "How KR Homebase uses this table").
/**
 * The direction of an `individual_relationship` row that was removed from that person's list only (FB-0023, migration
 * 077, API patch 57): the row stays current for the other person, and this person's list leaves it out.
 */
export const RELATIONSHIP_SIDE_REMOVED_LOOKUP_ID = 'lk_relationship_side_removed'

/** The label of a role set elsewhere (point of contact, registered agent, executor, administrator, trustee), or null. */
const entityOnlyRoleLabel = (lookupId: string): string | null => {
  const role = lookupId.replace('lk_entity_contact_role_', '')
  return role in ENTITY_ONLY_ROLES ? ENTITY_ONLY_ROLES[role as keyof typeof ENTITY_ONLY_ROLES] : null
}

/** A link's type, occupation and words, as the open card shows them (docs/28; contracts `relationships.ts`). */
function linkFields(type: RelationshipType, row: { occupation_lookup_id?: string | null; occupation_other?: string | null }) {
  const occupation = occupationOfLookup(row.occupation_lookup_id)
  const occupationOther = row.occupation_other ?? null
  return { label: relationshipLabel(type, occupation, occupationOther), fields: { type, occupation, occupationOther } }
}

/** Where a client account stands, on a contact card. */
const clientStageFields = (client: ContactClientRow | null | undefined) => {
  if (!client) return { clientStage: null, clientProposalSentAt: null }
  const clientStage = clientStageOf({ status: client.status, prospectStatus: client.prospect_status ?? null, proposalSentAt: client.proposal_sent_at, proposalDeclinedAt: client.proposal_declined_at })
  return { clientStage, clientProposalSentAt: clientStage === 'proposal_sent' || clientStage === 'proposal_declined' ? (client.proposal_sent_at ?? null) : null }
}

/** A current photo row in the wire shape, or null when its image's size is unknown (FB-0019, API patch 58). */
export function serializeContactPhoto(row: ContactPhotoRow | undefined) {
  if (!row || !row.width || !row.height) return null
  return {
    assetId: row.media_asset_id,
    width: Number(row.width),
    height: Number(row.height),
    cropX: Number(row.crop_x),
    cropY: Number(row.crop_y),
    cropSize: Number(row.crop_size),
    updatedAt: row.updated_at ?? row.created_at,
  }
}

export function entityTypeLabel(row: EntityRow): string {
  const labels: Record<string, string> = {
    corporation: 'Corporation',
    estate: 'Estate',
    government: 'Government',
    llc: 'LLC',
    nonprofit: 'Nonprofit',
    partnership: 'Partnership',
    sole_prop: 'Sole Prop',
    trust: 'Trust',
  }
  if (row.entity_subtype === 'partnership' && row.partnership_type) return row.partnership_type.toUpperCase()
  return labels[row.entity_subtype] ?? row.entity_subtype
}

/** The columns `contactMethodSlots` needs; both the contacts read and the contact edit pass their rows. */
export type ContactMethodSlotRow = { id: string; contact_type: string; label?: string | null; is_primary: number; valid_to?: string | null; created_at: string }

/** The label the contact edit gives a phone saved in the additional (Cell) slot. Such a row never fills the primary slot. */
export const ADDITIONAL_PHONE_LABEL = 'Additional phone'

/**
 * The label a phone of each kind is saved with (API patch 110; the requester, Dec 6, 2026: "Yes build the phone and
 * address kind API"). These are the labels imported rows already carry (Work, Mobile and Home phone), so old and new rows
 * read the same way. No migration: the kind lives in the existing `label` column.
 */
export const PHONE_KIND_LABEL: Readonly<Record<ContactPhoneKind, string>> = { office: 'Work phone', cell: 'Mobile phone', home: 'Home phone', other: 'Other phone' }

/**
 * What a phone is, from its label: Mobile or Cell is cell; Work, Office, Business or Direct is office; Home is home; Other
 * is other. Anything else (Phone, Primary phone, Additional phone, no label) is null: the label does not say, and the
 * screen shows its default by position.
 *
 * @param label - The contact method's `label`.
 * @returns The kind, or null.
 */
export function phoneKindOfLabel(label: string | null | undefined): ContactPhoneKind | null {
  const words = (label ?? '').toLowerCase()
  if (/\b(mobile|cell)/.test(words)) return 'cell'
  if (/\b(work|office|business|direct)/.test(words)) return 'office'
  if (/\bhome\b/.test(words)) return 'home'
  if (/\bother\b/.test(words)) return 'other'
  return null
}

// See the lookup table as described in Schema 9.0: docs/Schema_9.0/table_lookup.html (section "How KR Homebase uses this table").
/** The `lookup` row id of an address type (category `address_type`): `lk_address_type_<value>` (API patch 110). */
export function addressTypeLookupId(type: ContactAddressType): string {
  return `lk_address_type_${type}`
}

/**
 * The address type an address link names, or null when it names none or a row this API does not know.
 *
 * @param lookupId - The link's `address_type_lookup_id`.
 * @returns The type, or null.
 */
export function addressTypeOfLookupId(lookupId: string | null | undefined): ContactAddressType | null {
  const value = lookupId?.startsWith('lk_address_type_') ? lookupId.slice('lk_address_type_'.length) : ''
  return (CONTACT_ADDRESS_TYPES as readonly string[]).includes(value) ? (value as ContactAddressType) : null
}

/** The type of one address of a contact, from its open link (API patch 110). */
function addressTypeOf(links: ContactAddressLinkRow[], kind: 'individual' | 'entity', contactId: string, addressId: string | undefined): ContactAddressType | null {
  if (!addressId) return null
  const link = links.find((candidate) => (kind === 'individual' ? candidate.individual_id === contactId : candidate.entity_id === contactId) && candidate.address_id === addressId && !candidate.valid_to)
  return addressTypeOfLookupId(link?.address_type_lookup_id)
}

/**
 * The rows behind the two slots of one contact type: the primary slot (Office phone, email, fax) and the additional
 * slot (Cell phone). The contacts read and the contact edit use this one rule, so a value saved in a slot is read back
 * in the same slot (FB-0012, API 1.2.0 patch 0).
 *
 * Stages: (1) the open rows of the type, oldest first (then by id); (2) the primary slot is the oldest row marked
 * primary, or, for older rows that carry no primary mark, the oldest open row not saved as an Additional phone (so a
 * contact with only a Cell number shows no Office number); (3) the additional slot is the oldest other open row that
 * is not marked primary.
 *
 * @param rows - Contact-method rows of one contact.
 * @param contactType - `email`, `phone` or `fax`.
 * @returns The row in each slot, or undefined for an empty slot.
 */
export function contactMethodSlots<T extends ContactMethodSlotRow>(rows: readonly T[], contactType: string): { primary: T | undefined; secondary: T | undefined } {
  // Stage 1: open rows, oldest first.
  const open = rows
    .filter((row) => row.contact_type === contactType && !row.valid_to)
    .sort((left, right) => left.created_at.localeCompare(right.created_at) || left.id.localeCompare(right.id))
  // Stage 2: the primary slot.
  const primary = open.find((row) => row.is_primary === 1) ?? open.find((row) => row.label !== ADDITIONAL_PHONE_LABEL)
  // Stage 3: the additional slot never repeats the primary slot's row.
  const secondary = open.find((row) => row !== primary && row.is_primary !== 1)
  return { primary, secondary }
}

/**
 * The phones after the two slots (API patch 128): every other open phone row, oldest first (then by id), at most
 * `CONTACT_MAX_OTHER_PHONES`. The contact edit uses the same rule to know which rows its `otherPhones` list holds.
 *
 * @param rows - Contact-method rows of one contact.
 * @returns The rows, in the order a screen lists them.
 */
export function otherPhoneRows<T extends ContactMethodSlotRow>(rows: readonly T[]): T[] {
  return otherMethodRows(rows, 'phone', CONTACT_MAX_OTHER_PHONES)
}

/**
 * The emails after the two slots (API patch 129; B001): the same rule as the phones, at most `CONTACT_MAX_OTHER_EMAILS`.
 *
 * @param rows - Contact-method rows of one contact.
 * @returns The rows, in the order a screen lists them.
 */
export function otherEmailRows<T extends ContactMethodSlotRow>(rows: readonly T[]): T[] {
  return otherMethodRows(rows, 'email', CONTACT_MAX_OTHER_EMAILS)
}

/** Every open row of one type after its two slots, oldest first (then by id), at most `max` (API patches 128 and 129). */
function otherMethodRows<T extends ContactMethodSlotRow>(rows: readonly T[], contactType: string, max: number): T[] {
  const { primary, secondary } = contactMethodSlots(rows, contactType)
  return rows
    .filter((row) => row.contact_type === contactType && !row.valid_to && row !== primary && row !== secondary)
    .sort((left, right) => left.created_at.localeCompare(right.created_at) || left.id.localeCompare(right.id))
    .slice(0, max)
}

/** The wire shape of the phones after the two slots (API patch 128). */
function otherPhonesOf(rows: ContactMethodRow[]): ContactOtherPhone[] {
  return otherPhoneRows(rows).map((row) => ({ id: row.id, phone: row.value, phoneKind: phoneKindOfLabel(row.label) }))
}

/** The wire shape of the emails after the two slots (API patch 129). */
function otherEmailsOf(rows: ContactMethodRow[]): ContactOtherEmail[] {
  return otherEmailRows(rows).map((row) => ({ id: row.id, email: row.value }))
}

/**
 * Selects the primary value for a contact type.
 *
 * @param rows - Candidate contact-method rows.
 * @param contactType - Desired contact type.
 * @returns Primary value or first matching value.
 */
function primaryContactValue(rows: ContactMethodRow[], contactType: string): string | null {
  return contactMethodSlots(rows, contactType).primary?.value ?? null
}

/** Builds a stable display name for an individual relationship target. */
function individualPublicName(row: IndividualRow): string {
  return row.preferred_name || [row.first_name, row.middle_name, row.last_name].filter(Boolean).join(' ')
}

/** Converts one individual row to the compact selector option shape. */
function relatedContactOption(row: IndividualRow, link?: ReturnType<typeof linkFields>): PublicRelatedContact {
  return { id: row.id, displayName: individualPublicName(row), icid: row.icid ?? null, relationship: link?.label ?? null, ...link?.fields }
}

/**
 * Selects the additional (Cell) value for a contact type. Before API 1.2.0 a lone unmarked phone was shown in both
 * slots; it now shows only in the primary slot (`contactMethodSlots`).
 */
function secondaryContactValue(rows: ContactMethodRow[], contactType: string): string | null {
  return contactMethodSlots(rows, contactType).secondary?.value ?? null
}

function primaryAddress(
  links: ContactAddressLinkRow[],
  addresses: AddressRow[],
  kind: 'individual' | 'entity',
  contactId: string,
): AddressRow | null {
  const matching = links
    .filter((link) => (kind === 'individual' ? link.individual_id === contactId : link.entity_id === contactId) && !link.valid_to)
    .sort((left, right) => right.is_primary - left.is_primary)
  const addressId = matching[0]?.address_id
  return addressId ? addresses.find((address) => address.id === addressId) ?? null : null
}

/**
 * A contact's current addresses after the primary one, oldest link first (API patch 108). The primary is the one
 * `primaryAddress` picks, so the two never show the same address.
 */
function otherAddresses(
  links: ContactAddressLinkRow[],
  addresses: AddressRow[],
  kind: 'individual' | 'entity',
  contactId: string,
): AddressRow[] {
  const primary = primaryAddress(links, addresses, kind, contactId)
  const seen = new Set<string>(primary ? [primary.id] : [])
  const others: AddressRow[] = []
  for (const link of links) {
    if ((kind === 'individual' ? link.individual_id !== contactId : link.entity_id !== contactId) || link.valid_to || seen.has(link.address_id)) continue
    const address = addresses.find((candidate) => candidate.id === link.address_id)
    if (!address) continue
    seen.add(address.id)
    others.push(address)
  }
  return others
}

/** An address as the contact record carries it, with its type from the contact's link (API patch 110). */
function otherAddressOf(address: AddressRow, addressType: ContactAddressType | null) {
  return { id: address.id, addressLine1: address.street1 ?? '', addressLine2: address.street2 ?? '', city: address.city ?? '', state: address.state ?? '', postalCode: address.postal_code ?? '', addressType }
}

function clientForContact(
  clients: ContactClientRow[],
  members: ContactClientMemberRow[],
  kind: 'individual' | 'entity',
  contactId: string,
): ContactClientRow | null {
  const matching = clients.filter((client) => kind === 'individual' ? client.individual_id === contactId : client.entity_id === contactId)
  if (matching.length) return matching.find((client) => client.status === 'active') ?? matching[0] ?? null
  // API patch 119 (the requester, Dec 7, 2026: "Clint still shows up as client 091. Do we want that?"): a contact with no
  // account of its own is the Client of an account only where it is a client there (Primary, Spouse, Co-client). An
  // Executor, Trustee, Agent or a business's Member acts for the account without being its Client, so it shows only as a
  // membership pill ("Executor 091"). Several such accounts are chosen the same way every time: an active one, the
  // Primary first, then Spouse, then Co-client, then the lowest number (before, the first row read won).
  const clientMemberships = members.filter(
    (member) => (kind === 'individual' ? member.individual_id === contactId : member.entity_id === contactId) && !member.end_date && memberIsClient(member),
  )
  const ranked = clientMemberships
    .map((member) => ({ member, client: clients.find((client) => client.id === member.client_id) }))
    .filter((entry): entry is { member: ContactClientMemberRow; client: ContactClientRow } => Boolean(entry.client))
    .sort(
      (left, right) =>
        Number(right.client.status === 'active') - Number(left.client.status === 'active') ||
        memberClientRank(left.member) - memberClientRank(right.member) ||
        left.client.client_number.localeCompare(right.client.client_number),
    )
  return ranked[0]?.client ?? null
}

/**
 * The account roles that make a member a Client of the account (API patch 119). The role decides, not `is_primary`: an
 * estate's Executor is its primary member and still not its Client. A row read without its role counts, as before.
 */
const CLIENT_MEMBER_CLIENT_ROLES = ['primary', 'spouse', 'co_client'] as const

function memberIsClient(member: ContactClientMemberRow): boolean {
  if (member.member_role === undefined) return true
  return (CLIENT_MEMBER_CLIENT_ROLES as readonly string[]).includes(member.member_role ?? '')
}

function memberClientRank(member: ContactClientMemberRow): number {
  if (Number(member.is_primary) === 1 || member.member_role === 'primary') return 0
  const index = (CLIENT_MEMBER_CLIENT_ROLES as readonly string[]).indexOf(member.member_role ?? '')
  return index < 0 ? CLIENT_MEMBER_CLIENT_ROLES.length : index
}

/**
 * The accounts a contact belongs to as an open member, besides its own (API patch 116): a joint account, the estate
 * an executor acts for. Number order.
 */
function accountMembershipsOf(clients: ContactClientRow[], members: ContactClientMemberRow[], kind: 'individual' | 'entity', contactId: string): ContactAccountMembership[] {
  return members
    .filter((member) => (kind === 'individual' ? member.individual_id === contactId : member.entity_id === contactId) && !member.end_date)
    .map((member) => {
      const client = clients.find((candidate) => candidate.id === member.client_id)
      if (!client) return null
      return {
        clientId: client.id,
        clientNumber: client.client_number,
        displayName: client.display_name ?? null,
        clientType: client.client_type,
        role: member.member_role ?? 'member',
        roleLabel: clientMemberRoleLabel(member.member_role),
        isPrimary: Number(member.is_primary) === 1,
        receivesBills: Number(member.receives_bills) === 1,
        signsEngagement: Number(member.signs_engagement) === 1,
      }
    })
    .filter((membership): membership is ContactAccountMembership => Boolean(membership))
    .filter((membership, index, all) => all.findIndex((other) => other.clientId === membership.clientId) === index)
    .sort((left, right) => left.clientNumber.localeCompare(right.clientNumber))
}

/** Returns the newest usable source timestamp for a contact projection. */
export function latestContactTimestamp(...timestamps: Array<string | null | undefined>): string | null {
  const usable = timestamps.filter((timestamp): timestamp is string => Boolean(timestamp))
  if (usable.length === 0) return null
  return usable.reduce((latest, timestamp) => (timestamp > latest ? timestamp : latest))
}

/**
 * Converts individual and entity rows to card-ready contact objects.
 *
 * @param individuals - Individual rows.
 * @param entities - Entity rows.
 * @param individualMethods - Individual contact methods.
 * @param entityMethods - Entity contact methods.
 * @returns Combined public contacts.
 */
export function serializeContacts(
  individuals: IndividualRow[],
  entities: EntityRow[],
  individualMethods: ContactMethodRow[],
  entityMethods: ContactMethodRow[],
  clients: ContactClientRow[],
  clientMembers: ContactClientMemberRow[],
  individualAddressLinks: ContactAddressLinkRow[],
  entityAddressLinks: ContactAddressLinkRow[],
  addresses: AddressRow[],
  entityContactLinks: EntityContactRow[],
  individualRelationships: IndividualRelationshipRow[],
  resolutions: ContactResolutionRow[],
  contactPhotos: ContactPhotoRow[] = [],
  clientMatters: ContactMatterRow[] = [],
  entityRelationships: EntityRelationshipRow[] = [],
): SerializedContact[] {
  const mattersOf = clientMattersBy(clientMatters)
  const photoOf = (kind: 'individual' | 'entity', id: string) => serializeContactPhoto(contactPhotos.find((photo) => photo.contact_kind === kind && photo.contact_id === id))
  const resolvedIds = new Set(resolutions.map((resolution) => `${resolution.source_kind}:${resolution.source_contact_id}`))
  const individualContacts = individuals.map((row) => {
    const methods = individualMethods.filter((method) => method.individual_id === row.id)
    const address = primaryAddress(individualAddressLinks, addresses, 'individual', row.id)
    const moreAddresses = otherAddresses(individualAddressLinks, addresses, 'individual', row.id)
    const fullName = [row.first_name, row.middle_name, row.last_name].filter(Boolean).join(' ')
    const client = clientForContact(clients, clientMembers, 'individual', row.id)
    const relatedContacts = individualRelationships
      .filter((relationship) => (relationship.individual_a_id === row.id || relationship.individual_b_id === row.id) && !relationship.valid_to && relationship.relationship_status === 'current')
      .map((relationship) => {
        const isA = relationship.individual_a_id === row.id
        const relatedId = isA ? relationship.individual_b_id : relationship.individual_a_id
        const related = individuals.find((individual) => individual.id === relatedId)
        if (!related) return null
        const lookupId = isA ? relationship.a_to_b_relationship_lookup_id : relationship.b_to_a_relationship_lookup_id
        // Removed from this person's list only (FB-0023): the other person still lists this one.
        if (lookupId === RELATIONSHIP_SIDE_REMOVED_LOOKUP_ID) return null
        return relatedContactOption(related, linkFields(relationshipTypeOfLookup(lookupId) ?? 'related_contact', relationship))
      })
      .filter((related): related is PublicRelatedContact => Boolean(related))
    // API patch 58: the businesses this person is linked to, with the role (Related Entities on the card).
    const relatedEntities = entityContactLinks
      .filter((link) => link.individual_id === row.id && !link.end_date)
      .map((link) => {
        const entity = entities.find((candidate) => candidate.id === link.entity_id)
        if (!entity) return null
        const entityClient = clientForContact(clients, clientMembers, 'entity', entity.id)
        const base = { id: entity.id, displayName: entity.legal_name, ecid: entity.ecid ?? null, clientNumber: entityClient?.client_number ?? null }
        const setElsewhere = entityOnlyRoleLabel(link.role_lookup_id)
        if (setElsewhere) return { ...base, role: setElsewhere, type: null }
        // The role says what the person is to the business; the person's card says what the business is to them.
        const { label, fields } = linkFields(RELATIONSHIP_TYPE_INFO[relationshipTypeOfRole(link.role_lookup_id) ?? 'related_contact'].opposite, link)
        return { ...base, role: label, ...fields }
      })
      .filter((related): related is NonNullable<typeof related> => Boolean(related))
      // One line per business and role; the name order of the card.
      .filter((related, index, all) => all.findIndex((other) => other.id === related.id && other.role === related.role) === index)
      .sort((left, right) => left.displayName.localeCompare(right.displayName))
    return {
      id: row.id,
      kind: 'individual' as const,
      relatedEntities,
      photo: photoOf('individual', row.id),
      icid: row.icid ?? null,
      typeLabel: 'Person',
      displayName: row.preferred_name || fullName,
      titlePrefix: row.title_prefix,
      firstName: row.first_name,
      middleName: row.middle_name,
      lastName: row.last_name,
      suffix: row.suffix,
      preferredName: row.preferred_name,
      dob: row.dob,
      ssn: row.ssn,
      ssnLast4: row.ssn_last4,
      isMinor: row.is_minor === 1,
      isAttorney: row.is_attorney === 1,
      dateOfDeath: row.date_of_death ?? null,
      accountMemberships: accountMembershipsOf(clients, clientMembers, 'individual', row.id),
      leadLcid: row.lead_lcid ?? null,
      email: primaryContactValue(methods, 'email'),
      // API patch 129: the second email, from the same slot rule as the second phone.
      emailSecondary: secondaryContactValue(methods, 'email'),
      phone: primaryContactValue(methods, 'phone'),
      phoneSecondary: secondaryContactValue(methods, 'phone'),
      phoneKind: phoneKindOfLabel(contactMethodSlots(methods, 'phone').primary?.label),
      phoneSecondaryKind: phoneKindOfLabel(contactMethodSlots(methods, 'phone').secondary?.label),
      // API patch 128: the phones after the first two.
      otherPhones: otherPhonesOf(methods),
      otherEmails: otherEmailsOf(methods),
      fax: primaryContactValue(methods, 'fax'),
      website: primaryContactValue(methods, 'web'),
      addressLine1: address?.street1 ?? '',
      addressLine2: address?.street2 ?? '',
      city: address?.city ?? '',
      state: address?.state ?? '',
      postalCode: address?.postal_code ?? '',
      addressType: addressTypeOf(individualAddressLinks, 'individual', row.id, address?.id),
      otherAddresses: moreAddresses.map((other) => otherAddressOf(other, addressTypeOf(individualAddressLinks, 'individual', row.id, other.id))),
      status: 'individual',
      notes: row.notes,
      relatedContacts,
      isClient: client?.status === 'active',
      clientId: client?.id ?? null,
      clientNumber: client?.client_number ?? null,
      clientDisplayName: client?.display_name ?? null,
      clientType: client?.client_type ?? null,
      clientStatus: client?.status ?? null,
      ...clientStageFields(client),
      clientIsPractice: Number(client?.is_practice ?? 0) === 1,
      clientPracticeOwnerUserId: Number(client?.is_practice ?? 0) === 1 ? (client?.practice_owner_user_id ?? null) : null,
      relatedMatters: client ? (mattersOf.get(client.id)?.matters ?? []) : [],
      createdAt: row.created_at,
      updatedAt: latestContactTimestamp(
        row.updated_at,
        ...methods.map((method) => method.updated_at ?? method.created_at),
        address?.updated_at,
        ...moreAddresses.map((other) => other.updated_at),
        client?.updated_at,
        client ? mattersOf.get(client.id)?.latest : null,
        // A membership saved or ended (API patch 116) changes the contact's account numbers.
        ...clientMembers.filter((member) => member.individual_id === row.id).map((member) => member.updated_at),
      ),
    }
  })

  const entityContacts = entities.map((row) => {
    const methods = entityMethods.filter((method) => method.entity_id === row.id)
    const address = primaryAddress(entityAddressLinks, addresses, 'entity', row.id)
    const moreAddresses = otherAddresses(entityAddressLinks, addresses, 'entity', row.id)
    const client = clientForContact(clients, clientMembers, 'entity', row.id)
    const primaryContactLink = entityContactLinks
      .filter((link) => link.entity_id === row.id && !link.end_date && link.role_lookup_id === ENTITY_CONTACT_ROLE_PRINCIPAL)
      .sort((left, right) => right.is_primary - left.is_primary)[0]
    const pointOfContact = primaryContactLink
      ? individuals.find((individual) => individual.id === primaryContactLink.individual_id)
      : null
    const pointOfContactOption = pointOfContact ? relatedContactOption(pointOfContact) : null
    const registeredAgentLink = entityContactLinks
      .filter((link) => link.entity_id === row.id && !link.end_date && link.role_lookup_id === ENTITY_CONTACT_ROLE_REGISTERED_AGENT)
      .sort((left, right) => right.is_primary - left.is_primary)[0]
    const registeredAgent = registeredAgentLink
      ? individuals.find((individual) => individual.id === registeredAgentLink.individual_id)
      : null
    const relatedContacts = entityContactLinks
      .filter((link) => link.entity_id === row.id && !link.end_date)
      .map((link) => {
        const type = relationshipTypeOfRole(link.role_lookup_id)
        const related = type ? individuals.find((individual) => individual.id === link.individual_id) : null
        return type && related ? relatedContactOption(related, linkFields(type, link)) : null
      })
      .filter((related): related is PublicRelatedContact => Boolean(related))
    // API patch 154: the businesses linked to this one, by what each is to it.
    const relatedEntities = entityRelationships
      .filter((link) => (link.entity_a_id === row.id || link.entity_b_id === row.id) && !link.valid_to)
      .flatMap((link) => {
        const isA = link.entity_a_id === row.id
        const entity = entities.find((candidate) => candidate.id === (isA ? link.entity_b_id : link.entity_a_id))
        if (!entity) return []
        const { label, fields } = linkFields(relationshipTypeOfLookup(isA ? link.a_to_b_relationship_lookup_id : link.b_to_a_relationship_lookup_id) ?? 'related_contact', link)
        return [{ id: entity.id, displayName: entity.legal_name, ecid: entity.ecid ?? null, clientNumber: clientForContact(clients, clientMembers, 'entity', entity.id)?.client_number ?? null, role: label, ...fields }]
      })
      .sort((left, right) => left.displayName.localeCompare(right.displayName))
    return {
      id: row.id,
      kind: 'entity' as const,
      relatedEntities,
      dateOfDeath: null,
      accountMemberships: accountMembershipsOf(clients, clientMembers, 'entity', row.id),
      photo: photoOf('entity', row.id),
      ecid: row.ecid ?? null,
      entitySubtype: row.entity_subtype,
      partnershipType: row.partnership_type ?? null,
      managementStructure: row.management_structure ?? null,
      ein: row.ein ?? null,
      einLast4: row.ein_last4 ?? null,
      stateOfFormation: row.state_of_formation ?? null,
      formationDate: row.formation_date ?? null,
      entityStatus: row.entity_status,
      sosFileNumber: row.sos_file_number ?? null,
      stateTaxpayerNumber: row.state_taxpayer_number ?? null,
      xtNumber: row.xt_number ?? null,
      registeredAgentName: row.registered_agent_name ?? null,
      boiStatus: row.boi_status ?? null,
      boiConfirmationNumber: row.boi_confirmation_number ?? null,
      pointOfContactName: pointOfContactOption?.displayName ?? null,
      pointOfContact: pointOfContactOption,
      registeredAgent: registeredAgent ? relatedContactOption(registeredAgent) : null,
      typeLabel: entityTypeLabel(row),
      displayName: row.legal_name,
      titlePrefix: null,
      firstName: null,
      middleName: null,
      lastName: null,
      suffix: null,
      preferredName: null,
      dob: null,
      ssn: null,
      ssnLast4: null,
      isMinor: false,
      isAttorney: false,
      leadLcid: null,
      email: primaryContactValue(methods, 'email'),
      // API patch 129: the second email, from the same slot rule as the second phone.
      emailSecondary: secondaryContactValue(methods, 'email'),
      phone: primaryContactValue(methods, 'phone'),
      phoneSecondary: secondaryContactValue(methods, 'phone'),
      phoneKind: phoneKindOfLabel(contactMethodSlots(methods, 'phone').primary?.label),
      phoneSecondaryKind: phoneKindOfLabel(contactMethodSlots(methods, 'phone').secondary?.label),
      // API patch 128: the phones after the first two.
      otherPhones: otherPhonesOf(methods),
      otherEmails: otherEmailsOf(methods),
      fax: primaryContactValue(methods, 'fax'),
      website: primaryContactValue(methods, 'web'),
      addressLine1: address?.street1 ?? '',
      addressLine2: address?.street2 ?? '',
      city: address?.city ?? '',
      state: address?.state ?? '',
      postalCode: address?.postal_code ?? '',
      addressType: addressTypeOf(entityAddressLinks, 'entity', row.id, address?.id),
      otherAddresses: moreAddresses.map((other) => otherAddressOf(other, addressTypeOf(entityAddressLinks, 'entity', row.id, other.id))),
      status: `${row.entity_subtype} / ${row.entity_status}`,
      notes: row.notes,
      relatedContacts,
      isClient: client?.status === 'active',
      clientId: client?.id ?? null,
      clientNumber: client?.client_number ?? null,
      clientDisplayName: client?.display_name ?? null,
      clientType: client?.client_type ?? null,
      clientStatus: client?.status ?? null,
      ...clientStageFields(client),
      clientIsPractice: Number(client?.is_practice ?? 0) === 1,
      clientPracticeOwnerUserId: Number(client?.is_practice ?? 0) === 1 ? (client?.practice_owner_user_id ?? null) : null,
      relatedMatters: client ? (mattersOf.get(client.id)?.matters ?? []) : [],
      createdAt: row.created_at,
      updatedAt: latestContactTimestamp(
        row.updated_at,
        ...methods.map((method) => method.updated_at ?? method.created_at),
        address?.updated_at,
        ...moreAddresses.map((other) => other.updated_at),
        client ? mattersOf.get(client.id)?.latest : null,
        ...entityContactLinks
          .filter((link) => link.entity_id === row.id)
          .map((link) => link.updated_at ?? link.created_at),
        client?.updated_at,
      ),
    }
  })

  return [...individualContacts, ...entityContacts].filter((contact) => !resolvedIds.has(`${contact.kind}:${contact.id}`))
}

/** One matter on a contact card (contracts `ContactMatter`). */
type ContactMatterItem = { id: string; matterNumber: string; title: string; status: string | null }

/**
 * Each client account's matters in the wire shape, by number, one line per matter (a matter may name its client in
 * more than one `matter_party` row), with the newest change among them (API patch 62). A matter's change is part of
 * the contact's `updatedAt`, so the collection version moves when a matter is added or renamed.
 */
export function clientMattersBy(rows: readonly ContactMatterRow[]): Map<string, { matters: ContactMatterItem[]; latest: string | null }> {
  const rVal = new Map<string, { matters: ContactMatterItem[]; latest: string | null }>()
  for (const row of rows) {
    const entry = rVal.get(row.client_id) ?? { matters: [], latest: null }
    if (!entry.matters.some((matter) => matter.id === row.id)) {
      entry.matters.push({ id: row.id, matterNumber: row.matter_number, title: row.title, status: row.status_label ?? null })
      entry.latest = latestContactTimestamp(entry.latest, row.updated_at, row.created_at)
    }
    rVal.set(row.client_id, entry)
  }
  for (const entry of rVal.values()) entry.matters.sort((left, right) => left.matterNumber.localeCompare(right.matterNumber, undefined, { numeric: true }))
  return rVal
}

/** Creates a stable revision for the current contact collection (unchanged rule; Web Crypto SHA-256). */
export async function contactCollectionVersion(contacts: ReadonlyArray<{ kind: string; id: string; updatedAt: string | null; createdAt: string }>): Promise<string> {
  const revisionInput = contacts
    .map((contact) => `${contact.kind}:${contact.id}:${contact.updatedAt ?? contact.createdAt}`)
    .sort()
    .join('|')
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(revisionInput))
  const rVal = [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
  return rVal
}

/**
 * Lower bound for "changed since": the day before `since`, at midnight, in the
 * space-separated form. Rows written by SQLite CURRENT_TIMESTAMP
 * ('2026-09-28 14:00:00') and by the app (ISO '2026-09-28T14:00:00.000Z') both
 * compare correctly against it; the extra day only adds a few rows. (Unchanged.)
 */
export function changedSinceFloor(since: string, now = Date.now()): string {
  const parsed = Date.parse(since)
  const day = new Date((Number.isFinite(parsed) ? parsed : now) - 24 * 60 * 60 * 1000)
  const rVal = `${day.toISOString().slice(0, 10)} 00:00:00`
  return rVal
}

/** The login account's email is authoritative for linked individuals in both list and detail views (unchanged). */
export function applyLinkedAccounts(
  contacts: SerializedContact[],
  linkedUsers: LinkedContactUser[],
  session: { userId: string; role: string },
): ContactDetail[] {
  const rVal = contacts.map((contact) => {
    const accounts = contact.kind === 'individual' ? linkedUsers.filter((row) => row.individual_id === contact.id) : []
    const account = accounts.length === 1 ? accounts[0] : undefined
    return {
      ...contact,
      email: account?.email ?? contact.email,
      linkedUserId: account?.id ?? null,
      isCurrentUser: account?.id === session.userId,
      canEditLoginEmail: accounts.length === 0 || (accounts.length === 1 && (session.role === 'super_admin' || account?.id === session.userId)),
      updatedAt: latestContactTimestamp(contact.updatedAt, ...accounts.map((row) => row.updated_at)),
    }
  })
  return rVal
}

/**
 * The list form of a contact: everything except the full SSN and the date of birth.
 * Why: the list is cached in the browser for hours; see packages/contracts/src/contacts.ts. To send them in
 * the list again, return `contact` unchanged here and add the two fields to `ContactListItem`.
 */
export function toListItem(contact: ContactDetail): ContactListItem {
  const { ssn: _ssn, dob: _dob, ...rVal } = contact
  return rVal
}

/** Turns the loaded tables into contact cards (the serializer's arguments, in its order). */
export function serializeContactTables(tables: ContactTables): SerializedContact[] {
  return serializeContacts(
    tables.individuals,
    tables.entities,
    tables.individualMethods,
    tables.entityMethods,
    tables.clients,
    tables.clientMembers,
    tables.individualAddressLinks,
    tables.entityAddressLinks,
    tables.addresses,
    tables.entityContactLinks,
    tables.individualRelationships,
    tables.resolutions,
    tables.contactPhotos ?? [],
    tables.clientMatters ?? [],
    tables.entityRelationships ?? [],
  )
}
