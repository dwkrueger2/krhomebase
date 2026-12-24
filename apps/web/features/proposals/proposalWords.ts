// file: apps/web/features/proposals/proposalWords.ts
/**
 * Pure rules and sentences of Proposal Sent on the screens (docs/28, section 5): which proposal buttons a lead or a
 * contact gets, how long a proposal has been out, and what the screen says after a save.
 */

import { isOpenLead, type ClientStage, type Lead, type ProposalCheckData, type ProposalData, type ProposalDeclinedData } from '@krhomebase/contracts'

/** Who a proposal goes to, or is out to. */
export interface ProposalTarget {
  name: string
  /** The lead, on the Leads screen. */
  leadId?: string
  /** A person or a business, on their card. */
  contact?: { kind: 'individual' | 'entity'; id: string }
  /** The account they have already; a proposal is sent on it and no number is asked. */
  clientId: string | null
  clientNumber: string | null
  /** True while a proposal is out: Accept and Decline instead of Send. */
  sent: boolean
}

const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
export const proposalMoney = (amount: number): string => money.format(amount)

/** Whole days since an ISO time, never below 0; null without one. */
export function daysSince(value: string | null | undefined, now: Date = new Date()): number | null {
  const at = value ? Date.parse(value) : Number.NaN
  return Number.isNaN(at) ? null : Math.max(0, Math.floor((now.getTime() - at) / 86_400_000))
}

/** "Proposal Sent · 3 days" (or "· today"). */
export function proposalSentLabel(sentAt: string | null | undefined, now?: Date): string {
  const days = daysSince(sentAt, now)
  return days === null ? 'Proposal Sent' : `Proposal Sent · ${days === 0 ? 'today' : `${days} ${days === 1 ? 'day' : 'days'}`}`
}

/** A lead's proposal buttons: Send while it is open, Accept and Decline while one is out; null for a closed lead. */
export function leadProposalTarget(lead: Lead, client: { clientId: string | null; clientNumber: string | null } | null): ProposalTarget | null {
  if (!isOpenLead(lead)) return null
  const sent = lead.status === 'proposal' && Boolean(lead.proposalClientId)
  return {
    name: lead.displayName,
    leadId: lead.id,
    clientId: sent ? (lead.proposalClientId ?? null) : (client?.clientId ?? null),
    clientNumber: sent ? (lead.proposalClientNumber ?? null) : (client?.clientNumber ?? null),
    sent,
  }
}

/**
 * A contact card's proposal buttons. An active client gets none here: new work for a client starts with a lead, and the
 * proposal goes out from the lead. A practice account never gets one.
 */
export function contactProposalTarget(contact: { id: string; kind: 'individual' | 'entity'; displayName: string; clientId: string | null; clientNumber: string | null; clientStage?: ClientStage | null; clientIsPractice?: boolean; isClient: boolean }): ProposalTarget | null {
  if (contact.clientIsPractice || contact.clientStage === 'client' || (contact.isClient && !contact.clientStage)) return null
  return { name: contact.displayName, contact: { kind: contact.kind, id: contact.id }, clientId: contact.clientId, clientNumber: contact.clientNumber, sent: contact.clientStage === 'proposal_sent' }
}

export function sentMessage(name: string, data: ProposalData): string {
  const saved = `Proposal sent to ${name}. ${data.newAccount ? `Account ${data.clientNumber} is open` : `It is on account ${data.clientNumber}`}, with WorkStream and billing.`
  return data.taskError ? `${saved} The follow-up task was not made: ${data.taskError}` : saved
}

export const acceptedMessage = (name: string, data: ProposalData): string => `${name} accepted: client ${data.clientNumber}.${data.lead ? ` Lead ${data.lead.lcid ?? ''} is Won.` : ''}`

export function declinedMessage(name: string, data: ProposalDeclinedData): string {
  const voided = data.voidedInvoiceNumbers.length ? ` Voided ${data.voidedInvoiceNumbers.join(', ')}.` : ''
  const account = data.closed ? 'is closed and keeps its number.' : data.stage === 'client' ? 'is not changed.' : 'stays open: something on it still needs you.'
  return `${name} declined.${voided} Account ${data.clientNumber} ${account}`
}

/** What stays on the account after a decline and waits for a person; empty when nothing does. */
export function openMoneyLines(check: ProposalCheckData): string[] {
  const lines = check.keeps.map((invoice) => `Invoice ${invoice.invoiceNumber ?? invoice.id}, ${proposalMoney(invoice.balance)} owed: ${invoice.reason ?? 'not part of the proposal'}`)
  if (check.unbilledWork > 0) lines.push(`${proposalMoney(check.unbilledWork)} of time and expenses not billed yet`)
  if (check.unappliedPayments > 0) lines.push(`${proposalMoney(check.unappliedPayments)} received and not applied`)
  if (check.trustBalance > 0) lines.push(`${proposalMoney(check.trustBalance)} held in trust`)
  return lines
}
