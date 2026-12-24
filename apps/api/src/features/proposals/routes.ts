// file: apps/api/src/features/proposals/routes.ts
/**
 * Proposal Sent routes (docs/28, section 5):
 *
 *   POST /v1/proposals                        send a proposal to a lead, a person or a business
 *   GET  /v1/proposals/{clientId}             what declining would void, and what stays open
 *   POST /v1/proposals/{clientId}/acceptance  the account becomes a client, the lead Won
 *   POST /v1/proposals/{clientId}/decline     the lead Lost, the proposal's own invoices voided
 *
 * For the people who may convert a lead (the requester, Dec 24, 2026): the lead write roles with contacts.create. Closed
 * to outside tools: a decline voids invoices.
 */

import { ErrorEnvelope, ProposalCheckData, ProposalData, ProposalDeclineBody, ProposalDeclinedData, ProposalParams, ProposalSendBody, successEnvelope } from '@krhomebase/contracts'
import type { OpenAPIHono } from '@hono/zod-openapi'
import type { Context } from 'hono'
import { defineRoute } from '../../platform/defineRoute.ts'
import { failure } from '../../platform/envelope.ts'
import { logLine } from '../../platform/log.ts'
import type { AppEnv } from '../../platform/types.ts'
import { billingQueriesFor } from '../billing/queries.ts'
import { BillingError } from '../billing/rules.ts'
import { contactEditQueriesFor } from '../contact-edits/queries.ts'
import { ContactEditError, type Actor } from '../contact-edits/rules.ts'
import { leadQueriesFor, LeadsUnavailableError } from '../leads/queries.ts'
import { LEAD_WRITE_ROLES, LeadError } from '../leads/rules.ts'
import { payLinkContextFor, revokeInvoicePayLinks, type PayLinkEnv } from '../pay-links/rules.ts'
import { taskQueriesFor } from '../tasks/queries.ts'
import { createTask } from '../tasks/rules.ts'
import { proposalQueriesFor } from './queries.ts'
import { acceptProposal, checkProposal, declineProposal, ProposalError, sendProposal, type ProposalPorts } from './rules.ts'

const json = <T,>(schema: T) => ({ 'application/json': { schema } })
const error = (description: string) => ({ description, content: json(ErrorEnvelope) })
const unavailable503 = error('Proposals cannot be read or saved right now (PROPOSALS_UNAVAILABLE).')
const notFound404 = error('No such client account (PROPOSAL_NOT_FOUND), lead (LEAD_NOT_FOUND) or contact (PROPOSAL_CONTACT_NOT_FOUND).')
const notOpen409 = error('No proposal is open on this account (PROPOSAL_NOT_OPEN), or it has no .0 matter (PROPOSAL_ACCOUNT_INCOMPLETE).')
const common = { feature: 'proposals', access: { roles: LEAD_WRITE_ROLES }, permission: { resource: 'contacts', action: 'create' } as const }
const OPEN_ERRORS = ['PROPOSAL_NOT_FOUND', 'PROPOSAL_NOT_OPEN', 'PROPOSALS_UNAVAILABLE']

