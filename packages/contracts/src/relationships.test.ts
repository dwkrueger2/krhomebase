// file: packages/contracts/src/relationships.test.ts
/** The relationship types and the client stages (docs/28; API patch 154): both cards agree, and one rule names a stage. */

import { describe, expect, it } from 'vitest'
import { clientStageOf, ProposalSendBody } from './proposals.ts'
import { RELATIONSHIP_TYPE_INFO, RELATIONSHIP_TYPES, relationshipFits, relationshipLabel, type RelationshipEnds } from './relationships.ts'

const TURNED: Record<RelationshipEnds, RelationshipEnds> = { 'individual-individual': 'individual-individual', 'individual-entity': 'entity-individual', 'entity-individual': 'individual-entity', 'entity-entity': 'entity-entity' }

describe('relationship types', () => {
  it('come back to themselves from the other card, and fit it', () => {
    for (const type of RELATIONSHIP_TYPES) {
      const { fits, opposite } = RELATIONSHIP_TYPE_INFO[type]
      expect(RELATIONSHIP_TYPE_INFO[opposite].opposite, type).toBe(type)
      for (const ends of fits) expect(relationshipFits(opposite, TURNED[ends]), `${type} ${ends}`).toBe(true)
    }
  })

  it('name an advisor with the occupation, typed for Other', () => {
    expect(relationshipLabel('advisor', 'cpa')).toBe('Advisor · CPA')
    expect(relationshipLabel('advisor', 'other', 'Farrier')).toBe('Advisor · Farrier')
    expect(relationshipLabel('parent', 'cpa')).toBe('Parent')
  })
})

describe('a client account’s stage', () => {
  it('is Proposal Sent only when a proposal was sent, never from the old default status', () => {
    expect(clientStageOf({ status: 'active', prospectStatus: 'proposed' })).toBe('client')
    expect(clientStageOf({ status: 'active', prospectStatus: 'proposed', proposalSentAt: '2026-12-24' })).toBe('proposal_sent')
    expect(clientStageOf({ status: 'inactive', prospectStatus: 'proposed', proposalSentAt: '2026-12-24', proposalDeclinedAt: '2026-12-30' })).toBe('proposal_declined')
    expect(clientStageOf({ status: 'active', prospectStatus: 'engaged', proposalSentAt: '2026-12-24' })).toBe('client')
    expect(clientStageOf({ status: 'inactive', prospectStatus: 'proposed' })).toBe('past')
  })

  it('takes a lead or a contact, not both', () => {
    expect(ProposalSendBody.safeParse({ leadId: 'L007' }).success).toBe(true)
    expect(ProposalSendBody.safeParse({ kind: 'entity', contactId: 'e1' }).success).toBe(true)
    expect(ProposalSendBody.safeParse({ contactId: 'e1' }).success).toBe(false)
    expect(ProposalSendBody.safeParse({ leadId: 'L007', kind: 'entity', contactId: 'e1' }).success).toBe(false)
  })
})
