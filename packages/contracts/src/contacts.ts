// file: packages/contracts/src/contacts.ts
/**
 * Contacts: the shapes of `GET /v1/contacts` (the whole list, or what changed since a time) and
 * `GET /v1/contacts/{contactId}` (one contact, for Edit Details). Ported from the old
 * `kr-api-v1/contacts` GET, which answered all three with one address and a `mode`.
 *
 * Full Social Security number and date of birth (decision of Nov 9, 2026, docs/06_Contacts_Billing_Port_Plan.md):
 *   - The list (`ContactListItem`) leaves out `ssn` and `dob`. The list feeds the browser's encrypted cache and
 *     the in-memory data store, which holds every contact for hours. Leaving the two fields out means a stolen
 *     laptop, a browser extension or a memory dump can never yield 2,000 SSNs and birth dates at once.
 *   - One contact (`ContactDetail`) includes them, because Edit Details shows and edits them. They are loaded
 *     only when a person opens that contact, and the browser does not cache that answer.
 *   - The old API sent both fields in the list; the old browser cache already dropped them
 *     (`toClientContactElement`). Only the network answer changes.
 *   - To change this later, add the two fields to `ContactListItem` below and to the list query in
 *     `apps/api/src/features/contacts/queries.ts`. The browser cache still drops them unless
 *     `apps/web/lib/client-data-store/types.ts` is changed as well.
 */

import { z } from 'zod'
import { ContactAccountMembership } from './clientAccounts.ts'
import { ClientStage } from './proposals.ts'
import { relatedLinkFields } from './relationships.ts'

/** Version of the contacts collection shape. The browser store keeps it with its cache (old value: 1). */
export const CONTACT_COLLECTION_SCHEMA_VERSION = 1

export const ContactListQuery = z.object({
  mode: z.enum(['delta']).optional().describe('Leave out for the whole list. `delta` returns only contacts changed since `since`.'),
  since: z.string().trim().min(10).max(40).optional().describe('With mode=delta: the `generatedAt` of the last load (ISO time).'),
})
export type ContactListQuery = z.infer<typeof ContactListQuery>

export const ContactIdParams = z.object({
  contactId: z.string().trim().min(1).max(80).describe('Id of an individual or an entity.'),
})

export const ContactOneQuery = z.object({
  includeRelatedContacts: z.enum(['0', '1']).optional().describe('`0` skips related people (faster). Default `1`.'),
})

/** A person shown beside a contact: point of contact, registered agent or related contact. */
export const RelatedContact = z.object({
  id: z.string(),
  displayName: z.string(),
  icid: z.string().nullable(),
  relationship: z.string().nullable().optional().describe('What they are to this contact, in words ("Parent", "Advisor · CPA").'),
  ...relatedLinkFields,
})
export type RelatedContact = z.infer<typeof RelatedContact>

/**
 * A business a person is linked to (`entity_contact`), with the person's role there (API patch 58, the requester's
 * plan of Nov 23, 2026): shown as Related Entities on the person's card, apart from Related Contacts (people).
 */
export const RelatedEntity = z.object({
  id: z.string().describe('The entity id.'),
  displayName: z.string().describe("The entity's legal name."),
  ecid: z.string().nullable().describe('Its ECID.'),
  clientNumber: z.string().nullable().describe('Its client number, when it is a client.'),
  role: z.string().describe('The link in words. On a person\'s card: their role there ("Point of contact", "Trustee") or what the business is to them ("Employer"). On a business\'s card: what the other business is ("Subsidiary").'),
  ...relatedLinkFields,
})
export type RelatedEntity = z.infer<typeof RelatedEntity>

/**
 * A contact's current photo (FB-0019, API patch 58, migration 078): the image and where its circle sits. The browser
 * reads the image from `GET /v1/contacts/{contactId}/photo/{assetId}` and draws the circle itself.
 */
