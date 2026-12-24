/**
 * Leads (plan `docs/10_WorkStream_Leads_Publishing_Plan.md`, stage 3). A lead is a person (`lead.individual_id`) who
 * may become a client; LCID `L001`-style codes. As-is record: `docs/API/WorkStream_AsIs_Reference.md` section 4.
 *
 *   GET   /v1/leads                      leads newest first (converted leads left out unless asked), paged
 *   GET   /v1/leads/{leadId}             one lead (the id or its LCID)
 *   POST  /v1/leads                      create for an existing person or a new one (one lead per person)
 *   PATCH /v1/leads/{leadId}             change status, urgency, summary, practice area or assignee
 *   POST  /v1/leads/{leadId}/conversion  make the person a client (next number and its .0 matter)
 *
 * **LeadStream** (docs/28; the requester, Dec 24, 2026: "we are not copying all that junk"): a lead's WorkStream entries
 * are its LeadStream and stay on the lead when it becomes a client. The client's WorkStream gets one new entry that says
 * so and names the lead; its LeadStream filter shows the rest. Status `proposal` is Proposal Sent (`proposals.ts`): it is
 * set only by sending a proposal and left only by accepting or declining it.
 *
 * The requester's decisions of Nov 13, 2026: lead notes are Workstream `Notes` entries on the lead (`POST
 * /v1/workstream` with `leadId`), not text appended to the person's contact notes; conversion is new in this stage.
 * Old route: `GET`, `POST`, `PATCH /krhomebase/api/kr-api-v1/leads`.
 */

import { z } from 'zod'
import { ContactDuplicateCheck } from './contactDuplicates.ts'

/** Lead sources, statuses and urgencies (Schema 9.0 CHECK lists on `lead`). Unknown values are refused (the old route silently replaced them). */
export const LEAD_SOURCES = ['manual', 'public_inquiry', 'referral', 'website', 'other'] as const
export const LEAD_STATUSES = ['new', 'contacted', 'qualified', 'proposal', 'won', 'lost', 'archived'] as const
export const LEAD_URGENCIES = ['low', 'normal', 'high', 'urgent'] as const

export const LeadSource = z.enum(LEAD_SOURCES).describe('Where the lead came from.')
export type LeadSource = z.infer<typeof LeadSource>
export const LeadStatus = z.enum(LEAD_STATUSES).describe('Where the lead stands.')
export type LeadStatus = z.infer<typeof LeadStatus>
export const LeadUrgency = z.enum(LEAD_URGENCIES).describe('How urgent the lead is.')
export type LeadUrgency = z.infer<typeof LeadUrgency>

/** Plain labels for the screens. */
export const LEAD_SOURCE_LABELS: Record<LeadSource, string> = { manual: 'Manual', public_inquiry: 'Public inquiry', referral: 'Referral', website: 'Website', other: 'Other' }
export const LEAD_STATUS_LABELS: Record<LeadStatus, string> = { new: 'New', contacted: 'Contacted', qualified: 'Qualified', proposal: 'Proposal Sent', won: 'Won', lost: 'Lost', archived: 'Archived' }
export const LEAD_URGENCY_LABELS: Record<LeadUrgency, string> = { low: 'Low', normal: 'Normal', high: 'High', urgent: 'Urgent' }

/**
 * Statuses that close a lead (API patch 120, the requester, Dec 7, 2026): Won, Lost (not interested, or turned the work
 * down) and Archived. A person whose latest lead is closed (or converted) may be given a new lead with its own LCID; a
 * person with an open lead gets that lead back.
 */
export const LEAD_CLOSED_STATUSES: readonly LeadStatus[] = ['won', 'lost', 'archived']

/** True while a lead is open: not converted and not Won, Lost or Archived. */
export function isOpenLead(lead: { status: string; convertedClientId?: string | null }): boolean {
  return !lead.convertedClientId && !(LEAD_CLOSED_STATUSES as readonly string[]).includes(lead.status)
}

const text = (max: number) => z.string().trim().max(max)

