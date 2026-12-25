// file: apps/api/src/features/proposals/rules.ts
/**
 * Proposal Sent (docs/28, section 5; the requester, Dec 24, 2026). An ordinary client account in an earlier stage, so
 * WorkStream and billing work as for any client. Contracts and the stage rule: `packages/contracts/src/proposals.ts`.
 *
 * Send (`sendProposal`):
 *   1. To a lead, a person or a business. A person without an open lead gets one; a business has none. A closed or
 *      converted lead, a practice account, an open proposal, and a contact who is already a client (use a lead) are
 *      refused.
 *   2. The account: a new one with the next number (or the one sent) and its `.0`; a past client's or a declined
 *      proposal's own account is opened again; an active client's stays a client, and only the lead says Proposal Sent.
 *   3. The first WorkStream entry says so and names the lead. All of it is one batch with its audit rows.
 *   4. The follow-up task goes on that entry. It is made after the batch: when it fails, the proposal stands and the
 *      reply says why.
 *
 * Accept (`acceptProposal`): with a lead, the lead's conversion (`convertLead`), which also marks the account engaged;
 * a business's account is only marked engaged, with an entry.
 *
 * Decline (`declineProposal`; the requester: "a proposal invoice to them that is declined can be automatically voided",
 * but never "unpaid invoices" for work): a proposal's own invoice is unpaid with no payment on it, made since the
 * proposal went out, and bills only flat fees with no recorded work under them. Those are voided with their pay links;
 * no super admin is needed, because the rule decides and not the person. Every other unpaid invoice stays. The account
 * closes only when nothing is open on it. The person sends the invoices they were shown; a different list now is refused.
 */

import {
  clientStageOf,
  isOpenLead,
  type BillingInvoice,
  type ClientStage,
  type Lead,
  type ProposalCheckData,
  type ProposalData,
  type ProposalDeclineBody,
  type ProposalDeclinedData,
  type ProposalInvoice,
  type ProposalSendBody,
} from '@krhomebase/contracts'
import type { AuditEntry } from '../../platform/queries.ts'
import type { BillingQueries } from '../billing/queries.ts'
import { loadBillingRecord, voidInvoice } from '../billing/rules.ts'
import type { ContactEditQueries } from '../contact-edits/queries.ts'
import { ContactEditError, isUniqueClash, newClientAccount, type Actor } from '../contact-edits/rules.ts'
import type { LeadQueries } from '../leads/queries.ts'
import { convertLead, createLead, getLead } from '../leads/rules.ts'
import { accountEntry, leadChip, leadEntry, paragraph, withNewWsid } from '../workstream/accountEntry.ts'
import type { ProposalAccountRow, ProposalQueries } from './queries.ts'

/** A refusal: code, HTTP status, a plain sentence. */
export class ProposalError extends Error {
  constructor(
    readonly code: string,
    readonly status: 404 | 409 | 422,
    message: string,
  ) {
    super(message)
    this.name = 'ProposalError'
  }
}

export interface ProposalPorts {
  proposals: ProposalQueries
  contacts: ContactEditQueries
  leads: LeadQueries
  billing: BillingQueries
  /** Makes the follow-up task on the entry given; answers why it could not, or null. */
  followUp(entryWsid: string, title: string, dueDate: string): Promise<string | null>
  /** Revokes a voided invoice's open pay links. Never throws. */
  revokePayLinks(invoiceId: string): Promise<void>
}

const CENT = 0.005

const stageOf = (account: ProposalAccountRow): ClientStage =>
  clientStageOf({ status: account.status, prospectStatus: account.prospect_status, proposalSentAt: account.proposal_sent_at, proposalDeclinedAt: account.proposal_declined_at })

const auditOf = (actor: Actor, action: string, clientId: string, newJson: unknown): AuditEntry => ({
  requestId: actor.requestId,
  actorUserId: actor.userId,
  actorEmail: actor.email,
  actorRole: actor.role,
  // `clients` makes the contacts and that account's billing stale in other browsers (features/changes).
  resource: 'clients',
  action,
  targetTable: 'client',
  targetId: clientId,
  clientId,
  newJson,
})