export const sendProposalRoute = defineRoute({
  ...common,
  method: 'post',
  path: '/v1/proposals',
  summary: 'Sends a proposal to a lead, a person or a business: opens the client account (next number and its .0 matter, or their closed one), marks it and the lead Proposal Sent, writes the first WorkStream entry, and may make a follow-up task.',
  errors: ['PROPOSAL_LEAD_CLOSED', 'PROPOSAL_ALREADY_SENT', 'PROPOSAL_ALREADY_CLIENT', 'PROPOSAL_PRACTICE_ACCOUNT', 'PROPOSAL_CONTACT_NOT_FOUND', 'PROPOSAL_ACCOUNT_INCOMPLETE', 'LEAD_NOT_FOUND', 'LEAD_LCID_EXHAUSTED', 'VALIDATION_INVALID_CLIENT_NUMBER', 'VALIDATION_CLIENT_NUMBER_ALREADY_ASSIGNED', 'PROPOSALS_UNAVAILABLE'],
  sideEffects: ['Writes client, matter and matter_party (the client account)', 'Writes lead, workstream_activity and task', 'Writes audit_log'],
  request: { body: { content: json(ProposalSendBody), required: true } },
  responses: {
    200: { description: 'The account, its stage and the lead.', content: json(successEnvelope(ProposalData)) },
    404: notFound404,
    409: error('The lead is closed (PROPOSAL_LEAD_CLOSED), a proposal is already out (PROPOSAL_ALREADY_SENT), the contact is a client and no lead was given (PROPOSAL_ALREADY_CLIENT), or it is a practice account (PROPOSAL_PRACTICE_ACCOUNT).'),
    422: error('The client number is not valid or is taken (VALIDATION_INVALID_CLIENT_NUMBER, VALIDATION_CLIENT_NUMBER_ALREADY_ASSIGNED).'),
    503: unavailable503,
  },
})

export const proposalRoute = defineRoute({
  ...common,
  method: 'get',
  path: '/v1/proposals/{clientId}',
  summary: 'What declining this open proposal would do: the invoices it voids, the unpaid ones it leaves, the money and work still open, and whether the account closes.',
  errors: OPEN_ERRORS,
  sideEffects: ['None'],
  request: { params: ProposalParams },
  responses: { 200: { description: 'The check.', content: json(successEnvelope(ProposalCheckData)) }, 404: notFound404, 409: notOpen409, 503: unavailable503 },
})

export const acceptProposalRoute = defineRoute({
  ...common,
  method: 'post',
  path: '/v1/proposals/{clientId}/acceptance',
  summary: 'Accepts the open proposal: the account becomes a client, its lead is converted (Won), and the WorkStream gets an entry.',
  errors: [...OPEN_ERRORS, 'LEAD_CONVERSION_FAILED'],
  sideEffects: ['Writes client, lead, task and workstream_activity', 'Writes audit_log'],
  request: { params: ProposalParams },
  responses: { 200: { description: 'The account and the lead.', content: json(successEnvelope(ProposalData)) }, 404: notFound404, 409: notOpen409, 503: unavailable503 },
})

export const declineProposalRoute = defineRoute({
  ...common,
  method: 'post',
  path: '/v1/proposals/{clientId}/decline',
  summary: "Declines the open proposal: voids the proposal's own unpaid invoices (flat fees with no work recorded) and their pay links, leaves every other unpaid invoice, marks the lead Lost, writes an entry, and closes the account when nothing is open on it.",
  errors: [...OPEN_ERRORS, 'PROPOSAL_CHANGED', 'VALIDATION_INVOICE_HAS_PAYMENTS'],
  sideEffects: ['Writes invoice, invoice_line_item, time_entry and client_ledger_entry (the voided invoices)', 'Revokes pay links (Stripe)', 'Writes client, lead and workstream_activity', 'Writes audit_log'],
  request: { params: ProposalParams, body: { content: json(ProposalDeclineBody), required: true } },
  responses: {
    200: { description: 'The account, the lead and the voided invoices.', content: json(successEnvelope(ProposalDeclinedData)) },
    404: notFound404,
    409: error('No proposal is open (PROPOSAL_NOT_OPEN), or its invoices are not the ones the person was shown (PROPOSAL_CHANGED).'),
    503: unavailable503,
  },
})

