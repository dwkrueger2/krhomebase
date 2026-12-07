// file: packages/contracts/src/clientAccounts.test.ts
/**
 * Client account people (API patch 116, repository patch 137): the member-list rule shared by the API and the
 * Account people dialog, the role words, and the label a Send dialog shows for a member's address.
 */

import { describe, expect, it } from 'vitest'
import { billToHeading, billToJson } from './billTo.ts'
import { clientMemberRoleLabel, clientMembersProblems, ClientMemberInput } from './clientAccounts.ts'
import { recipientSuggestionLabel } from './workstream.ts'

const member = (id: string, isPrimary = false) => ({ individualId: id, isPrimary, receivesBills: true })

describe('clientMembersProblems', () => {
  it('takes a joint account with exactly one Primary', () => {
    expect(clientMembersProblems([member('a', true), member('b')], 'group')).toEqual([])
  })

  it('refuses a joint account with no Primary, two, or nobody', () => {
    expect(clientMembersProblems([member('a'), member('b')], 'group')).toEqual(['Mark exactly one person as Primary.'])
    expect(clientMembersProblems([member('a', true), member('b', true)], 'group')).toEqual(['Mark exactly one person as Primary.'])
    expect(clientMembersProblems([], 'group')).toEqual(['A joint account needs its people.'])
  })

  it('refuses a person listed twice', () => {
    expect(clientMembersProblems([member('a', true), member('a')], 'group')).toContain('A person is listed twice.')
  })

  it("keeps an estate's own contact out of its member list, and allows no Primary", () => {
    expect(clientMembersProblems([member('clint')], 'entity', 'ent_estate')).toEqual([])
    expect(clientMembersProblems([{ entityId: 'ent_estate', isPrimary: false, receivesBills: false }], 'entity', 'ent_estate')).toEqual(["The account's own contact is not listed as a member."])
  })
})

describe('ClientMemberInput', () => {
  it('needs a person or a business, not both', () => {
    const base = { role: 'executor', isPrimary: true, receivesBills: true, signsEngagement: true }
    expect(ClientMemberInput.safeParse({ ...base, individualId: 'ind_1' }).success).toBe(true)
    expect(ClientMemberInput.safeParse(base).success).toBe(false)
    expect(ClientMemberInput.safeParse({ ...base, individualId: 'ind_1', entityId: 'ent_1' }).success).toBe(false)
  })
})

describe('role words', () => {
  it('names the roles and falls back for an unknown one', () => {
    expect(clientMemberRoleLabel('executor')).toBe('Executor')
    expect(clientMemberRoleLabel('spouse')).toBe('Spouse')
  })

  it("adds a member's role to their suggested address, never the account's own", () => {
    expect(recipientSuggestionLabel({ label: 'Jennifer Yeang', role: 'Spouse' })).toBe('Jennifer Yeang (Spouse)')
    expect(recipientSuggestionLabel({ label: 'Brian Yeang', role: 'Account' })).toBe('Brian Yeang')
    expect(recipientSuggestionLabel({ label: 'Brian Yeang' })).toBe('Brian Yeang')
  })
})

describe('the Guarantor heading', () => {
  const payer = { name: 'Pat Payer', addressLines: [], email: null, contactKind: null, contactId: null }
  it('prints Guarantor only when chosen, and writes the label only then', () => {
    expect(billToHeading({ label: 'guarantor' })).toBe('Guarantor')
    expect(billToHeading(null)).toBe('Bill to')
    expect(billToHeading({ label: 'bill_to' })).toBe('Bill to')
    expect(billToJson(payer)).not.toContain('label')
    expect(billToJson({ ...payer, label: 'guarantor' })).toContain('"label":"guarantor"')
  })
})