/** The same for the lead's row, so the Leads list reloads. */
const leadAuditOf = (actor: Actor, action: string, leadId: string, clientId: string, newJson: unknown): AuditEntry => ({ ...auditOf(actor, action, clientId, newJson), resource: 'leads', targetTable: 'lead', targetId: leadId })

async function accountEntryMatter(ports: ProposalPorts, clientId: string): Promise<string> {
  const matterId = await ports.leads.generalMatterId(clientId)
  if (!matterId) throw new ProposalError('PROPOSAL_ACCOUNT_INCOMPLETE', 409, 'The account has no .0 Client General Matters. Add it first.')
  return matterId
}

export async function sendProposal(ports: ProposalPorts, actor: Actor, body: ProposalSendBody, now: string): Promise<ProposalData> {
  const { proposals, contacts, leads } = ports
  const kind = body.leadId ? 'individual' : body.kind!
  let lead: Lead | null = body.leadId ? (await getLead(leads, body.leadId)).lead : null
  if (lead && !isOpenLead(lead)) throw new ProposalError('PROPOSAL_LEAD_CLOSED', 409, lead.convertedClientId ? 'This lead is already a client.' : 'This lead is closed. Change its status first.')
  const contactId = lead?.individualId ?? body.contactId!
  const contactName = await proposals.contactName(kind, contactId)
  if (!contactName) throw new ProposalError('PROPOSAL_CONTACT_NOT_FOUND', 404, 'No such contact.')

  // The account the contact has already.
  const own = await contacts.clientForIdentity(kind, contactId)
  const account = own ? await proposals.account(own.id) : null
  const stage = account ? stageOf(account) : null
  if (account && Number(account.is_practice ?? 0) === 1) throw new ProposalError('PROPOSAL_PRACTICE_ACCOUNT', 409, 'A practice account cannot be sent a proposal.')
  if (stage === 'proposal_sent' || (account && (await proposals.openLeadId(account.id)))) throw new ProposalError('PROPOSAL_ALREADY_SENT', 409, `A proposal is already out on account ${account!.client_number}. Accept or decline it first.`)
  if (stage === 'client' && !lead) throw new ProposalError('PROPOSAL_ALREADY_CLIENT', 409, 'This contact is already a client. Add a lead for the new work, then send the proposal from the lead.')

  // A person's own lead carries the inquiry and the LeadStream; made (or found) before the account, in its own batch.
  if (!lead && kind === 'individual') lead = (await createLead(leads, contacts, actor, { individualId: contactId }, now)).lead

  const opened = account ? null : await newClientAccount(contacts, actor, { kind, contactId, clientNumber: body.clientNumber, displayName: body.displayName?.trim() || contactName, prospectStatus: 'proposed', proposalSentAt: now, now })
  const clientId = opened?.clientId ?? account!.id
  const clientNumber = opened?.clientNumber ?? account!.client_number
  const matterId = opened?.matterId ?? (await accountEntryMatter(ports, clientId))
  const accountStatements = opened
    ? opened.statements
    : stage === 'client'
      ? [proposals.noteProposalOnClient(clientId, now)]
      : [proposals.reopenAsProposal(clientId, stage === 'past' ? 'engaged' : account!.proposal_prior_status, now)]

  const wsid = await withNewWsid(async (code) => {
    const entry = accountEntry(actor, code, {
      clientId,
      matterId,
      subject: lead ? `Proposal sent to lead ${lead.lcid ?? lead.displayName}` : 'Proposal sent',
      noteHtml: lead ? `<p>Proposal sent to lead ${leadChip(lead)}. What was written before it is in the lead's LeadStream.</p>` : paragraph('Proposal sent.'),
      now,
      from: 'proposal sent',
    })
    try {
      await contacts.run([
        ...accountStatements,
        ...(lead ? [proposals.linkLead(lead.id, clientId, now), proposals.audit(leadAuditOf(actor, 'PROPOSAL_SENT', lead.id, clientId, { clientNumber }))] : []),
        proposals.audit(auditOf(actor, 'PROPOSAL_SENT', clientId, { clientNumber, leadId: lead?.id ?? null, newAccount: Boolean(opened) })),
        ...proposals.entry(entry),
      ])
    } catch (error) {
      if (isUniqueClash(error, 'client', 'client_number')) throw new ContactEditError('VALIDATION_CLIENT_NUMBER_ALREADY_ASSIGNED', 422, `Client number ${clientNumber} was just taken. Try again.`)
      throw error
    }
    return code
  })
  const taskError = body.followUpDueDate ? await ports.followUp(wsid, `Follow up on the proposal to ${lead?.displayName ?? contactName}`, body.followUpDueDate) : null
  return { ...(await proposalData(ports, clientId, lead?.id ?? null)), newAccount: stage !== 'client', taskError }
}