export const Lead = z.object({
  id: z.string().describe('Lead id (`lead_<uuid>`).'),
  lcid: z.string().nullable().describe('Lead code, `L` and at least three digits.'),
  individualId: z.string().describe('The person.'),
  displayName: z.string().describe('Preferred name, else first and last name.'),
  firstName: z.string().nullable().describe('First name.'),
  lastName: z.string().nullable().describe('Last name.'),
  icid: z.string().nullable().describe("The person's ICID."),
  email: z.string().nullable().describe('Current email, primary first.'),
  phone: z.string().nullable().describe('Current phone, primary first.'),
  source: LeadSource,
  status: LeadStatus,
  urgency: LeadUrgency,
  summary: z.string().nullable().describe('What the lead asked about.'),
  practiceArea: z.string().nullable().describe('Practice area as entered.'),
  assignedToUserId: z.string().nullable().describe('Staff user following the lead.'),
  assignedToLabel: z.string().nullable().describe("That user's name."),
  publicInquiryId: z.string().nullable().describe('The public inquiry it came from, if any.'),
  receivedAt: z.string().describe('When the lead arrived (ISO time).'),
  lastActionAt: z.string().nullable().describe('When it last changed (ISO time).'),
  convertedClientId: z.string().nullable().describe('The client account it became, once converted.'),
  convertedClientNumber: z.string().nullable().describe("That client's number."),
  proposalClientId: z.string().nullable().optional().describe('The client account opened for its proposal (docs/28); kept after a decline. Optional so a browser can read an older API.'),
  proposalClientNumber: z.string().nullable().optional().describe("That account's number."),
  proposalSentAt: z.string().nullable().optional().describe('When the proposal was sent (ISO time).'),
  createdAt: z.string().describe('When it was recorded (ISO time).'),
  updatedAt: z.string().nullable().describe('When it last changed (ISO time).'),
})
export type Lead = z.infer<typeof Lead>

export const LeadsQuery = z.object({
  status: LeadStatus.optional().describe('Only this status.'),
  includeConverted: z.enum(['true', 'false']).optional().describe('`true` also lists leads already converted to clients.'),
  limit: z.coerce.number().int().min(1).max(500).default(200).describe('Leads per page, 1 to 500 (200 when left out).'),
  cursor: z.string().max(500).optional().describe('The `nextCursor` of the previous page.'),
})
export type LeadsQuery = z.infer<typeof LeadsQuery>

export const LeadsData = z.object({
  leads: z.array(Lead).describe('Newest first (received time).'),
  nextCursor: z.string().nullable().describe('Pass as `cursor` for the next page; null on the last page.'),
  viewer: z
    .object({
      canWrite: z.boolean().describe('May change leads.'),
      canCreate: z.boolean().describe('May create leads and convert them (the contacts.create permission).'),
    })
    .describe('What the signed-in person may do.'),
})
export type LeadsData = z.infer<typeof LeadsData>

export const LeadParams = z.object({ leadId: text(200).min(1).describe('The lead id or its LCID (`L001`).') })
export type LeadParams = z.infer<typeof LeadParams>

/** A new person for the lead (the contact is created with it). */
export const LeadPerson = z.object({
  firstName: text(120).min(1).describe('First name.'),
  middleName: text(120).optional().describe('Middle name.'),
  lastName: text(120).min(1).describe('Last name.'),
  suffix: text(40).optional().describe('Suffix.'),
  preferredName: text(200).optional().describe('Preferred name.'),
  email: text(254).optional().describe('Email address.'),
  phone: text(40).optional().describe('Phone number.'),
  phoneSecondary: text(40).optional().describe('A second phone number.'),
  website: text(200).optional().describe('Web address.'),
  // API patch 86 (the requester, Dec 2, 2026): the address, saved with the new person.
  addressLine1: text(200).optional().describe('Street address.'),
  addressLine2: text(200).optional().describe('Suite, unit or second address line.'),
  city: text(120).optional().describe('City.'),
  state: text(2).optional().describe('State, two letters.'),
  postalCode: text(20).optional().describe('ZIP code.'),
  duplicateCheck: ContactDuplicateCheck.optional(),
})
export type LeadPerson = z.infer<typeof LeadPerson>

/**
 * What a new lead says about itself. Shared by `POST /v1/leads` and, since API patch 111, by `POST /v1/contacts`'s
 * `lead` (the person and their lead in one save).
 */