/** Maps a refusal of any feature the rules use to its reply; anything else is thrown on. */
function refused(c: Context<AppEnv>, caught: unknown) {
  if (caught instanceof ProposalError || caught instanceof LeadError || caught instanceof ContactEditError || caught instanceof BillingError) {
    logLine('PROPOSALS:refused', c.get('requestId'), { code: caught.code })
    return failure(c, caught.status, caught.code, caught.message)
  }
  if (caught instanceof LeadsUnavailableError) {
    console.error(JSON.stringify({ requestId: c.get('requestId'), area: 'PROPOSALS', message: caught.message }))
    return failure(c, 503, 'PROPOSALS_UNAVAILABLE', 'Proposals are not available right now.')
  }
  throw caught
}

function portsFor(c: Context<AppEnv>, actor: Actor): ProposalPorts | null {
  const proposals = proposalQueriesFor(c.env)
  const contacts = contactEditQueriesFor(c.env)
  const leads = leadQueriesFor(c.env)
  const billing = billingQueriesFor(c.env)
  if (!proposals || !contacts || !leads || !billing) return null
  return {
    proposals,
    contacts,
    leads,
    billing,
    async followUp(workstreamWsid, title, dueDate) {
      const tasks = taskQueriesFor(c.env)
      if (!tasks) return 'TASKS_UNAVAILABLE'
      try {
        await createTask(tasks, actor, { title: title.slice(0, 300), dueDate, workstreamWsid, assigneeUserIds: [actor.userId] }, new Date().toISOString(), async () => true)
        return null
      } catch (caught) {
        const code = (caught as { code?: unknown } | null)?.code
        logLine('PROPOSALS:follow-up-failed', actor.requestId, { code: typeof code === 'string' ? code : 'unknown' })
        return typeof code === 'string' ? code : 'TASKS_UNAVAILABLE'
      }
    },
    // As the void route (billing/routes.ts): after the void, and a failure leaves the void standing.
    async revokePayLinks(invoiceId) {
      const payLinks = payLinkContextFor(c.env as unknown as PayLinkEnv, actor)
      if (payLinks) await revokeInvoicePayLinks(payLinks, invoiceId, 'Proposal declined').catch(() => 0)
    },
  }
}

/** Registers one route. Typed loosely on purpose, as Leads' and Tasks': every route shares the shape. */
function handle(app: OpenAPIHono<AppEnv>, route: ReturnType<typeof defineRoute>, tag: string, work: (ports: ProposalPorts, actor: Actor, c: Context<AppEnv>) => Promise<unknown>) {
  app.openapi(route, (async (c: Context<AppEnv>) => {
    const session = c.get('session')
    const actor: Actor = { userId: session?.userId ?? '', email: session?.email ?? '', role: session?.role ?? '', requestId: c.get('requestId') }
    const ports = portsFor(c, actor)
    if (!ports || !session) return failure(c, 503, 'PROPOSALS_UNAVAILABLE', 'Proposals are not available right now.')
    try {
      const data = await work(ports, actor, c)
      logLine(`PROPOSALS:${tag}`, actor.requestId, { route: route.path })
      return c.json({ ok: true as const, data, requestId: actor.requestId }, 200)
    } catch (caught) {
      return refused(c, caught)
    }
  }) as any)
}

const valid = <T,>(c: Context<AppEnv>, part: 'param' | 'json') => (c.req as any).valid(part) as T
const clientIdOf = (c: Context<AppEnv>) => valid<ProposalParams>(c, 'param').clientId

export function registerProposals(app: OpenAPIHono<AppEnv>) {
  const now = () => new Date().toISOString()
  handle(app, sendProposalRoute, 'send', (ports, actor, c) => sendProposal(ports, actor, valid<ProposalSendBody>(c, 'json'), now()))
  handle(app, proposalRoute, 'check', (ports, _actor, c) => checkProposal(ports, clientIdOf(c)))
  handle(app, acceptProposalRoute, 'accept', (ports, actor, c) => acceptProposal(ports, actor, clientIdOf(c), now()))
  handle(app, declineProposalRoute, 'decline', (ports, actor, c) => declineProposal(ports, actor, clientIdOf(c), valid<ProposalDeclineBody>(c, 'json'), now()))
}