/** The account and lead as they stand now. */
async function proposalData(ports: ProposalPorts, clientId: string, leadId: string | null): Promise<ProposalData> {
  const account = (await ports.proposals.account(clientId))!
  return { clientId, clientNumber: account.client_number, stage: stageOf(account), newAccount: false, lead: leadId ? (await getLead(ports.leads, leadId)).lead : null, taskError: null }
}

/** The account with an open proposal, and its lead. `ownStage` is false when the account is an active client's. */
async function requireOpen(ports: ProposalPorts, clientId: string): Promise<{ account: ProposalAccountRow; leadId: string | null; ownStage: boolean }> {
  const account = await ports.proposals.account(clientId)
  if (!account) throw new ProposalError('PROPOSAL_NOT_FOUND', 404, 'No such client account.')
  const leadId = await ports.proposals.openLeadId(clientId)
  const ownStage = stageOf(account) === 'proposal_sent'
  if (!ownStage && !leadId) throw new ProposalError('PROPOSAL_NOT_OPEN', 409, 'No proposal is open on this account.')
  return { account, leadId, ownStage }
}

/** Why an unpaid invoice is not the proposal's own; null when it is. */
function keepReason(invoice: BillingInvoice, since: ReadonlySet<string>, record: Awaited<ReturnType<typeof loadBillingRecord>>): string | null {
  if (invoice.status === 'Partially paid' || record.ledgerEntries.some((row) => row.invoiceId === invoice.id && row.paymentId)) return 'It has a payment on it.'
  if (!since.has(invoice.id)) return 'It is older than the proposal.'
  const planIds = new Set((invoice.planAmounts ?? []).map((part) => part.planId))
  const entryIds = new Set([...invoice.entryIds, ...(invoice.planParts ?? []).map((part) => part.timeEntryId)])
  const entries = record.timeEntries.filter((entry) => entryIds.has(entry.id) || (entry.plan && planIds.has(entry.plan.planId)))
  if (!entries.length || entries.length < entryIds.size) return 'It does not bill a flat fee.'
  if (entries.some((entry) => entry.kind !== 'Flat Fee Service' || entry.includedHours || entry.includedExpenses)) return 'It bills recorded work.'
  return null
}

/** What declining would do. Reads only. */
export async function checkProposal(ports: ProposalPorts, clientId: string): Promise<ProposalCheckData> {
  const { account, ownStage } = await requireOpen(ports, clientId)
  const base = { clientId, clientNumber: account.client_number, displayName: account.display_name, sentAt: account.proposal_sent_at }
  // A client's new work was declined: their billing has nothing to do with it.
  if (!ownStage) return { ...base, voids: [], keeps: [], unbilledWork: 0, unappliedPayments: 0, trustBalance: 0, closes: false }

  const [record, sinceIds] = await Promise.all([loadBillingRecord(ports.billing, clientId, null), ports.proposals.invoiceIdsSince(clientId, account.proposal_sent_at!)])
  const since = new Set(sinceIds)
  const voids: ProposalInvoice[] = []
  const keeps: ProposalInvoice[] = []
  for (const invoice of record.invoices) {
    if ((invoice.status !== 'Unpaid' && invoice.status !== 'Partially paid') || invoice.amountDue <= CENT) continue
    const reason = keepReason(invoice, since, record)
    ;(reason ? keeps : voids).push({ id: invoice.id, invoiceNumber: invoice.invoiceNumber, balance: invoice.amountDue, reason })
  }
  // Time and expenses not billed yet, and fees with work recorded under them. A bare fee is the proposal's price, not work.
  const unbilledWork = record.timeEntries
    .filter((entry) => !entry.invoiceId && !entry.includedIn && !entry.noChargeReason && (entry.billingStatus === 'Delay Bill' || entry.billingStatus === 'Bill Next Invoice'))
    .filter((entry) => entry.kind !== 'Flat Fee Service' || entry.includedHours || entry.includedExpenses)
    .reduce((sum, entry) => sum + entry.amount, 0)
  const { unappliedPayments, trustBalance } = record.accountTotals
  const closes = !keeps.length && [unbilledWork, unappliedPayments, trustBalance].every((amount) => Math.abs(amount) <= CENT)
  return { ...base, voids, keeps, unbilledWork: Math.round(unbilledWork * 100) / 100, unappliedPayments, trustBalance, closes }
}

