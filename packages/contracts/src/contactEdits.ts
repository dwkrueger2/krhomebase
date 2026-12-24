// file: packages/contracts/src/contactEdits.ts
/**
 * Contact writes (plan stages 1d-3 and 1d-4): create and edit a contact, a contact's client account, and contact
 * maintenance (merge, copy and inactivate, delete). Ported from the old `kr-api-v1/contacts` POST and PATCH,
 * `kr-api-v1/clients` GET, POST and PATCH, and `kr-api-v1/contact-maintenance` POST.
 *
 * Changes from the old API:
 *  - One route per action (plan difference 1): the old maintenance address took an `operation` field; here each
 *    operation has its own route.
 *  - Creating a contact with a client account is one call (`createClient: true`) and one database batch: the
 *    person or entity, the email and phone, the client, its General Matter (`<number>.0`) and the matter's primary
 *    client party are saved together or not at all. The old app made two calls through two routes.
 *  - Every request body is checked against these shapes; unknown keys are refused. The old routes also accepted
 *    snake_case duplicates (`first_name`); the browser never sent them, so they are gone.
 *  - API patch 111 (docs/17, stage "The API saves a whole new contact in one save"; the requester, Dec 6, 2026): a
 *    create takes every field the edit card saves (fax, Social Security number, date of birth, a business's EIN and
 *    compliance fields, its point of contact and registered agent, related contacts, more addresses, the client's
 *    Default office), and can make the person a lead (`lead`), all in the same batch.
 */

import { z } from 'zod'
import { ContactDuplicateCheck } from './contactDuplicates.ts'
import { CONTACT_MAX_OTHER_EMAILS, CONTACT_MAX_OTHER_PHONES, ContactAddressType, ContactDetail, ContactListItem, ContactPhoneKind } from './contacts.ts'
import { ContactCreateLead } from './leads.ts'
import { RelatedLinkInput } from './relationships.ts'

const text = (max: number) => z.string().trim().max(max)
const optionalText = (max: number) => text(max).nullable().optional()

export const ContactKind = z.enum(['individual', 'entity'])

/**
 * One more address in an edit (API patch 108). With `id` (an address the contact holds): that address is changed. Without:
 * a new address. Every field empty: the address is taken off the contact (its link ended, the address kept).
 */
export const ContactOtherAddressInput = z
  .object({
    id: optionalText(80),
    addressLine1: optionalText(200),
    addressLine2: optionalText(200),
    city: optionalText(120),
    state: optionalText(2),
    postalCode: optionalText(20),
    addressType: ContactAddressType.nullable().optional().describe('What this address is (API patch 110). Left out or null: unchanged on an address the contact holds, not said on a new one.'),
  })
  .strict()
export type ContactOtherAddressInput = z.infer<typeof ContactOtherAddressInput>

/**
 * One more phone in an edit (API patch 128). With `id` (a phone the contact holds after its first two): that phone is
 * changed. Without: a new phone. An empty number: the phone is taken off the contact (its row ended).
 */
export const ContactOtherPhoneInput = z
  .object({
    id: optionalText(80),
    phone: optionalText(40),
    phoneKind: ContactPhoneKind.nullable().optional().describe('What this number is, saved in its label. Left out or null: unchanged on a phone the contact holds, "Additional phone" on a new one.'),
  })
  .strict()
export type ContactOtherPhoneInput = z.infer<typeof ContactOtherPhoneInput>

/**
 * One more email in an edit (API patch 129). With `id` (an email the contact holds after its first two): that email is
 * changed. Without: a new email. An empty address: the email is taken off the contact (its row ended).
 */
export const ContactOtherEmailInput = z
  .object({
    id: optionalText(80),
    email: optionalText(254),
  })
  .strict()
export type ContactOtherEmailInput = z.infer<typeof ContactOtherEmailInput>

// ----------------------------------------------------------------------------------------------------------
// Create

