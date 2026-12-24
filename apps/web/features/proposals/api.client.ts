'use client'
// file: apps/web/features/proposals/api.client.ts
/**
 * Browser calls for Proposal Sent (docs/28, section 5; API patch 154, `packages/contracts/src/proposals.ts`):
 *
 *   POST /api/v1/proposals                        send a proposal: opens the client account, WorkStream and billing
 *   GET  /api/v1/proposals/{clientId}             what declining would do
 *   POST /api/v1/proposals/{clientId}/acceptance  the account is engaged, the lead Won
 *   POST /api/v1/proposals/{clientId}/decline     the lead Lost, the proposal's own unpaid invoices voided
 *
 * A refusal throws `ProposalApiError` with a plain sentence; the API's own sentence is shown for the codes that name an
 * account or a lead.
 */

import { ErrorEnvelope, ProposalCheckData, ProposalData, ProposalDeclinedData, successEnvelope, type ProposalDeclineBody, type ProposalSendBody } from '@krhomebase/contracts'
import type { z } from 'zod'
import { L } from '@/lib/KRUtilities'

export class ProposalApiError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message)
    this.name = 'ProposalApiError'
  }
}

const ERROR_SENTENCES: Record<string, string> = {
  PROPOSALS_UNAVAILABLE: 'Proposals cannot be read or saved right now. Try again in a moment.',
  VALIDATION_INVALID_CLIENT_NUMBER: 'The client number must be a positive whole number.',
  VALIDATION_CLIENT_NUMBER_ALREADY_ASSIGNED: 'That client number is already taken.',
  VALIDATION_INVOICE_HAS_PAYMENTS: 'One of the invoices has a payment now. Look at the list again.',
  PERMISSION_REQUIRED: 'You need the contacts create permission for this.',
  MAINTENANCE_LOCKED: 'Changes are paused for maintenance. Try again later.',
  UNAUTHENTICATED: 'Your session has ended. Sign in again.',
  FORBIDDEN: 'You may not do this.',
  VALIDATION_FAILED: 'Something in the proposal is missing or not allowed.',
}

async function send<T extends z.ZodTypeAny>(schema: T, method: 'GET' | 'POST', path: string, body?: unknown): Promise<z.infer<T>> {
  let response: Response
  try {
    response = await fetch(path, {
      method,
      credentials: 'same-origin',
      headers: body === undefined ? undefined : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch (error) {
    L(`[PROPOSALS_API:52] network failure method=${method} error=${error instanceof Error ? error.message.slice(0, 80) : 'unknown'}`)
    throw new ProposalApiError('NETWORK_ERROR', 'KR Homebase could not be reached. Check the connection and try again.')
  }
  const reply: unknown = await response.json().catch(() => null)
  const parsed = successEnvelope(schema).safeParse(reply)
  if (response.ok && parsed.success) return (parsed.data as { data: z.infer<T> }).data
  const refusal = ErrorEnvelope.safeParse(reply)
  const code = refusal.success ? refusal.data.error.code : 'UNEXPECTED_REPLY'
  L(`[PROPOSALS_API:60] refused method=${method} status=${response.status} code=${code} requestId=${refusal.success ? (refusal.data.requestId ?? '-') : '-'}`)
  throw new ProposalApiError(code, ERROR_SENTENCES[code] ?? (refusal.success ? refusal.data.error.message : 'The proposal was not saved.'))
}

const accountPath = (clientId: string) => `/api/v1/proposals/${encodeURIComponent(clientId)}`

export const sendProposal = (body: ProposalSendBody): Promise<ProposalData> => send(ProposalData, 'POST', '/api/v1/proposals', body)
export const checkProposal = (clientId: string): Promise<ProposalCheckData> => send(ProposalCheckData, 'GET', accountPath(clientId))
export const acceptProposal = (clientId: string): Promise<ProposalData> => send(ProposalData, 'POST', `${accountPath(clientId)}/acceptance`)
export const declineProposal = (clientId: string, body: ProposalDeclineBody): Promise<ProposalDeclinedData> => send(ProposalDeclinedData, 'POST', `${accountPath(clientId)}/decline`, body)
