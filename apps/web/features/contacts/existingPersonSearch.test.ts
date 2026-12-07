// file: apps/web/features/contacts/existingPersonSearch.test.ts
/**
 * The contact editor's Lead-mode search for a person already saved (web patch 679): name words, email, ICID, client
 * number and phone digits; clients included, businesses and inactive contacts left out; six at most. Made-up people.
 *
 * Run: pnpm --dir apps/web exec vitest run features/contacts/existingPersonSearch.test.ts
 */

import { describe, expect, it } from 'vitest'
import { findExistingPeople } from './existingPersonSearch'
import type { KRContactRecord } from './types'

const person = (id: string, displayName: string, extra: Partial<KRContactRecord> = {}): KRContactRecord =>
  ({ id, kind: 'individual', displayName, icid: null, email: null, phone: null, isClient: false, clientId: null, clientNumber: null, clientStatus: null, ...extra }) as KRContactRecord

const CONTACTS = [
  person('ind_1', 'Sarah Hasley Harold', { email: 'sarah@example.com', phone: '(555) 010-0101', icid: 'I0101' }),
  person('ind_2', 'Cal Client', { isClient: true, clientId: 'cl_2', clientNumber: '502' }),
  person('ind_3', 'Old Harold', { clientStatus: 'inactive' }),
  person('ent_1', 'Harold Holdings LLC', { kind: 'entity' }),
  person('ind_4', 'Harold Ames'),
]

describe('findExistingPeople', () => {
  it('finds people by every name word, a name starting with the words first', () => {
    expect(findExistingPeople(CONTACTS, 'harold').map((contact) => contact.id)).toEqual(['ind_4', 'ind_1'])
    expect(findExistingPeople(CONTACTS, 'sarah harold').map((contact) => contact.id)).toEqual(['ind_1'])
  })

  it('finds by email, ICID, client number and phone digits, clients included', () => {
    expect(findExistingPeople(CONTACTS, 'SARAH@example.com')[0]?.id).toBe('ind_1')
    expect(findExistingPeople(CONTACTS, 'i0101')[0]?.id).toBe('ind_1')
    expect(findExistingPeople(CONTACTS, '502')[0]?.id).toBe('ind_2')
    expect(findExistingPeople(CONTACTS, '010-0101')[0]?.id).toBe('ind_1')
  })

  it('leaves out businesses, inactive contacts and searches under two characters, and stops at the limit', () => {
    expect(findExistingPeople(CONTACTS, 'holdings')).toEqual([])
    expect(findExistingPeople(CONTACTS, 'old').map((contact) => contact.id)).not.toContain('ind_3')
    expect(findExistingPeople(CONTACTS, 'h')).toEqual([])
    const many = Array.from({ length: 10 }, (_, index) => person(`p${index}`, `Pat Same ${index}`))
    expect(findExistingPeople(many, 'pat')).toHaveLength(6)
  })
})
