// file: apps/web/features/proposals/proposals.test.tsx
/**
 * Proposal Sent on the screens (docs/28, section 5; web patch 723): who gets which buttons, the days a proposal has
 * been out, and the sentences after a save. Made-up people only.
 *
 * Run: pnpm --dir apps/web exec vitest run features/proposals
 */

import type { Lead, ProposalCheckData, ProposalData, ProposalDeclinedData } from '@krhomebase/contracts'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import ProposalActions from './components/ProposalActions.client'
import { acceptedMessage, contactProposalTarget, declinedMessage, leadProposalTarget, openMoneyLines, proposalSentLabel, sentMessage, type ProposalTarget } from './proposalWords'

const lead = (extra: Partial<Lead> = {}): Lead => ({ id: 'lead_1', lcid: 'L007', displayName: 'Lee Lead', status: 'contacted', proposalClientId: null, proposalClientNumber: null, convertedClientId: null, ...extra }) as Lead
const person = { id: 'ind_1', kind: 'individual' as const, displayName: 'Pat Person', clientId: null, clientNumber: null, isClient: false }
const saved: ProposalData = { clientId: 'cl_1', clientNumber: '501', stage: 'proposal_sent', newAccount: true, lead: null, taskError: null }

describe('the buttons', () => {
  const draw = (target: ProposalTarget) => renderToStaticMarkup(<ProposalActions buttonClassName="" target={target} onSaved={() => {}} />)

  it('sends to an open lead, and accepts or declines while the proposal is out', () => {
    const open = leadProposalTarget(lead(), null)!
    expect(open).toMatchObject({ leadId: 'lead_1', clientId: null, sent: false })
    expect(draw(open)).toContain('Send proposal')
    const out = leadProposalTarget(lead({ status: 'proposal', proposalClientId: 'cl_1', proposalClientNumber: '501' }), null)!
    expect(out).toMatchObject({ clientId: 'cl_1', clientNumber: '501', sent: true })
    expect(draw(out)).toContain('Accept proposal')
    expect(draw(out)).toContain('Decline proposal')
    expect(draw(out)).not.toContain('Send proposal')
    expect(leadProposalTarget(lead({ status: 'lost' }), null)).toBeNull()
  })

  it('gives a card buttons for a non client, a business and a declined account, never an active or practice client', () => {
    expect(contactProposalTarget(person)).toMatchObject({ contact: { kind: 'individual', id: 'ind_1' }, sent: false })
    expect(contactProposalTarget({ ...person, kind: 'entity' })).toMatchObject({ contact: { kind: 'entity', id: 'ind_1' } })
    expect(contactProposalTarget({ ...person, clientId: 'cl_1', clientNumber: '501', clientStage: 'proposal_declined' })).toMatchObject({ clientId: 'cl_1', sent: false })
    expect(contactProposalTarget({ ...person, isClient: true, clientId: 'cl_1', clientStage: 'proposal_sent' })?.sent).toBe(true)
    expect(contactProposalTarget({ ...person, isClient: true, clientId: 'cl_1', clientStage: 'client' })).toBeNull()
    expect(contactProposalTarget({ ...person, isClient: true, clientId: 'cl_1' })).toBeNull()
    expect(contactProposalTarget({ ...person, clientIsPractice: true })).toBeNull()
  })
})

describe('the words', () => {
  it('counts the days a proposal has been out', () => {
    const now = new Date('2026-12-24T18:00:00.000Z')
    expect(proposalSentLabel('2026-12-24T15:00:00.000Z', now)).toBe('Proposal Sent · today')
    expect(proposalSentLabel('2026-12-23T15:00:00.000Z', now)).toBe('Proposal Sent · 1 day')
    expect(proposalSentLabel('2026-12-14T15:00:00.000Z', now)).toBe('Proposal Sent · 10 days')
    expect(proposalSentLabel(null, now)).toBe('Proposal Sent')
  })

  it('says what was saved, and when the follow-up task was not made', () => {
    expect(sentMessage('Lee Lead', saved)).toBe('Proposal sent to Lee Lead. Account 501 is open, with WorkStream and billing.')
    expect(sentMessage('Lee Lead', { ...saved, taskError: 'Tasks are not available.' })).toContain('The follow-up task was not made: Tasks are not available.')
    expect(acceptedMessage('Lee Lead', { ...saved, lead: lead() })).toBe('Lee Lead accepted: client 501. Lead L007 is Won.')
  })

  it('says after a decline what was voided and whether the account closed', () => {
    const declined: ProposalDeclinedData = { ...saved, stage: 'proposal_declined', voidedInvoiceNumbers: ['K-501-01'], closed: true }
    expect(declinedMessage('Lee Lead', declined)).toBe('Lee Lead declined. Voided K-501-01. Account 501 is closed and keeps its number.')
    expect(declinedMessage('Lee Lead', { ...declined, voidedInvoiceNumbers: [], closed: false })).toBe('Lee Lead declined. Account 501 stays open: something on it still needs you.')
    expect(declinedMessage('Lee Lead', { ...declined, stage: 'client', voidedInvoiceNumbers: [], closed: false })).toBe('Lee Lead declined. Account 501 is not changed.')
  })

  it('lists the money a decline leaves for a person: invoiced work is never voided by it', () => {
    const check = { clientId: 'cl_1', clientNumber: '501', displayName: 'Lee Lead', sentAt: null, voids: [], keeps: [{ id: 'inv_2', invoiceNumber: 'K-501-02', balance: 200, reason: 'bills recorded work' }], unbilledWork: 75, unappliedPayments: 0, trustBalance: 500, closes: false } as unknown as ProposalCheckData
    expect(openMoneyLines(check)).toEqual(['Invoice K-501-02, $200.00 owed: bills recorded work', '$75.00 of time and expenses not billed yet', '$500.00 held in trust'])
    expect(openMoneyLines({ ...check, keeps: [], unbilledWork: 0, trustBalance: 0 })).toEqual([])
  })
})
