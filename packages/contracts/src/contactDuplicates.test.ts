// file: packages/contracts/src/contactDuplicates.test.ts
/** The shared duplicate rule: made-up contacts only. */

import { describe, expect, it } from 'vitest'
import { contactDuplicateReasons, contactEmailKey, contactNameKey, contactPhoneKey } from './contactDuplicates.ts'

describe('compared values', () => {
  it('reads emails, phones and names the same way however they are typed', () => {
    expect(contactEmailKey(' ANN@Example.com ')).toBe('ann@example.com')
    expect([contactPhoneKey('(555) 010-0000'), contactPhoneKey('+1 555.010.0000'), contactPhoneKey('555-010-0000 x12')]).toEqual(['5550100000', '5550100000', '5550100000'])
    expect(contactPhoneKey('010-0000')).toBe('')
    expect(contactNameKey('Acme, L.L.C.')).toBe(contactNameKey('ACME LLC'))
    expect(contactNameKey('Ruíz & Sons')).toBe(contactNameKey('ruiz and sons'))
  })
})

describe('contactDuplicateReasons', () => {
  const ann = { kind: 'individual' as const, firstName: 'Ann', lastName: 'Example', preferredName: 'Annie', emails: ['ann@example.com'], phones: ['(555) 010-0000'] }

  it('finds the same email, phone and name', () => {
    expect(contactDuplicateReasons(ann, { kind: 'individual', firstName: 'ann', lastName: 'EXAMPLE', emails: ['ANN@example.com'], phones: ['5550100000'] })).toEqual(['email', 'phone', 'name'])
  })

  it('compares email and phone with a business, but not a name', () => {
    expect(contactDuplicateReasons(ann, { kind: 'entity', legalName: 'Ann Example', phones: ['555-010-0000'] })).toEqual(['phone'])
  })

  it('does not match on a nickname, an empty value or a near name', () => {
    expect(contactDuplicateReasons(ann, { kind: 'individual', firstName: 'Anna', lastName: 'Other', preferredName: 'Annie', emails: [''], phones: [null] })).toEqual([])
    expect(contactDuplicateReasons({ kind: 'individual', emails: [''], phones: [''] }, { kind: 'individual', emails: [''], phones: [''] })).toEqual([])
    expect(contactDuplicateReasons(ann, { kind: 'individual', firstName: 'Anne', lastName: 'Example' })).toEqual([])
  })

  it('matches a full preferred name', () => {
    expect(contactDuplicateReasons(ann, { kind: 'individual', firstName: 'Q', lastName: 'R', preferredName: 'Ann Example' })).toEqual(['name'])
  })
})
