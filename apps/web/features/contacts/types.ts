// file: apps/web/features/contacts/types.ts
/**
 * Contact record shapes used in the browser. Ported from the old `hb-components/modules/contacts/types.ts`.
 * Changes: `KRContactRecord` no longer extends the old ledger row type (the ledger comes with Contacts Manager),
 * and it gains `clientDisplayName`, the client account's own name (for the billing client list).
 *
 * `dob` and `ssn` are filled only after one contact is opened (`GET /v1/contacts/{id}`). Records from the list
 * or the browser cache always have them as null; see packages/contracts/src/contacts.ts for why.
 */

import type { AdvisorOccupation, ClientStage, ContactAccountMembership, RelatedLinkInput, RelationshipType } from '@krhomebase/contracts'

export type KRContactKind = 'individual' | 'entity'

export interface KRRelatedMatter {
  id: string
  matterNumber: string
  title: string
  role: string
  status: string
}

export interface KRRelatedContact {
  id: string
  displayName: string
  icid?: string | null
  /** The words a card shows: "Parent", "Advisor · CPA". */
  relationship?: string | null
  /** The type behind them (docs/28, web patch 723); null for a role set elsewhere. */
  type?: RelationshipType | null
  occupation?: AdvisorOccupation | null
  occupationOther?: string | null
}

/** A business a person is linked to, with the person's role there (Related Entities; API patch 58). */
export interface KRRelatedEntity {
  id: string
  displayName: string
  ecid: string | null
  clientNumber: string | null
  /** What the business is to this contact ("Employer"), or the person's role there ("Point of contact"). */
  role: string
  /** The type behind it (docs/28, web patch 723); null for a role set elsewhere. */
  type?: RelationshipType | null
  occupation?: AdvisorOccupation | null
  occupationOther?: string | null
}

/** A contact's current photo and its circle (FB-0019, web patch 586); see `ContactPhoto` in the contracts. */
export interface KRContactPhoto {
  assetId: string
  width: number
  height: number
  cropX: number
  cropY: number
  cropSize: number
  updatedAt: string
}

/** One more address of a contact (web patch 661). `id` is the address's id; a new one in a draft has none. */
/** A phone after `phone` and `phoneSecondary` (web patch 694, API patch 128); `id` is absent on one not saved yet. */
/** One email after the first two (web patch 695, API patch 129). */
export interface KRContactEmail {
  id?: string
  email: string
}

export interface KRContactPhone {
  id?: string
  phone: string
  /** office, cell, home or other; empty when the saved label does not say. */
  phoneKind?: string
}

export interface KRContactAddress {
  id?: string
  addressLine1: string
  addressLine2: string
  city: string
  state: string
  postalCode: string
  /** What the address is (web patch 666, API patch 110): an `address_type` value (home, mailing, business, billing, registered_office); empty or absent when never said. */
  addressType?: string
}