export const ContactPhoto = z.object({
  assetId: z.string().describe('The image (`media_asset.id`); a new photo has a new id, so the address can be cached.'),
  width: z.number().int().positive().describe('The image width in pixels.'),
  height: z.number().int().positive().describe('The image height in pixels.'),
  cropX: z.number().min(0).max(1).describe("The circle's center, as a fraction of the image width."),
  cropY: z.number().min(0).max(1).describe("The circle's center, as a fraction of the image height."),
  cropSize: z.number().min(0.05).max(1).describe("The circle's diameter, as a fraction of the image's shorter side."),
  updatedAt: z.string().describe('When the photo or its circle last changed (ISO time).'),
})
export type ContactPhoto = z.infer<typeof ContactPhoto>

/**
 * One matter of a contact's client account (API patch 62, the requester, Nov 25, 2026): the list carries them so the
 * browser's WorkStream matter tag (`##`) can find any client's matter without a request per client.
 */
/**
 * One more address of a contact, beside the primary one in `addressLine1` to `postalCode` (API patch 108; the requester,
 * Dec 6, 2026: "Fix the API to add another address"). `id` is the address's own id; send it back to change that address.
 */
/**
 * What a phone number is (API patch 110; the requester, Dec 6, 2026: "Yes build the phone and address kind API"). Saved in
 * the contact method's `label` (Work phone, Mobile phone, Home phone, Other phone), as imported rows already were; no
 * migration. A fax is its own number (`fax`), never a kind.
 */
export const CONTACT_PHONE_KINDS = ['office', 'cell', 'home', 'other'] as const
export const ContactPhoneKind = z.enum(CONTACT_PHONE_KINDS).describe('What the phone is: office, cell, home or other.')
export type ContactPhoneKind = z.infer<typeof ContactPhoneKind>

/**
 * More phones (API patch 128; the requester, Dec 9, 2026: "lets fix this to add up to 10 separate phone number"): a
 * contact holds `phone` and `phoneSecondary` and up to `CONTACT_MAX_OTHER_PHONES` more, so ten phones in all, any of
 * them the same kind (two offices). The fax stays its own number.
 */
export const CONTACT_MAX_PHONES = 10
export const CONTACT_MAX_OTHER_PHONES = CONTACT_MAX_PHONES - 2

/** One phone after `phone` and `phoneSecondary` (API patch 128). */
export const ContactOtherPhone = z.object({
  id: z.string().describe('The contact method row id.'),
  phone: z.string().describe('The number as saved.'),
  phoneKind: ContactPhoneKind.nullable().describe('What the number is, read from its label; null when the label does not say.'),
})
export type ContactOtherPhone = z.infer<typeof ContactOtherPhone>

/**
 * More emails (API patch 129; B001, the requester, Dec 9, 2026: "only two will display on the contact card, but we can
 * add multiple emails"): a contact holds `email` and `emailSecondary` and up to `CONTACT_MAX_OTHER_EMAILS` more, so ten
 * emails in all. The contact card shows the first two.
 */
export const CONTACT_MAX_EMAILS = 10
export const CONTACT_MAX_OTHER_EMAILS = CONTACT_MAX_EMAILS - 2

/** One email after `email` and `emailSecondary` (API patch 129). */
export const ContactOtherEmail = z.object({
  id: z.string().describe('The contact method row id.'),
  email: z.string().describe('The address as saved.'),
})
export type ContactOtherEmail = z.infer<typeof ContactOtherEmail>

/**
 * What an address is (API patch 110): the `value` of an `address_type` row of the `lookup` table, saved as the address
 * link's `address_type_lookup_id` (`lk_address_type_<value>`). No migration: the rows and the column already exist.
 */
export const CONTACT_ADDRESS_TYPES = ['home', 'mailing', 'business', 'billing', 'registered_office'] as const
export const ContactAddressType = z.enum(CONTACT_ADDRESS_TYPES).describe('What the address is: home, mailing, business, billing or registered_office.')
export type ContactAddressType = z.infer<typeof ContactAddressType>

export const ContactOtherAddress = z.object({
  id: z.string(),
  addressLine1: z.string(),
  addressLine2: z.string(),
  city: z.string(),
  state: z.string(),
  postalCode: z.string(),
  addressType: ContactAddressType.nullable().optional().describe('What the address is, or null when it was never said. API patch 110; optional so a browser can read an older API.'),
})
export type ContactOtherAddress = z.infer<typeof ContactOtherAddress>