export const ContactCreateBody = z
  .object({
    kind: ContactKind,
    /** Individuals: required. */
    firstName: optionalText(120),
    middleName: optionalText(120),
    lastName: optionalText(120),
    suffix: optionalText(40),
    preferredName: optionalText(200),
    isAttorney: z.boolean().optional(),
    /** Entities: required (the legal name). */
    legalName: optionalText(300),
    entitySubtype: optionalText(40),
    email: optionalText(254),
    emailSecondary: optionalText(254).describe('A second email (API patch 129), saved as a contact method that is not primary. Left out: unchanged on an edit; empty: the second email is taken off.'),
    phone: optionalText(40),
    // API patch 86 (the requester, Dec 2, 2026): a second phone and a website.
    phoneSecondary: optionalText(40).describe('A second phone number (the Cell phone of Edit contact).'),
    phoneKind: ContactPhoneKind.nullable().optional().describe('What `phone` is (API patch 110). Left out: saved as a Primary phone.'),
    phoneSecondaryKind: ContactPhoneKind.nullable().optional().describe('What `phoneSecondary` is (API patch 110). Left out: saved as an Additional phone.'),
    website: optionalText(200).describe('Web address; https:// is added when it was left out.'),
    notes: optionalText(4000),
    /** Also open a client account (with its General Matter). */
    createClient: z.boolean().optional(),
    /** With `createClient`: the client number to use. Left out: the next free number. */
    clientNumber: optionalText(12),
    // API patch 86 (the requester, Dec 2, 2026): the address, saved with the contact in the same batch.
    addressLine1: optionalText(200).describe('Street address.'),
    addressLine2: optionalText(200).describe('Suite, unit or second address line.'),
    city: optionalText(120).describe('City.'),
    state: optionalText(2).describe('State, two letters.'),
    postalCode: optionalText(20).describe('ZIP code.'),
    addressType: ContactAddressType.nullable().optional().describe('What the address is (API patch 110).'),
    duplicateCheck: ContactDuplicateCheck.optional(),
    // API patch 111: every other field the edit card saves, so a new contact is whole in one save.
    fax: optionalText(40).describe('Fax number (API patch 111).'),
    titlePrefix: optionalText(40).describe('Individuals: a title before the name, such as Dr. (API patch 111).'),
    dob: optionalText(10).describe('Individuals: date of birth, YYYY-MM-DD (API patch 111). Never written to the audit log.'),
    dateOfDeath: optionalText(10).describe('Individuals: the date of death, YYYY-MM-DD, for a person who has died (API patch 116, migration 137).'),
    ssn: optionalText(20).describe('Individuals: Social Security number (API patch 111). Never written to the audit log.'),
    partnershipType: optionalText(10).describe('Entities: lp, llp, gp or lllp (API patch 111).'),
    managementStructure: optionalText(40).describe('Entities: member_managed, manager_managed, board_managed or unknown (API patch 111).'),
    ein: optionalText(20).describe('Entities: the EIN (API patch 111).'),
    stateOfFormation: optionalText(2).describe('Entities: the state of formation, two letters (API patch 111).'),
    formationDate: optionalText(10).describe('Entities: the formation date, YYYY-MM-DD (API patch 111).'),
    entityStatus: optionalText(20).describe('Entities: active, inactive, dissolved, forfeited, reinstated or pending; Active when left out (API patch 111).'),
    sosFileNumber: optionalText(60).describe('Entities: the Secretary of State file number (API patch 111).'),
    stateTaxpayerNumber: optionalText(60).describe('Entities: the state taxpayer number (API patch 111).'),
    xtNumber: optionalText(60).describe('Entities: the XT number (API patch 111).'),
    registeredAgentName: optionalText(200).describe('Entities: the registered agent as written, when not a contact (API patch 111).'),
    boiStatus: optionalText(20).describe('Entities: filed, not_required, pending, unknown or exempt; Unknown when left out (API patch 111).'),
    boiConfirmationNumber: optionalText(80).describe('Entities: the BOI confirmation number (API patch 111).'),
    pointOfContactId: optionalText(80).describe('Entities: the person who is the point of contact, an individual id (API patch 111).'),
    registeredAgentId: optionalText(80).describe('Entities: the person who is the registered agent, an individual id (API patch 111).'),
    relatedContactIds: z
      .array(z.string().trim().min(1).max(80))
      .max(100)
      .optional()
      .describe('Related contacts, individual ids (API patch 111): for a person, both people show each other; for an entity, related people.'),
    relatedEntityIds: z
      .array(z.string().trim().min(1).max(80))
      .max(100)
      .optional()
      .describe("A person only: the businesses on their Related Entities list, entity ids (API patch 127). Each is linked as Related Contact (`entity_contact`), the same link the business's own Related contacts makes; ignored for a business."),
    relatedLinks: z
      .array(RelatedLinkInput)
      .max(200)
      .optional()
      .describe('Related people and businesses with their types (docs/28, API patch 154): takes the place of relatedContactIds and relatedEntityIds. A type says what the other contact is to this one; the other card shows the opposite.'),
    otherAddresses: z
      .array(ContactOtherAddressInput)
      .max(5)
      .optional()
      .describe('More addresses after the first (API patch 111). New addresses only: an entry with an id is refused. With no first address, the first of these becomes the primary one.'),
    otherPhones: z
      .array(ContactOtherPhoneInput)
      .max(CONTACT_MAX_OTHER_PHONES)
      .optional()
      .describe('More phones after `phone` and `phoneSecondary`, ten in all (API patch 128). New phones only: an entry with an id is refused.'),
    otherEmails: z
      .array(ContactOtherEmailInput)
      .max(CONTACT_MAX_OTHER_EMAILS)
      .optional()
      .describe('More emails after `email` and `emailSecondary`, ten in all (API patch 129). New emails only: an entry with an id is refused.'),
    officeId: optionalText(80).describe('With createClient: the client\'s Default office, an office of the firm profile (API patch 111). Left out: the office follows the address state.'),
    lead: ContactCreateLead.optional().describe('A person only: makes them a lead in the same save (API patch 111). The notes of the new person end with "See Lead <LCID>", pointing to the lead, which holds the inquiry (API patch 113).'),
  })
  .strict()