const leadFields = {
  inquirySummary: text(4000).optional().describe('What the lead asked about.'),
  sourceDetail: text(500).optional().describe('More about the source; saved as a "Source detail:" first line of the summary (once).'),
  practiceArea: text(200).optional().describe('Practice area.'),
  source: LeadSource.optional().describe('Where it came from; Manual when left out.'),
  status: LeadStatus.optional().describe('Status; New when left out.'),
  urgency: LeadUrgency.optional().describe('Urgency; Normal when left out.'),
}

/** A lead made in the same save as a new person (`POST /v1/contacts` with `lead`; API patch 111). */
export const ContactCreateLead = z
  .object(leadFields)
  .strict()
  .describe('Also make this person a lead, in the same save: a person is never saved without the lead asked for. Individuals only.')
export type ContactCreateLead = z.infer<typeof ContactCreateLead>

export const LeadCreateBody = z
  .object({
    individualId: text(200).min(1).optional().describe('An existing person, a client too (or give `person`). A new lead adds "See Lead <LCID>" at the end of their notes (API patch 114). A person with an open lead gets that lead back; one whose latest lead is Won, Lost, Archived or converted gets a new lead (API patch 120).'),
    person: LeadPerson.optional().describe('A new person (or give `individualId`); saved with the lead in one save (API patch 111).'),
    ...leadFields,
    publicInquiryId: text(200).optional().describe('The public inquiry it came from (needs source `public_inquiry`); a repeat returns the existing lead.'),
  })
  .refine((body) => Boolean(body.individualId) !== Boolean(body.person), { message: 'Give an existing person (individualId) or a new one (person), not both.' })
export type LeadCreateBody = z.infer<typeof LeadCreateBody>

export const LeadSavedData = z.object({
  lead: Lead.describe('The lead after the save.'),
  created: z.boolean().describe('False when the person already had an open lead (or the public inquiry already made one), which is returned instead.'),
})
export type LeadSavedData = z.infer<typeof LeadSavedData>

export const LeadUpdateBody = z
  .object({
    status: LeadStatus.optional(),
    urgency: LeadUrgency.optional(),
    summary: text(4000).nullable().optional().describe('Summary; null or blank clears it.'),
    practiceArea: text(200).nullable().optional().describe('Practice area; null or blank clears it.'),
    assignedToUserId: text(200).nullable().optional().describe('Staff user following the lead; null clears it.'),
  })
  .refine((body) => Object.keys(body).length > 0, { message: 'Send at least one field to change.' })
export type LeadUpdateBody = z.infer<typeof LeadUpdateBody>

export const LeadConversionBody = z
  .object({
    clientNumber: text(12).optional().describe('The client number for a new account; the next free number when left out. Not with `clientId`.'),
    displayName: text(300).optional().describe("A new account's name (the person's name when left out); an existing account keeps its name unless this is given."),
    // API patch 120 (the requester, Dec 7, 2026): a client may become a lead, and converting it opens no new account.
    clientId: text(200).optional().describe("An existing client account to convert into: the person's own account or one they are a member of. Left out, the person's own account is used, or a new one is opened."),
    matterId: text(200).optional().describe("A matter of that client for the entry that says the lead was converted, and for the lead's open tasks (for example a new matter for the work won); the client's `.0` when left out."),
  })
  .refine((body) => !(body.clientId && body.clientNumber), { message: 'Give a client number for a new account, or an existing account (clientId), not both.' })
export type LeadConversionBody = z.infer<typeof LeadConversionBody>

export const LeadConvertedData = z.object({
  lead: Lead.describe('The lead after conversion (status Won, linked to the client).'),
  clientId: z.string().describe('The client account.'),
  clientNumber: z.string().describe('Its number.'),
  generalMatterNumber: z.string().describe('Its `.0` matter.'),
  matterId: z.string().describe("The matter of the entry that says the lead was converted, and of the lead's open tasks: the one asked for, else the `.0`."),
  matterNumber: z.string().describe("That matter's number."),
  newAccount: z.boolean().describe('False when the person was already an active client of that account (nothing was opened); true when an account was opened or made active.'),
  movedWorkstreamEntries: z.number().int().describe('Always 0 since API patch 154: the entries stay on the lead (its LeadStream), and the client gets one entry that names the lead. Before it, how many entries moved.'),
})
export type LeadConvertedData = z.infer<typeof LeadConvertedData>
