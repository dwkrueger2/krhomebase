// file: apps/web/features/contacts/newContactForm.test.ts
/** The New contact form's rules (web patch 635). Made-up people only. */

import { ContactCreateBody, LeadCreateBody } from '@krhomebase/contracts'
import { describe, expect, it } from 'vitest'
import { buildContactFuzzyIndexes } from './contactSearchIndex'
import { newContactBody, newContactProblem, newLeadBody } from './newContactDraft'
import { duplicateReasonWords, findDuplicatesOf, findPossibleDuplicates, newContactDirty, newContactForm, pasteCount, withField, withPaste } from './newContactForm'
import type { KRContactRecord } from './types'

const contact = (over: Partial<KRContactRecord>) =>
  ({ kind: 'individual', typeLabel: 'Individual', firstName: null, middleName: null, lastName: null, preferredName: null, email: null, phone: null, addressLine1: '', addressLine2: '', city: '', state: '', postalCode: '', status: 'active', isClient: false, ...over }) as KRContactRecord

const CONTACTS = [
  contact({ id: 'ann', displayName: 'Ann Example', firstName: 'Ann', lastName: 'Example', email: 'ann@example.com', phone: '(555) 010-0000' }),
  contact({ id: 'jon', displayName: 'Jonathan Samplesmith', firstName: 'Jonathan', lastName: 'Samplesmith' }),
  contact({ id: 'acme', kind: 'entity', typeLabel: 'LLC', displayName: 'Acme Test LLC', isClient: true, clientStatus: 'inactive', phoneSecondary: '(555) 010-0009' }),
]
const INDEXES = buildContactFuzzyIndexes(CONTACTS)

describe('the form', () => {
  it('starts from what was typed after ++', () => {
    expect(newContactForm('john q smith').fields).toMatchObject({ firstName: 'John', middleName: 'Q', lastName: 'Smith' })
    expect(newContactForm('Cher').fields).toMatchObject({ firstName: 'Cher', lastName: '' })
    expect(newContactForm('Zed Holdings LLC')).toMatchObject({ type: 'business', fields: { legalName: 'Zed Holdings LLC', entitySubtype: 'llc' } })
    expect(newContactForm().type).toBe('person')
  })

  it('a paste fills fields and marks guesses, but never changes what the person typed or the type they chose', () => {
    const typed = withField(newContactForm('Dee New'), 'email', 'mine@example.com')
    const pasted = withPaste(typed, 'Dee Newton\ndee@example.com\n(555) 010-0001\n9 New Rd, Plano, TX 75001')
    expect(pasted.fields).toMatchObject({ email: 'mine@example.com', lastName: 'Newton', phone: '(555) 010-0001', city: 'Plano' })
    expect(pasted.guessed).toContain('city')
    expect(withField(pasted, 'city', 'Dallas').guessed).not.toContain('city')
    expect(withPaste(newContactForm(), 'Zed Holdings LLC').type).toBe('business')
    expect(withPaste({ ...newContactForm(), type: 'lead', typeChosen: true }, 'Zed Holdings LLC').type).toBe('lead')
  })

  it('counts only the fields on screen', () => {
    expect(pasteCount('Ann Example\nZed Holdings LLC', { type: 'person', clientKind: 'individual' })).toBe(2)
    expect(pasteCount('Zed Holdings LLC', { type: 'business', clientKind: 'entity' })).toBe(2)
  })

  it('sends notes, second phone and website; a lead keeps its notes in its inquiry words', () => {
    let form = newContactForm('Dee New')
    for (const [field, value] of [['phoneSecondary', '5550100002'], ['website', 'www.example.com/'], ['notes', ' No email found. ']] as const) form = withField(form, field, value)
    expect(newContactBody(form, [])).toMatchObject({ phoneSecondary: '(555) 010-0002', website: 'https://www.example.com', notes: 'No email found.' })
    const lead = newLeadBody(form, [])
    expect(LeadCreateBody.parse(lead)).toMatchObject({ inquirySummary: 'No email found.', person: { website: 'https://www.example.com' } })
    expect(lead.person).not.toHaveProperty('notes')
    expect(newContactProblem(withField(form, 'website', 'not a site'))).toMatch(/Website/)
    expect(newContactProblem(withField(form, 'phoneSecondary', '12'))).toMatch(/Phone 2/)
  })

  it('another dialog may show similar names from one name on', () => {
    const search = { kind: 'individual', firstName: 'Ann', middleName: '', lastName: '', legalName: '', email: '', phone: '' } as const
    expect(findDuplicatesOf({ ...search, phoneSecondary: '555 010 0000' }, CONTACTS, INDEXES).exact[0]).toMatchObject({ contact: { id: 'ann' }, reasons: ['phone'] })
    expect(findDuplicatesOf(search, CONTACTS, INDEXES).similar).toEqual([])
  })

  it('is dirty only while something differs', () => {
    const start = newContactForm('Dee New')
    expect(newContactDirty(start, start)).toBe(false)
    const changed = withField(start, 'city', 'Plano')
    expect(newContactDirty(changed, start)).toBe(true)
    expect(newContactDirty(withField(changed, 'city', ''), start)).toBe(false)
  })

  it('says what must be put right', () => {
    expect(newContactProblem(newContactForm('Cher'))).toBe('Last name is required.')
    const form = newContactForm('Dee New')
    expect(newContactProblem(form)).toBeNull()
    expect(newContactProblem(withField(form, 'email', 'nope'))).toContain('Email')
    expect(newContactProblem(withField(form, 'phone', '123'))).toContain('Phone')
    expect(newContactProblem(withField(form, 'state', 'ZZ'))).toContain('State')
  })

  it('makes bodies the API accepts', () => {
    const filled = withField(withField(newContactForm('Dee New'), 'state', 'texas'), 'phone', '5550100001')
    expect(ContactCreateBody.parse(newContactBody(filled, ['ann']))).toMatchObject({ kind: 'individual', state: 'TX', phone: '(555) 010-0001', createClient: false, duplicateCheck: { approvedContactIds: ['ann'] } })
    expect(LeadCreateBody.parse(newLeadBody(filled, []))).toMatchObject({ person: { firstName: 'Dee', state: 'TX', duplicateCheck: { approvedContactIds: [] } } })
    const client = { ...newContactForm('Zed Ranch Trust'), type: 'client' as const }
    expect(ContactCreateBody.parse(newContactBody(client, []))).toMatchObject({ kind: 'entity', legalName: 'Zed Ranch Trust', entitySubtype: 'trust', createClient: true })
  })
})

describe('findPossibleDuplicates', () => {
  it('finds the same email, phone or name among every contact, past clients too', () => {
    const form = withField(withField(newContactForm('ann example'), 'email', 'ANN@example.com'), 'phone', '555-010-0009')
    const { exact } = findPossibleDuplicates(form, CONTACTS, INDEXES)
    expect(exact.map((match) => [match.contact.id, match.reasons])).toEqual([['ann', ['email', 'name']], ['acme', ['phone']]])
    expect(exact.map((match) => duplicateReasonWords(match.reasons))).toEqual(['Same email and name', 'Same phone'])
  })

  it('shows similar names as choices only', () => {
    const { exact, similar } = findPossibleDuplicates(newContactForm('Jonathon Samplesmith'), CONTACTS, INDEXES)
    expect(exact).toEqual([])
    expect(similar.map((match) => match.contact.id)).toContain('jon')
  })

  it('finds nothing for an empty form', () => {
    expect(findPossibleDuplicates(newContactForm(), CONTACTS, INDEXES)).toEqual({ exact: [], similar: [] })
  })
})