export type ContactCreateBody = z.infer<typeof ContactCreateBody>

export const ContactCreateData = z.object({
  contactId: z.string(),
  kind: ContactKind,
  displayName: z.string(),
  /** The new ICID or ECID. */
  recordCode: z.string(),
  contactMethodCount: z.number().int(),
  clientId: z.string().nullable(),
  clientNumber: z.string().nullable(),
  generalMatterNumber: z.string().nullable(),
  leadId: z.string().nullable().optional().describe('With `lead`: the new lead\'s id (API patch 111).'),
  lcid: z.string().nullable().optional().describe('With `lead`: the new lead\'s LCID (API patch 111).'),
})
export type ContactCreateData = z.infer<typeof ContactCreateData>

// ----------------------------------------------------------------------------------------------------------
// Update

export const ContactUpdateBody = z
  .object({
    kind: ContactKind,
    /** The contact's `updatedAt` when the editor opened. A different current value answers 409 CONTACT_CONFLICT. */
    expectedUpdatedAt: optionalText(40),
    /** A person changing their own login email must say they accept being signed out. */
    confirmLoginEmailChange: z.boolean().optional(),
    displayName: optionalText(300),
    titlePrefix: optionalText(40),
    firstName: optionalText(120),
    middleName: optionalText(120),
    lastName: optionalText(120),
    suffix: optionalText(40),
    preferredName: optionalText(200),
    dob: optionalText(10),
    /** Individuals: the date of death, YYYY-MM-DD; empty clears it; left out keeps it (API patch 116, migration 137). */
    dateOfDeath: optionalText(10),
    ssn: optionalText(20),
    isAttorney: z.boolean().optional(),
    entitySubtype: optionalText(40),
    partnershipType: optionalText(10),
    managementStructure: optionalText(40),
    ein: optionalText(20),
    stateOfFormation: optionalText(2),
    formationDate: optionalText(10),
    entityStatus: optionalText(20),
    sosFileNumber: optionalText(60),
    stateTaxpayerNumber: optionalText(60),
    xtNumber: optionalText(60),
    registeredAgentName: optionalText(200),
    boiStatus: optionalText(20),
    boiConfirmationNumber: optionalText(80),
    pointOfContactId: optionalText(80),
    registeredAgentId: optionalText(80),
    relatedContactIds: z.array(z.string().trim().min(1).max(80)).max(100).optional(),
    // FB-0023 (API patch 57): people taken off this contact's Related Contacts list who stay on their own list
    // ("only this list"). Anyone else left out of relatedContactIds leaves both lists, as before.
    relatedContactsRemovedHereOnly: z.array(z.string().trim().min(1).max(80)).max(100).optional(),
    // API patch 127 (the requester, Dec 9, 2026): a person's Related Entities, entity ids, as the whole list of the
    // businesses they are linked to as Related Contact. Left out: unchanged. A business where they hold another role
    // (point of contact, registered agent, executor, trustee) is not changed from here. Ignored for a business.
    relatedEntityIds: z.array(z.string().trim().min(1).max(80)).max(100).optional(),
    relatedLinks: z
      .array(RelatedLinkInput)
      .max(200)
      .optional()
      .describe('The whole list of related people and businesses with their types (docs/28, API patch 154): takes the place of relatedContactIds and relatedEntityIds. A type says what the other contact is to this one; the other card shows the opposite. A contact may be listed once for each type. Left out: the id lists are used, and no type changes.'),
    email: optionalText(254),
    emailSecondary: optionalText(254).describe('A second email (API patch 129), saved as a contact method that is not primary. Left out: unchanged on an edit; empty: the second email is taken off.'),
    phone: optionalText(40),
    phoneSecondary: optionalText(40),
    phoneKind: ContactPhoneKind.nullable().optional().describe('What `phone` is (API patch 110): saved in its label. Left out or null: the label is unchanged.'),
    phoneSecondaryKind: ContactPhoneKind.nullable().optional().describe('What `phoneSecondary` is (API patch 110), the same way.'),
    fax: optionalText(40),
    website: optionalText(200).describe('Web address (API patch 86). Left out: unchanged. Empty: removed.'),
    addressLine1: optionalText(200),
    addressLine2: optionalText(200),
    city: optionalText(120),
    state: optionalText(2),
    postalCode: optionalText(20),
    addressType: ContactAddressType.nullable().optional().describe('What the primary address is (API patch 110). Left out or null: unchanged.'),
    otherAddresses: z
      .array(ContactOtherAddressInput)
      .max(5)
      .optional()
      .describe('API patch 108: every address after the primary one. Left out: unchanged. Sent: the whole list; an address the contact holds that is not in it is taken off (its link ended).'),
    otherPhones: z
      .array(ContactOtherPhoneInput)
      .max(CONTACT_MAX_OTHER_PHONES)
      .optional()
      .describe('API patch 128: every phone after `phone` and `phoneSecondary` (ten in all). Left out: unchanged. Sent: the whole list; a phone the contact holds after its first two that is not in it is taken off (its row ended).'),
    otherEmails: z
      .array(ContactOtherEmailInput)
      .max(CONTACT_MAX_OTHER_EMAILS)
      .optional()
      .describe('API patch 129: every email after `email` and `emailSecondary` (ten in all). Left out: unchanged. Sent: the whole list; an email the contact holds after its first two that is not in it is taken off (its row ended).'),
    notes: optionalText(4000),
  })
  .strict()
