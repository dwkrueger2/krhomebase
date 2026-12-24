/**
 * Proposal Sent (docs/28_Relationships_Proposal_LeadStream_Plan.md, section 5; the requester, Dec 24, 2026: "I find a
 * need for Proposal Sent (PS). With PS the workstream and billing open up so that we can send invoices").
 *
 * Proposal Sent is a stage of an ordinary client account, not a new kind of contact: sending a proposal opens the
 * account with the next client number and its `.0` matter, so WorkStream, invoices, pay links, statements and trust
 * work as for any client. The lead stays open beside it until the proposal is accepted (Won) or declined (Lost).
 *
 *   POST /v1/proposals                       send a proposal to a lead, a person or a business
 *   GET  /v1/proposals/{clientId}            what declining would do: its proposal invoices, and what stays owed
 *   POST /v1/proposals/{clientId}/acceptance the account is engaged, the lead Won
 *   POST /v1/proposals/{clientId}/decline    the lead Lost, the proposal's own unpaid invoices voided, the rest kept
 *
 * **What says an account is Proposal Sent** is `client.proposal_sent_at` with `prospect_status = 'proposed'`, never the
 * status alone: before API patch 154 every new account was saved as `proposed`.
 */

import { z } from 'zod'
import { Lead } from './leads.ts'

/** Where a client account stands. */
export const CLIENT_STAGES = ['client', 'proposal_sent', 'proposal_declined', 'past'] as const
export const ClientStage = z.enum(CLIENT_STAGES).describe('Where the client account stands: `client`, `proposal_sent`, `proposal_declined` or `past`.')
export type ClientStage = z.infer<typeof ClientStage>

export const CLIENT_STAGE_LABELS: Record<ClientStage, string> = { client: 'Client', proposal_sent: 'Proposal Sent', proposal_declined: 'Proposal Declined', past: 'Past Client' }

/** The one rule for an account's stage; every screen and list reads it. */
export function clientStageOf(account: { status: string | null; prospectStatus: string | null; proposalSentAt?: string | null; proposalDeclinedAt?: string | null }): ClientStage {
  if (account.prospectStatus === 'proposed' && account.proposalSentAt) return account.proposalDeclinedAt ? 'proposal_declined' : 'proposal_sent'
  return account.status === 'inactive' ? 'past' : 'client'
}

/** Days before the follow-up task of a proposal is due (the requester's decision 9). */
export const PROPOSAL_FOLLOW_UP_DAYS = 14

const id = (what: string) => z.string().trim().min(1).max(200).describe(what)

export const ProposalSendBody = z
  .object({
    leadId: id('The lead (its id or LCID) the proposal goes to.').optional(),
    kind: z.enum(['individual', 'entity']).optional().describe('With `contactId`: a person or a business. A person without an open lead gets one.'),
    contactId: id('The person or business, when there is no lead.').optional(),
    clientNumber: z.string().trim().max(12).optional().describe('The number for a new account; the next free number when left out.'),
    displayName: z.string().trim().max(300).optional().describe("A new account's name (the contact's name when left out)."),
    followUpDueDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .nullable()
      .optional()
      .describe('Makes a follow-up task for the person saving, due this day (YYYY-MM-DD); null or left out makes none.'),
  })
  .strict()
  .refine((body) => Boolean(body.leadId) !== Boolean(body.contactId && body.kind), { message: 'Give a lead (leadId), or a contact (kind and contactId), not both.' })
export type ProposalSendBody = z.infer<typeof ProposalSendBody>

export const ProposalParams = z.object({ clientId: id('The client account.') })
export type ProposalParams = z.infer<typeof ProposalParams>

export const ProposalData = z.object({
  clientId: z.string().describe('The client account.'),
  clientNumber: z.string().describe('Its number.'),
  stage: ClientStage,
  newAccount: z.boolean().describe('True when the account was opened, or made active again, by this save.'),
  lead: Lead.nullable().describe('The lead after the save; null for a business.'),
  taskError: z.string().nullable().describe('Why the follow-up task could not be made (the proposal itself is saved); null when there is nothing to say.'),
})
export type ProposalData = z.infer<typeof ProposalData>

/** One unpaid invoice of a proposal's account. */
export const ProposalInvoice = z.object({
  id: z.string().describe('The invoice.'),
  invoiceNumber: z.string().nullable().describe('Its number.'),
  balance: z.number().describe('What is still owed on it.'),
  reason: z.string().nullable().describe('Why it is not voided with the proposal (work billed, a payment on it, or older than the proposal); null for one that is.'),
})
export type ProposalInvoice = z.infer<typeof ProposalInvoice>

export const ProposalCheckData = z.object({
  clientId: z.string().describe('The client account.'),
  clientNumber: z.string().describe('Its number.'),
  displayName: z.string().describe('Its name.'),
  sentAt: z.string().nullable().describe('When the proposal was sent (ISO time).'),
  /** The proposal's own invoices: unpaid, made while the proposal was open, and billing no recorded work. */
  voids: z.array(ProposalInvoice).describe('Invoices that declining voids.'),
  keeps: z.array(ProposalInvoice).describe('Unpaid invoices that declining leaves for a person to act on.'),
  unbilledWork: z.number().describe('Time and expenses recorded and not billed yet.'),
  unappliedPayments: z.number().describe('Payments received and not applied.'),
  trustBalance: z.number().describe('Money held in trust.'),
  closes: z.boolean().describe('True when declining also closes the account, because nothing is open.'),
})
export type ProposalCheckData = z.infer<typeof ProposalCheckData>

export const ProposalDeclineBody = z
  .object({
    reason: z.string().trim().max(1000).optional().describe("Why, saved in the WorkStream entry; for the firm's eyes."),
    /** What the person was shown, so an invoice made since is never voided unseen. */
    voidInvoiceIds: z.array(z.string().max(200)).max(200).describe('The invoices the person saw would be voided; refused when that list has changed since (PROPOSAL_CHANGED).'),
  })
  .strict()
export type ProposalDeclineBody = z.infer<typeof ProposalDeclineBody>

export const ProposalDeclinedData = ProposalData.extend({
  voidedInvoiceNumbers: z.array(z.string()).describe('The invoices voided.'),
  closed: z.boolean().describe('True when the account was closed; false when something is still open on it.'),
})
export type ProposalDeclinedData = z.infer<typeof ProposalDeclinedData>