export async function acceptProposal(ports: ProposalPorts, actor: Actor, clientId: string, now: string): Promise<ProposalData> {
  const { leadId } = await requireOpen(ports, clientId)
  if (leadId) {
    await convertLead(ports.leads, ports.contacts, actor, leadId, { clientId }, now)
    return proposalData(ports, clientId, leadId)
  }
  const matterId = await accountEntryMatter(ports, clientId)
  await withNewWsid((wsid) =>
    ports.contacts.run([
      ports.proposals.accept(clientId, now),
      ports.proposals.audit(auditOf(actor, 'PROPOSAL_ACCEPTED', clientId, { prospectStatus: 'engaged' })),
      ...ports.proposals.entry(accountEntry(actor, wsid, { clientId, matterId, subject: 'Proposal accepted', noteHtml: paragraph('Proposal accepted.'), now, from: 'proposal accepted' })),
    ]),
  )
  return proposalData(ports, clientId, null)
}

export async function declineProposal(ports: ProposalPorts, actor: Actor, clientId: string, body: ProposalDeclineBody, now: string): Promise<ProposalDeclinedData> {
  const { leadId, ownStage } = await requireOpen(ports, clientId)
  const check = await checkProposal(ports, clientId)
  const shown = new Set(body.voidInvoiceIds)
  if (shown.size !== check.voids.length || check.voids.some((invoice) => !shown.has(invoice.id))) throw new ProposalError('PROPOSAL_CHANGED', 409, 'The invoices of this proposal have changed. Look at the list again.')

  const matterId = await accountEntryMatter(ports, clientId)
  const voided: string[] = []
  for (const invoice of check.voids) {
    await voidInvoice(ports.billing, clientId, invoice.id, 'Proposal declined', actor)
    await ports.revokePayLinks(invoice.id)
    voided.push(invoice.invoiceNumber ?? invoice.id)
  }
  const lines = [
    `Proposal declined.${body.reason?.trim() ? ` ${body.reason.trim()}` : ''}`,
    ...(voided.length ? [`Voided with it: invoice ${voided.join(', ')}.`] : []),
    ...(check.keeps.length ? [`Still unpaid, for someone to act on: invoice ${check.keeps.map((invoice) => invoice.invoiceNumber ?? invoice.id).join(', ')}.`] : []),
  ]
  await withNewWsid((wsid) =>
    ports.contacts.run([
      // An active client's own account is left as it is; only their lead is lost.
      ...(ownStage ? [ports.proposals.decline(clientId, check.closes, now)] : []),
      ...(leadId ? [ports.proposals.loseLead(leadId, now), ports.proposals.audit(leadAuditOf(actor, 'PROPOSAL_DECLINED', leadId, clientId, { status: 'lost' }))] : []),
      ports.proposals.audit(auditOf(actor, 'PROPOSAL_DECLINED', clientId, { closed: check.closes, voidedInvoices: voided })),
      ...ports.proposals.entry(accountEntry(actor, wsid, { clientId, matterId, subject: 'Proposal declined', noteHtml: lines.map(paragraph).join(''), now, from: 'proposal declined' })),
      // The lead keeps the decline too, so it stays in the LeadStream when the account closes (docs/30; the requester, Dec 24, 2026).
      ...(leadId ? ports.proposals.entry(leadEntry(actor, { leadId, subject: 'Proposal declined', noteHtml: lines.map(paragraph).join(''), now, from: 'proposal declined' })) : []),
    ]),
  )
  return { ...(await proposalData(ports, clientId, leadId)), voidedInvoiceNumbers: voided, closed: ownStage && check.closes }
}