export type ContactUpdateBody = z.infer<typeof ContactUpdateBody>

export const ContactUpdateData = z.object({
  contactId: z.string(),
  kind: ContactKind,
  displayName: z.string(),
  updatedAt: z.string(),
  /** True when the caller changed their own login email: every session was ended, so sign in again. */
  requiresLogin: z.boolean(),
  /** The contact as saved, with the full SSN and date of birth (the editor already had them). */
  contact: ContactDetail.nullable(),
})
export type ContactUpdateData = z.infer<typeof ContactUpdateData>

/**
 * The contact's notes alone (API patch 130; B005, the requester, Dec 9, 2026: the Contact notes on the Detail tab are
 * edited in place and saved when the person leaves them). Only the notes change; the rest of the contact is untouched.
 */
export const ContactNotesBody = z
  .object({
    kind: ContactKind.describe('Whether the contact is a person (individual) or a business (entity).'),
    notes: z.string().max(4000).describe('The whole notes text as it should now stand (at most 4,000 characters, the limit of the edit card). Empty clears the notes.'),
    expectedUpdatedAt: z
      .string()
      .min(1)
      .describe("The contact's updatedAt when the notes were opened; a save by someone else since then is refused (CONTACT_CONFLICT)."),
  })
  .strict()
export type ContactNotesBody = z.infer<typeof ContactNotesBody>