export interface KRContactRecord {
  id: string
  kind: KRContactKind
  icid?: string | null
  ecid?: string | null
  typeLabel: string
  displayName: string
  /** Entity identity and compliance columns; null for individual contacts. */
  entitySubtype?: string | null
  partnershipType?: string | null
  managementStructure?: string | null
  ein?: string | null
  einLast4?: string | null
  stateOfFormation?: string | null
  formationDate?: string | null
  entityStatus?: string | null
  sosFileNumber?: string | null
  stateTaxpayerNumber?: string | null
  xtNumber?: string | null
  registeredAgentName?: string | null
  boiStatus?: string | null
  boiConfirmationNumber?: string | null
  /** Read-only relationship summaries until entity relationship editing is available. */
  pointOfContactName?: string | null
  pointOfContact?: KRRelatedContact | null
  registeredAgent?: KRRelatedContact | null
  foreignRegistrations?: string[]
  titlePrefix: string | null
  firstName: string | null
  middleName: string | null
  lastName: string | null
  suffix: string | null
  preferredName: string | null
  dob: string | null
  ssn: string | null
  ssnLast4: string | null
  isMinor: boolean
  isAttorney: boolean
  /** A person who has died: the date of death, YYYY-MM-DD (web patch 673, API patch 116); null otherwise. */
  dateOfDeath?: string | null
  /** The accounts this contact belongs to as a member: a joint account, an estate it acts for (web patch 673, API patch 116). */
  accountMemberships?: ContactAccountMembership[]
  email: string | null
  /** The second email (web patch 695, API patch 129): the secondary email row; null when there is none. The others are `otherEmails`; the card shows these two. */
  emailSecondary?: string | null
  /** Linked login account, resolved by individual_id on the server. */
  linkedUserId?: string | null
  isCurrentUser?: boolean
  canEditLoginEmail?: boolean
  phone: string | null
  /** Optional second generic phone row; the schema does not assign it a semantic type. */
  phoneSecondary?: string | null
  /** What `phone` and `phoneSecondary` are (office, cell, home, other), read from their labels; null when a label does not say (web patch 666, API patch 110). */
  phoneKind?: string | null
  phoneSecondaryKind?: string | null
  /** A person who is a lead: their newest lead's LCID, not yet converted (web patch 667; read only with one contact). */
  leadLcid?: string | null
  fax?: string | null
  /** Web address, `https://...` (web patch 635). */
  website?: string | null
  addressLine1: string
  addressLine2: string
  city: string
  state: string
  postalCode: string
  /** The addresses after the primary one (web patch 661, API patch 108); absent from an older API or cache. */
  otherAddresses?: KRContactAddress[]
  /** The phones after `phone` and `phoneSecondary`, ten in all (web patch 694, API patch 128); absent from an older API or cache. */
  otherPhones?: KRContactPhone[]
  /** The emails after `email` and `emailSecondary`, ten in all (web patch 695, API patch 129); absent from an older API or cache. */
  otherEmails?: KRContactEmail[]
  /** What the primary address is (web patch 666, API patch 110); null when never said. */
  addressType?: string | null
  status: string
  notes: string | null
  isClient: boolean
  clientId: string | null
  clientNumber: string | null
  /** The client account's own name ("Ann & Bob Example" for a joint client). New in this repository. */
  clientDisplayName?: string | null
  clientType?: string | null
  clientStatus: string | null
  /** Where the client account stands (docs/28, web patch 723): client, proposal_sent, proposal_declined or past; null without one. */
  clientStage?: ClientStage | null
  /** When the open or declined proposal went out (ISO time). */
  clientProposalSentAt?: string | null
  /** The client account is a practice account (web patch 698, migration 155; docs/19): drawn with the Practice pill. Absent from an older API or cache. */
  clientIsPractice?: boolean
  /** The staff member (user id) a practice account belongs to (web patch 699, API patch 133). */
  clientPracticeOwnerUserId?: string | null
  createdAt: string
  updatedAt: string | null
  /** Whether detail-only fields were loaded from an authorized server response. */
  detailsLoaded?: boolean
  relatedMatters: KRRelatedMatter[]
  relatedContacts: KRRelatedContact[]
  /** A person's businesses (web patch 586); empty for an entity, and in a cache written before. */
  relatedEntities?: KRRelatedEntity[]
  /** The current photo, or null (FB-0019, web patch 586). */
  photo?: KRContactPhoto | null
}

/** The contact editor's working copy (unchanged from the old types.ts). Text fields are strings; empty means none. */
export interface KRContactDraft {
  displayName: string
  /** Entity identity and compliance fields edited by the entity sections. */
  entitySubtype?: string
  partnershipType?: string
  managementStructure?: string
  ein?: string
  stateOfFormation?: string
  formationDate?: string
  entityStatus?: string
  sosFileNumber?: string
  stateTaxpayerNumber?: string
  xtNumber?: string
  registeredAgentName?: string
  boiStatus?: string
  boiConfirmationNumber?: string
  titlePrefix?: string
  firstName?: string
  middleName?: string
  lastName?: string
  suffix?: string
  preferredName?: string
  dob?: string
  /** A person's date of death, YYYY-MM-DD; empty for none (web patch 673). */
  dateOfDeath?: string
  ssn?: string
  isAttorney?: boolean
  email: string
  /** The second email (web patch 695); empty for none. */
  emailSecondary?: string
  phone: string
  phoneSecondary?: string
  /** The phone kinds (web patch 666): empty means the saved label does not say; the editor shows its default by place. */
  phoneKind?: string
  phoneSecondaryKind?: string
  fax?: string
  website?: string
  addressLine1: string
  addressLine2: string
  city: string
  state: string
  postalCode: string
  /** The addresses after the primary one (web patch 661): sent only when they differ from the saved ones. */
  otherAddresses?: KRContactAddress[]
  /** The phones after the first two (web patch 694): sent only when they differ from the saved ones. */
  otherPhones?: KRContactPhone[]
  /** The emails after the first two (web patch 695): sent only when they differ from the saved ones. */
  otherEmails?: KRContactEmail[]
  /** What the primary address is (web patch 666); empty when never said. */
  addressType?: string
  notes: string
  isClient?: boolean
  pointOfContactId?: string | null
  registeredAgentId?: string | null
  /**
   * People taken off this person's Related Contacts who stay on their own list ("Only <name>'s list", FB-0023, web
   * patch 585). Anyone else removed leaves both lists. Sent as `relatedContactsRemovedHereOnly`.
   */
  relatedContactsRemovedHereOnly?: string[]
  /**
   * Every related person and business with its type (docs/28, web patch 723), as the open card says it. Sent as
   * `relatedLinks`; a role set elsewhere is not in it.
   */
  relatedLinks?: RelatedLinkInput[]
  /** Firm-assigned client number; blank means the server may estimate one on client creation. */
  clientNumber?: string
}
