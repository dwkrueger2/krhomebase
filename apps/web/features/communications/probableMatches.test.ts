// file: apps/web/features/communications/probableMatches.test.ts
/**
 * Tests for matching probable chips in the browser (web patch 687; voice notes stage V3b, `docs/20_Voice_Notes_Plan.md`,
 * decision 4 and question 6): every list searched, the AI's other spellings tried, the entry's client first, and Approve
 * auto chips offering only a name with exactly one sure match (the fuzzy matcher's own decision, with New contact's
 * thresholds).
 */

import { describe, expect, it } from 'vitest'
import type { KRContactRecord } from '@/features/contacts/types'
import type { ProbableName } from './probableChips'
import { autoChipOffers, contactContext, MATCH_OPTIONS, probableMatches } from './probableMatches'

const contact = (id: string, displayName: string, extra: Partial<KRContactRecord> = {}): KRContactRecord => {
  const [firstName = null, ...rest] = displayName.split(' ')
  return ({ id, kind: 'individual', typeLabel: 'Individual', displayName, firstName, lastName: rest.join(' ') || null, preferredName: null, email: null, phone: null, city: '', isClient: false, clientId: null, clientNumber: null, clientStatus: null, relatedMatters: [], relatedContacts: [], ...extra }) as KRContactRecord
}

const CONTACTS = [
  contact('c-bob', 'Bob Smith', { isClient: true, clientId: 'cl-307', clientNumber: '307', email: 'bob@example.com', phone: '5550100123', city: 'Dallas', relatedContacts: [{ id: 'c-sue', displayName: 'Sue Smith' }] }),
  contact('c-sue', 'Sue Smith', { icid: 'I0050' }),
  contact('c-ann', 'Ann Lee', { icid: 'I0051' }),
  contact('c-ann2', 'Ann Leigh', { icid: 'I0052' }),
  contact('c-acme', 'Acme Trust LLC', { kind: 'entity', typeLabel: 'Entity', ecid: 'E0012', firstName: null, lastName: null }),
  contact('c-dee', 'Dee Lane', { icid: 'I0053' }),
]

const LEADS = [
  { id: 'lead-dee', lcid: 'L012', individualId: 'c-dee', displayName: 'Dee Lane', email: null, phone: null },
  { id: 'lead-far', lcid: 'L013', individualId: 'c-not-here', displayName: 'Far Away', email: 'far@example.com', phone: null },
]
const USERS = [{ id: 'u-pat', displayName: 'Pat Sample', staffCode: 'PS' }]
const MATTERS = [{ id: 'm-3071', number: '307.1', label: 'Estate plan', clientId: 'cl-307' }]

const name = (text: string, kind: ProbableName['kind'] = 'person', variants: string[] = [], id = 'p1'): ProbableName => ({ id, kind, text, hint: '', variants })
const sources = { contacts: CONTACTS, leads: LEADS, users: USERS, matters: MATTERS }