export const ContactNotesData = z.object({
  contactId: z.string(),
  notes: z.string().nullable().describe('The notes as saved (trimmed), or null when cleared.'),
  updatedAt: z.string().describe("The contact's new updatedAt, for the next save."),
  contact: ContactListItem.nullable().describe('The contact as the list shows it (no SSN or date of birth), for the browser to keep.'),
})
export type ContactNotesData = z.infer<typeof ContactNotesData>

// ----------------------------------------------------------------------------------------------------------
// Client accounts

export const ClientSummary = z.object({
  id: z.string(),
  clientNumber: z.string(),
  clientType: z.string(),
  individualId: z.string().nullable(),
  entityId: z.string().nullable(),
  displayName: z.string(),
  prospectStatus: z.string(),
  status: z.string(),
  updatedAt: z.string().nullable(),
  proposalSentAt: z.string().nullable().optional().describe('When a proposal was last sent on this account (docs/28); with prospectStatus it says the stage (clientStageOf). Left out by an older API.'),
  proposalDeclinedAt: z.string().nullable().optional().describe('When that proposal was declined.'),
})
export type ClientSummary = z.infer<typeof ClientSummary>

export const ClientLookupQuery = z.object({
  clientNumber: text(12).optional().describe('A client number; leading zeros do not matter.'),
  clientId: text(80).optional(),
})
export const ClientLookupData = z.object({ clients: z.array(ClientSummary) })

export const NextClientNumberData = z.object({ suggestedClientNumber: z.string() })

export const ClientStatusBody = z
  .object({
    contactId: text(80).min(1),
    kind: ContactKind,
    /** True: make (or reactivate) the contact's client account. False: mark it inactive. */
    isClient: z.boolean(),
    displayName: optionalText(300),
    clientId: optionalText(80),
    clientNumber: optionalText(12),
  })
  .strict()
export type ClientStatusBody = z.infer<typeof ClientStatusBody>

export const ClientStatusData = z.object({
  clientId: z.string().nullable(),
  clientNumber: z.string().nullable(),
  status: z.enum(['active', 'inactive']).nullable(),
  generalMatterNumber: z.string().nullable(),
})
export type ClientStatusData = z.infer<typeof ClientStatusData>

// ----------------------------------------------------------------------------------------------------------
// Contact maintenance (super admin only)

const sourceFields = {
  sourceKind: ContactKind,
  sourceContactId: text(80).min(1),
}

/** Merge or copy-and-inactivate: a duplicate (source) into the record that stays (target). */
export const ContactResolutionBody = z
  .object({
    ...sourceFields,
    sourceClientId: optionalText(80),
    targetKind: ContactKind,
    targetContactId: text(80).min(1),
    targetClientId: optionalText(80),
    reason: optionalText(500),
    /** Required by merge and copy-and-inactivate: `MERGE <source number> INTO <target number>` or `INACTIVATE <source number>`. */
    confirmationPhrase: optionalText(200),
  })
  .strict()
export type ContactResolutionBody = z.infer<typeof ContactResolutionBody>

