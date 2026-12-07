// file: apps/web/features/contacts/clientAccountDraft.test.ts
/**
 * The Account people dialog's rules (web patch 673): a person's account made a joint account (the Yeang case), an
 * estate with its Executor (the Yates case), and what the save sends. Made-up people only.
 */

import type { ClientAccountData } from '@krhomebase/contracts'
import { describe, expect, it } from 'vitest'
import { accountBody, accountDraftChanged, accountDraftOf, accountDraftProblems, jointName, pendingAccount, pendingMembersBody, startJoint, withMember, withPrimary } from './clientAccountDraft'

const PERSON_ACCOUNT: ClientAccountData = {
  id: 'cli_1',
  clientNumber: '501',
  clientType: 'individual',
  typeLabel: 'Person',
  displayName: 'Pat Sample',
  status: 'active',
  ownerKind: 'individual',
  ownerId: 'ind_pat',
  ownerName: 'Pat Sample',
  members: [],
  updatedAt: '2026-12-07 10:00:00',
}

const ESTATE_ACCOUNT: ClientAccountData = {
  ...PERSON_ACCOUNT,
  id: 'cli_2',
  clientNumber: '502',
  clientType: 'entity',
  typeLabel: 'Business, trust or estate',
  displayName: 'Estate of Lee Example, Deceased',
  ownerKind: 'entity',
  ownerId: 'ent_estate',
  ownerName: 'Estate of Lee Example, Deceased',
  members: [
    { id: 'cm_1', kind: 'individual', contactId: 'ind_exec', name: 'Sam Example', code: 'ABC1234', email: 'sam@example.com', dateOfDeath: null, role: 'executor', roleLabel: 'Executor', isPrimary: true, receivesBills: true, signsEngagement: true, startDate: '2026-12-07' },
  ],
}

const contact = (id: string, displayName: string, dateOfDeath: string | null = null) => ({ id, kind: 'individual' as const, displayName, icid: null, ecid: null, dateOfDeath })

describe('making a joint account', () => {
  it("puts the person first as Primary and suggests the couple's name", () => {
    const started = startJoint(PERSON_ACCOUNT, accountDraftOf(PERSON_ACCOUNT))
    const draft = withMember(started, contact('ind_kim', 'Kim Sample'), 'group')
    expect(draft.makeJoint).toBe(true)
    expect(draft.members.map((member) => [member.contactId, member.isPrimary, member.role])).toEqual([
      ['ind_pat', true, 'primary'],
      ['ind_kim', false, 'co_client'],
    ])
    expect(jointName(draft.members)).toBe('Pat Sample and Kim Sample')
    expect(accountDraftProblems(PERSON_ACCOUNT, draft)).toEqual([])
    const body = accountBody(PERSON_ACCOUNT, { ...draft, displayName: jointName(draft.members) })
    expect(body).toMatchObject({ makeJoint: true, displayName: 'Pat Sample and Kim Sample', expectedUpdatedAt: '2026-12-07 10:00:00' })
    expect(body.members).toEqual([
      { individualId: 'ind_pat', role: 'primary', isPrimary: true, receivesBills: true, signsEngagement: true },
      { individualId: 'ind_kim', role: 'co_client', isPrimary: false, receivesBills: false, signsEngagement: false },
    ])
  })

  it('names three people with commas, and keeps one Primary', () => {
    expect(jointName([{ name: 'A One' }, { name: 'B Two' }, { name: 'C Three' }])).toBe('A One, B Two and C Three')
    const draft = withPrimary(startJoint(PERSON_ACCOUNT, withMember(accountDraftOf(PERSON_ACCOUNT), contact('ind_kim', 'Kim Sample'), 'individual')), 'ind_kim')
    expect(draft.members.filter((member) => member.isPrimary).map((member) => member.contactId)).toEqual(['ind_kim'])
  })

  it('does nothing for an account that is not a person’s', () => {
    const draft = accountDraftOf(ESTATE_ACCOUNT)
    expect(startJoint(ESTATE_ACCOUNT, draft)).toBe(draft)
  })
})

describe('an estate and its people', () => {
  it('reads the Executor and sends no name or makeJoint when unchanged', () => {
    const draft = accountDraftOf(ESTATE_ACCOUNT)
    expect(accountDraftChanged(ESTATE_ACCOUNT, draft)).toBe(false)
    expect(accountDraftProblems(ESTATE_ACCOUNT, draft)).toEqual([])
    expect(accountBody(ESTATE_ACCOUNT, draft)).toEqual({ members: [{ individualId: 'ind_exec', role: 'executor', isPrimary: true, receivesBills: true, signsEngagement: true }], expectedUpdatedAt: '2026-12-07 10:00:00' })
  })

  it('adds a person as the one to reach, never twice', () => {
    const once = withMember(accountDraftOf(ESTATE_ACCOUNT), contact('ind_kim', 'Kim Sample'), 'entity')
    expect(once.members[1]).toMatchObject({ role: 'authorized_contact', isPrimary: false, receivesBills: false })
    expect(withMember(once, contact('ind_kim', 'Kim Sample'), 'entity')).toBe(once)
    expect(accountDraftChanged(ESTATE_ACCOUNT, once)).toBe(true)
  })

  it('refuses bills to a person who has died, and an empty name', () => {
    const added = withMember(accountDraftOf(ESTATE_ACCOUNT), contact('ind_gone', 'Lee Example', '2025-03-01'), 'entity')
    const billed = { ...added, displayName: ' ', members: added.members.map((member) => (member.contactId === 'ind_gone' ? { ...member, receivesBills: true } : member)) }
    expect(accountDraftProblems(ESTATE_ACCOUNT, billed)).toEqual(['Lee Example has died and cannot receive bills.', 'Give the account a name.'])
  })
})

describe('an account not saved yet (web patch 676)', () => {
  it('shows a new estate with no people, then the kept Executor as unchanged when opened again', () => {
    const empty = pendingAccount('entity', 'Estate of Lee Example, Deceased')
    expect(empty).toMatchObject({ id: '', clientType: 'entity', ownerId: null, displayName: 'Estate of Lee Example, Deceased', members: [], updatedAt: null })
    const draft = withMember(accountDraftOf(empty), contact('ind_exec', 'Sam Example'), 'entity')
    const kept = draft.members.map((member) => ({ ...member, role: 'executor' as const, receivesBills: true }))
    expect(accountDraftProblems(empty, { ...draft, members: kept })).toEqual([])
    const again = pendingAccount('entity', 'Estate of Lee Example, Deceased', kept)
    expect(accountDraftChanged(again, accountDraftOf(again))).toBe(false)
    expect(accountDraftOf(again).members[0]).toMatchObject({ contactId: 'ind_exec', role: 'executor', receivesBills: true })
  })

  it("saves the kept people with the new account's revision, and nothing when nobody was chosen", () => {
    const members = accountDraftOf(pendingAccount('entity', 'Estate', [])).members
    expect(pendingMembersBody({ updatedAt: '2026-12-07T10:00:00.000Z' }, members)).toBeNull()
    const kept = withMember(accountDraftOf(pendingAccount('entity', 'Estate')), contact('ind_exec', 'Sam Example'), 'entity').members
    expect(pendingMembersBody({ updatedAt: '2026-12-07T10:00:00.000Z' }, kept)).toEqual({
      members: [{ individualId: 'ind_exec', role: 'authorized_contact', isPrimary: false, receivesBills: false, signsEngagement: false }],
      expectedUpdatedAt: '2026-12-07T10:00:00.000Z',
    })
  })
})