export const ContactMatter = z.object({
  id: z.string().describe('The matter id.'),
  matterNumber: z.string().describe('Its number (`077.1`).'),
  title: z.string().describe('Its title.'),
  status: z.string().nullable().describe('Its status as shown (the `matter_status` label), or null.'),
})
export type ContactMatter = z.infer<typeof ContactMatter>

const contactFields = {
  id: z.string(),
  kind: z.enum(['individual', 'entity']),
  icid: z.string().nullable().optional(),
  ecid: z.string().nullable().optional(),
  typeLabel: z.string(),
  displayName: z.string(),
  entitySubtype: z.string().nullable().optional(),
  partnershipType: z.string().nullable().optional(),
  managementStructure: z.string().nullable().optional(),
  ein: z.string().nullable().optional(),
  einLast4: z.string().nullable().optional(),
  stateOfFormation: z.string().nullable().optional(),
  formationDate: z.string().nullable().optional(),
  entityStatus: z.string().nullable().optional(),
  sosFileNumber: z.string().nullable().optional(),
  stateTaxpayerNumber: z.string().nullable().optional(),
  xtNumber: z.string().nullable().optional(),
  registeredAgentName: z.string().nullable().optional(),
  boiStatus: z.string().nullable().optional(),
  boiConfirmationNumber: z.string().nullable().optional(),
  pointOfContactName: z.string().nullable().optional(),
  pointOfContact: RelatedContact.nullable().optional(),
  registeredAgent: RelatedContact.nullable().optional(),
  relatedContacts: z.array(RelatedContact),
  relatedEntities: z.array(RelatedEntity).optional().describe('The businesses this contact is linked to: a person\'s with their role (API patch 58), a business\'s other businesses (docs/28, API patch 154); optional so a browser can read an older API.'),
  photo: ContactPhoto.nullable().optional().describe('The current photo, or null (FB-0019, API patch 58).'),
  relatedMatters: z.array(ContactMatter).optional().describe("The matters of the contact's client account (primary client), by number; empty without one. API patch 62; optional so a browser can read an older API."),
  titlePrefix: z.string().nullable(),
  firstName: z.string().nullable(),
  middleName: z.string().nullable(),
  lastName: z.string().nullable(),
  suffix: z.string().nullable(),
  preferredName: z.string().nullable(),
  ssnLast4: z.string().nullable(),
  isMinor: z.boolean(),
  dateOfDeath: z.string().nullable().optional().describe('A person who has died: the date of death (`individual.date_of_death`, an ISO date); null otherwise and for a business. API patch 116; optional so a browser can read an older API.'),
  accountMemberships: z.array(ContactAccountMembership).optional().describe('The accounts this contact belongs to as a member (a joint account, an estate it acts for), open ones only. API patch 116; optional so a browser can read an older API.'),
  isAttorney: z.boolean(),
  email: z.string().nullable(),
  emailSecondary: z.string().nullable().optional().describe('A second email (the secondary email row, API patch 129): the oldest other open email that is not marked primary; null when there is none. The others are `otherEmails`; the contact card shows these two. Optional so a browser can read an older API.'),
  phone: z.string().nullable(),
  phoneSecondary: z.string().nullable(),
  phoneKind: ContactPhoneKind.nullable().optional().describe("What `phone` is, read from its label; null when the label does not say. API patch 110; optional so a browser can read an older API."),
  phoneSecondaryKind: ContactPhoneKind.nullable().optional().describe('What `phoneSecondary` is, the same way. API patch 110.'),
  leadLcid: z
    .string()
    .nullable()
    .optional()
    .describe('A person who is a lead: the LCID of their newest lead not yet converted to a client. Read only with one contact (GET /v1/contacts/{contactId}); null in the list and for a business. API patch 112.'),
  fax: z.string().nullable(),
  website: z.string().nullable().optional().describe('Web address (http or https). API patch 86; optional so a browser can read an older API.'),
  addressLine1: z.string(),
  addressLine2: z.string(),
  city: z.string(),
  state: z.string(),
  postalCode: z.string(),
  addressType: ContactAddressType.nullable().optional().describe('What the primary address is, or null when it was never said. API patch 110; optional so a browser can read an older API.'),
  otherAddresses: z.array(ContactOtherAddress).optional().describe("The contact's current addresses after the primary one, oldest first. API patch 108; optional so a browser can read an older API."),
  otherPhones: z.array(ContactOtherPhone).optional().describe("The contact's current phones after `phone` and `phoneSecondary`, oldest first, at most 8. API patch 128; optional so a browser can read an older API."),
  otherEmails: z.array(ContactOtherEmail).optional().describe("The contact's current emails after `email` and `emailSecondary`, oldest first, at most 8 (ten in all). API patch 129; optional so a browser can read an older API."),
  status: z.string(),
  notes: z.string().nullable(),
  isClient: z.boolean().describe('True when the contact has an active client account, directly or as a group member.'),
  clientId: z.string().nullable(),
  clientNumber: z.string().nullable(),
  clientDisplayName: z.string().nullable().optional().describe("The client account's own name (for a joint client, both people). Used for the billing client list. Added in API patch 8; optional so a browser can read an older API's reply."),
  clientType: z.string().nullable(),
  clientStatus: z.string().nullable(),
  clientStage: ClientStage.nullable().optional().describe('Where the account stands: client, Proposal Sent, Proposal Declined or past; null without an account (docs/28, API patch 154). An account whose proposal is out is active, so isClient is true for it.'),
  clientProposalSentAt: z.string().nullable().optional().describe('When the open or declined proposal was sent (ISO time); null for any other account.'),
  clientIsPractice: z.boolean().optional().describe('The client account is a practice account (migration 155; docs/19): drawn with the candy-cane Practice pill. Optional so a browser can read an older API.'),
  clientPracticeOwnerUserId: z.string().nullable().optional().describe("The staff member (user id) a practice account belongs to, or null (API patch 133; docs/19 section 8): the contact card shows each person's own practice account and a practice account's owner. Optional so a browser can read an older API."),
  linkedUserId: z.string().nullable().describe('The login account linked to this person, when exactly one exists.'),
  isCurrentUser: z.boolean(),
  canEditLoginEmail: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string().nullable(),
}