export const ContactMaintenanceParty = z.object({
  contactId: z.string(),
  kind: ContactKind,
  displayName: z.string(),
  clientId: z.string().nullable(),
  clientNumber: z.string().nullable(),
  clientStatus: z.string().nullable(),
  resolved: z.boolean(),
})

export const ContactMaintenanceItem = z.object({ code: z.string(), label: z.string(), count: z.number().int().optional(), category: z.string().optional() })

export const ContactResolutionPreflightData = z.object({
  source: ContactMaintenanceParty,
  target: ContactMaintenanceParty,
  blockers: z.array(ContactMaintenanceItem),
  advisories: z.array(ContactMaintenanceItem),
  mergeAllowed: z.boolean(),
  copyAndInactivateAllowed: z.boolean(),
})

export const ContactResolutionData = z.object({
  operation: z.enum(['merge', 'copy_and_inactivate']),
  source: ContactMaintenanceParty,
  target: ContactMaintenanceParty,
  resolved: z.literal(true),
})

/** Removing one contact on its own: delete when nothing refers to it, otherwise inactivate. */
export const ContactRemovalBody = z
  .object({
    ...sourceFields,
    reason: optionalText(500),
    /** Required by delete and inactivate: `DELETE <contact id>` or `INACTIVATE <contact id>`. */
    confirmationPhrase: optionalText(200),
  })
  .strict()
export type ContactRemovalBody = z.infer<typeof ContactRemovalBody>

export const ContactRemovalPreflightData = z.object({
  deleteAllowed: z.boolean(),
  inactivateAllowed: z.boolean(),
  blockers: z.array(ContactMaintenanceItem),
})

export const ContactRemovalData = z.object({
  operation: z.enum(['delete', 'inactivate']),
  resolved: z.literal(true),
  sourceContactId: z.string(),
})

// ----------------------------------------------------------------------------------------------------------
// Releasing a client account made by mistake (FB-0028, API patch 65; the requester, Nov 30, 2026)
//
//   POST /v1/contact-maintenance/client-release-preflight   the account's history; writes nothing
//   POST /v1/contact-maintenance/client-release             remove an account with no history, freeing its number
//
// Staged: the preflight lists every record that ties the account to work (other matters, billing, WorkStream,
// tasks, documents, other parties or members, a converted lead). With none, the release removes the account, its
// General Matter (`<number>.0`) and that matter's client party, so the contact reads as Non Client and the number can
// be used again. With history, nothing is removed: the screen lists it so it can be moved or removed first. (A forced
// release over history is a later stage.) Super admin only.

/** Body of both client release routes. */
export const ClientReleaseBody = z
  .object({
    ...sourceFields,
    /** Required by the release: `RELEASE <client number>`. */
    confirmationPhrase: optionalText(200),
  })
  .strict()
export type ClientReleaseBody = z.infer<typeof ClientReleaseBody>

/** One kind of record that ties the account to work. */
export const ClientReleaseHistoryItem = z.object({
  code: z.string().describe('Stable code: the table, or `matter` for a matter of its own besides the General Matter.'),
  label: z.string().describe('Plain words for the screen ("WorkStream activity", "Matter 308.1 Estate plan").'),
  count: z.number().int().describe('How many rows.'),
})
export type ClientReleaseHistoryItem = z.infer<typeof ClientReleaseHistoryItem>

export const ClientReleasePreflightData = z.object({
  clientId: z.string(),
  clientNumber: z.string(),
  displayName: z.string(),
  status: z.string().describe('`active` (Client) or `inactive` (Past Client).'),
  history: z.array(ClientReleaseHistoryItem).describe('Empty: the account can be released.'),
  releaseAllowed: z.boolean(),
})
export type ClientReleasePreflightData = z.infer<typeof ClientReleasePreflightData>

export const ClientReleaseData = z.object({
  released: z.literal(true),
  sourceContactId: z.string(),
  clientNumber: z.string().describe('The number now free to use again.'),
})
export type ClientReleaseData = z.infer<typeof ClientReleaseData>