describe('probableMatches', () => {
  it('uses the thresholds New contact already uses', () => {
    expect(MATCH_OPTIONS).toEqual({ autoThreshold: 0.9, reviewThreshold: 0.55, maxCandidates: 5 })
  })

  it('finds a client by the exact name, surely, with what makes it that record', () => {
    const [best] = probableMatches(name('Bob Smith'), sources)
    expect(best?.candidate.key).toBe('client:cl-307')
    expect(best?.decision).toBe('AUTO')
    expect(best?.context).toBe('Client 307 · bob@example.com · (555) 010-0123 · Dallas')
  })

  it('searches every list whatever kind the AI said', () => {
    expect(probableMatches(name('Acme Trust LLC', 'person'), sources)[0]?.candidate.key).toBe('entity:c-acme')
    expect(probableMatches(name('Bob Smith', 'business'), sources)[0]?.candidate.key).toBe('client:cl-307')
  })

  it("tries the AI's other spellings", () => {
    expect(probableMatches(name('Zeke'), sources).map((match) => match.candidate.key)).not.toContain('client:cl-307')
    expect(probableMatches(name('Zeke', 'person', ['Bob Smith']), sources)[0]?.candidate.key).toBe('client:cl-307')
    // The fuzzy matcher knows common nicknames on its own.
    expect(probableMatches(name('Robert Smith'), sources)[0]?.candidate.key).toBe('client:cl-307')
  })

  it("a lead's person is offered as the lead", () => {
    const [best] = probableMatches(name('Dee Lane'), sources)
    expect(best?.candidate.key).toBe('lead:lead-dee')
    expect(best?.candidate.target).toEqual({ kind: 'lead', code: 'L012' })
  })

  it('a lead the contact list does not hold, and a staff user, by the name itself', () => {
    expect(probableMatches(name('Far Away'), sources)[0]).toMatchObject({ candidate: { key: 'lead:lead-far' }, decision: 'AUTO', score: 100 })
    expect(probableMatches(name('Pat Sample'), sources)[0]).toMatchObject({ candidate: { key: 'user:u-pat', target: { kind: 'user', code: 'u-pat' } }, decision: 'AUTO' })
    expect(probableMatches(name('Pat'), sources).find((match) => match.candidate.key === 'user:u-pat')?.decision).toBe('REVIEW')
  })

  it('a matter by its number', () => {
    const [best] = probableMatches(name('307.1', 'matter'), sources)
    expect(best).toMatchObject({ candidate: { key: 'matter:m-3071', label: '307.1', target: { kind: 'matter', code: 'm-3071', clientId: 'cl-307' } }, decision: 'AUTO' })
  })

  it("marks the entry's own client's people, and says so", () => {
    const sue = probableMatches(name('Sue Smith'), { ...sources, clientId: 'cl-307' })[0]
    expect(sue?.related).toBe(true)
    expect(sue?.context).toBe('Non-client I0050 · Related to Client 307')
    expect(probableMatches(name('Sue Smith'), sources)[0]?.related).toBe(false)
  })

  it('finds nothing for a name no list holds, and nothing for empty words', () => {
    expect(probableMatches(name('Zebulon Quartermaine'), sources)).toEqual([])
    expect(probableMatches(name('  '), sources)).toEqual([])
  })

  it('at most the limit, sure first', () => {
    const matches = probableMatches(name('Ann Lee'), sources, 3)
    expect(matches.length).toBeLessThanOrEqual(3)
    expect(matches[0]?.candidate.key).toBe('person:c-ann')
    expect(matches.every((match, index) => index === 0 || matches[index - 1]!.decision === 'AUTO' || match.decision === 'REVIEW')).toBe(true)
  })
})

describe('autoChipOffers (Approve auto chips)', () => {
  it('offers a name with exactly one sure match', () => {
    const offers = autoChipOffers([name('Bob Smith', 'person', [], 'p1'), name('Zebulon Quartermaine', 'person', [], 'p2')], sources)
    expect(offers.map((offer) => [offer.name.id, offer.match.candidate.key])).toEqual([['p1', 'client:cl-307']])
  })

  it('does not offer a name whose matches are only possible', () => {
    expect(autoChipOffers([name('Pat')], sources)).toEqual([])
  })

  it('does not offer a name with two sure matches (two people of the same name)', () => {
    const twins = [...CONTACTS, contact('c-bob2', 'Bob Smith', { icid: 'I0099' })]
    expect(autoChipOffers([name('Bob Smith')], { ...sources, contacts: twins })).toEqual([])
  })

  it('works with no contact list yet', () => {
    expect(autoChipOffers([name('Pat Sample')], { contacts: [], leads: [], users: USERS })).toMatchObject([{ match: { candidate: { key: 'user:u-pat' } } }])
  })
})

describe('contactContext', () => {
  it('a business, and a client joined by its own account', () => {
    expect(contactContext(CONTACTS[4]!, null)).toBe('Business E0012')
    expect(contactContext(CONTACTS[0]!, { clientNumber: '307' })).toBe('Client 307 · bob@example.com · (555) 010-0123 · Dallas')
  })
})