/** One contact in the list. No full SSN and no date of birth (see the file header). */
export const ContactListItem = z.object(contactFields)
export type ContactListItem = z.infer<typeof ContactListItem>

/** One contact with everything Edit Details shows, including the full SSN and date of birth. */
export const ContactDetail = z.object({
  ...contactFields,
  dob: z.string().nullable(),
  ssn: z.string().nullable(),
})
export type ContactDetail = z.infer<typeof ContactDetail>

/** Where the server spent its time. Diagnostics only: no contact data. */
export const ContactLoadTiming = z.object({
  mode: z.enum(['full', 'delta', 'one']),
  totalMs: z.number(),
  queryMs: z.number(),
  statements: z.number().describe('SQL statements run (the old API counted CRUD Worker calls here).'),
  rowsLoaded: z.number(),
  tables: z.array(z.object({ table: z.string(), rows: z.number() })),
})

const collectionFields = {
  collectionId: z.literal('contacts'),
  schemaVersion: z.number(),
  generatedAt: z.string().describe('Server time when the load began. Send it back as `since` for the next delta.'),
  allContactIds: z.array(z.string()).describe('Every current contact id (delta), or the ids returned (full and one). The browser drops ids not listed.'),
  timing: ContactLoadTiming,
}

export const ContactListData = z.object({
  ...collectionFields,
  contacts: z.array(ContactListItem),
  collectionVersion: z.string().optional().describe('Hash of every id and change time. Full loads only.'),
})
export type ContactListData = z.infer<typeof ContactListData>

export const ContactDetailData = z.object({
  ...collectionFields,
  contacts: z.array(ContactDetail).describe('The one contact asked for (an empty list is never returned; that is 404).'),
})
export type ContactDetailData = z.infer<typeof ContactDetailData>
