// file: apps/web/features/contacts/newContactDraft.test.ts
/** The one new-contact draft, check and body (web patch 667; docs/17 stage 2). Made-up people only. */

import { ContactCreateBody, LeadCreateBody } from '@krhomebase/contracts'
import { describe, expect, it } from 'vitest'
import { buildContactFuzzyIndexes } from './contactSearchIndex'
import { emailsProblem, emptyNewContactDraft, leadPersonOf, newContactCreateBody, newContactDraftProblem, newContactKind, newContactRecord, newContactTitle, newContactTypeForClientBox, newContactWarnings } from './newContactDraft'
import type { KRContactAddress, KRContactDraft, KRContactRecord } from './types'

const contact = (over: Partial<KRContactRecord>) =>
  ({ kind: 'individual', typeLabel: 'Individual', firstName: null, middleName: null, lastName: null, preferredName: null, email: null, phone: null, addressLine1: '', addressLine2: '', city: '', state: '', postalCode: '', status: 'active', isClient: false, ...over }) as KRContactRecord

const CONTACTS = [
  contact({ id: 'ann', displayName: 'Ann Example', firstName: 'Ann', lastName: 'Example', email: 'ann@example.com', phone: '(555) 010-0000' }),
  contact({ id: 'acme', kind: 'entity', typeLabel: 'LLC', displayName: 'Acme Test LLC' }),
]
const INDEXES = buildContactFuzzyIndexes(CONTACTS)

const draft = (over: Partial<KRContactDraft>): KRContactDraft => ({ ...emptyNewContactDraft(), ...over })
const address = (over: Partial<KRContactAddress>): KRContactAddress => ({ addressLine1: '', addressLine2: '', city: '', state: '', postalCode: '', ...over })

describe('the kind', () => {
  it('is a business for Business, or a Client who is a business', () => {
    expect(newContactKind('business', 'individual')).toBe('entity')
    expect(newContactKind('client', 'entity')).toBe('entity')
    expect(newContactKind('client', 'individual')).toBe('individual')
    expect(newContactKind('lead', 'entity')).toBe('individual')
    expect(newContactKind('person', 'individual')).toBe('individual')
  })
})

describe('the check', () => {
  it('names the first thing to put right', () => {
    expect(newContactDraftProblem(draft({}), 'individual')).toBe('First name is required.')
    expect(newContactDraftProblem(draft({ firstName: 'Dee' }), 'individual')).toBe('Last name is required.')
    expect(newContactDraftProblem(draft({}), 'entity')).toBe('Business name is required.')
    const dee = draft({ firstName: 'Dee', lastName: 'Newton' })
    expect(newContactDraftProblem(dee, 'individual')).toBeNull()
    expect(newContactDraftProblem({ ...dee, email: 'not an email' }, 'individual')).toMatch(/email/i)
    expect(newContactDraftProblem({ ...dee, fax: '12' }, 'individual')).toMatch(/^Fax:/)
    // Web patch 695 (B001): the second email is checked, and never the first again.
    expect(newContactDraftProblem({ ...dee, emailSecondary: 'not an email' }, 'individual')).toMatch(/^Second email:/)
    expect(newContactDraftProblem({ ...dee, email: 'dee@example.com', emailSecondary: 'DEE@example.com' }, 'individual')).toBe('Second email: the same as an email above it.')
    // Web patch 695 (B001: "we can add multiple emails"): Email 3 and on, the same checks, named by their place.
    expect(newContactDraftProblem({ ...dee, email: 'dee@example.com', emailSecondary: 'dee.2@example.com', otherEmails: [{ email: 'dee.3@example.com' }, { email: 'not an email' }] }, 'individual')).toMatch(/^Email 4:/)
    expect(newContactDraftProblem({ ...dee, email: 'dee@example.com', emailSecondary: 'dee.2@example.com', otherEmails: [{ email: 'Dee.2@example.com' }] }, 'individual')).toBe('Email 3: the same as an email above it.')
    expect(emailsProblem({ email: 'dee@example.com', emailSecondary: '', otherEmails: [{ email: '' }, { email: 'DEE@example.com' }] })).toEqual({ field: 'otherEmails', at: 1, message: 'Email 4: the same as an email above it.' })
    expect(newContactDraftProblem({ ...dee, email: 'dee@example.com', emailSecondary: 'dee.home@example.com' }, 'individual')).toBeNull()
    expect(newContactDraftProblem({ ...dee, state: 'Atlantis' }, 'individual')).toMatch(/U\.S\. state/)
    expect(newContactDraftProblem({ ...dee, otherAddresses: [address({ addressLine1: '1 Main', state: 'Nowhere' })] }, 'individual')).toMatch(/each address/)
  })
})

describe('the body', () => {
  it('carries every field of a person, empty fields left out', () => {
    const body = newContactCreateBody(draft({ firstName: ' Dee ', lastName: 'Newton', titlePrefix: 'Dr.', email: 'DEE@example.com', phone: '5550100001', phoneKind: 'cell', fax: '5550100002', website: 'example.com', state: 'Texas', dob: '1980-01-02', ssn: '123-45-6789', relatedLinks: [{ kind: 'individual', contactId: 'ann', type: 'parent' }], otherAddresses: [address({ addressLine1: '9 Side St', city: 'Plano', state: 'TX', addressType: 'mailing' }), address({ addressLine1: ' ' })], notes: 'Met at the fair.' }), { type: 'person', kind: 'individual' })
    expect(() => ContactCreateBody.parse(body)).not.toThrow()
    expect(body).toMatchObject({ kind: 'individual', firstName: 'Dee', titlePrefix: 'Dr.', email: 'dee@example.com', phone: '(555) 010-0001', phoneKind: 'cell', fax: '(555) 010-0002', state: 'TX', dob: '1980-01-02', relatedLinks: [{ kind: 'individual', contactId: 'ann', type: 'parent' }], notes: 'Met at the fair.', createClient: false })
    expect(body.otherAddresses).toEqual([{ addressLine1: '9 Side St', city: 'Plano', state: 'TX', addressType: 'mailing' }].map((address) => expect.objectContaining(address)))
    expect(body).not.toHaveProperty('duplicateCheck')
    expect(JSON.parse(JSON.stringify(body))).not.toHaveProperty('middleName')
    expect(JSON.parse(JSON.stringify(body))).not.toHaveProperty('emailSecondary')
    // Web patch 695 (B001): a second email is sent as the API saves it.
    expect(newContactCreateBody(draft({ firstName: 'Dee', lastName: 'Newton', email: 'dee@example.com', emailSecondary: ' Dee.Home@Example.com ' }), { type: 'person', kind: 'individual' })).toMatchObject({ emailSecondary: expect.stringMatching(/^dee\.home@example\.com$/i) })
    expect(JSON.parse(JSON.stringify(body))).not.toHaveProperty('otherEmails')
    // Web patch 695: the emails after the first two, empty ones left out.
    const many = newContactCreateBody(draft({ firstName: 'Dee', lastName: 'Newton', email: 'dee@example.com', emailSecondary: 'dee.2@example.com', otherEmails: [{ email: ' dee.3@example.com ' }, { email: '' }] }), { type: 'person', kind: 'individual' })
    expect(() => ContactCreateBody.parse(many)).not.toThrow()
    expect(many.otherEmails?.map((entry) => entry.email?.toLowerCase())).toEqual(['dee.3@example.com'])
  })

  it('makes a business with its compliance fields, and a client with its office', () => {
    const business = newContactCreateBody(draft({ displayName: 'Zed Holdings LLC', entitySubtype: 'llc', ein: '12-3456789', stateOfFormation: 'tx', pointOfContactId: 'ann' }), { type: 'business', kind: 'entity', approvedContactIds: [] })
    expect(() => ContactCreateBody.parse(business)).not.toThrow()
    expect(business).toMatchObject({ kind: 'entity', legalName: 'Zed Holdings LLC', entitySubtype: 'llc', ein: '12-3456789', stateOfFormation: 'TX', pointOfContactId: 'ann', createClient: false, duplicateCheck: { approvedContactIds: [] } })
    const client = newContactCreateBody(draft({ firstName: 'Dee', lastName: 'Newton', clientNumber: '777' }), { type: 'client', kind: 'individual', officeId: 'office-tx' })
    expect(client).toMatchObject({ createClient: true, clientNumber: '777', officeId: 'office-tx' })
    expect(newContactCreateBody(draft({ firstName: 'Dee', lastName: 'Newton', clientNumber: '777' }), { type: 'person', kind: 'individual', officeId: 'office-tx' })).not.toHaveProperty('officeId')
  })

  it('makes a lead in the same save; Create Lead and the New contact box keep the notes as the inquiry', () => {
    const lead = newContactCreateBody(draft({ firstName: 'Dee', lastName: 'Newton', notes: 'Wants a will.' }), { type: 'lead', kind: 'individual', lead: { source: 'manual' } })
    expect(lead).toMatchObject({ createClient: false, notes: 'Wants a will.', lead: { source: 'manual' } })
    expect(() => ContactCreateBody.parse(lead)).not.toThrow()
    const inquiry = newContactCreateBody(draft({ firstName: 'Dee', lastName: 'Newton', notes: 'Wants a will.' }), { type: 'lead', kind: 'individual', notesTo: 'lead' })
    expect(inquiry.notes).toBeUndefined()
    expect(inquiry.lead).toEqual({ inquirySummary: 'Wants a will.' })
  })

  it('gives POST /v1/leads the person from the same body', () => {
    const person = leadPersonOf(newContactCreateBody(draft({ firstName: 'Dee', lastName: 'Newton', preferredName: 'D', phone: '5550100001' }), { type: 'lead', kind: 'individual', approvedContactIds: ['ann'] }))
    expect(person).toEqual({ firstName: 'Dee', lastName: 'Newton', preferredName: 'D', phone: '(555) 010-0001', duplicateCheck: { approvedContactIds: ['ann'] } })
    expect(() => LeadCreateBody.parse({ person })).not.toThrow()
  })
})

describe('the address kind (web patch 670)', () => {
  it('shows and saves Home for a person and Office for a business when none is chosen', async () => {
    const { shownAddressType } = await import('./contactEditPaste')
    expect([shownAddressType('individual', ''), shownAddressType('entity', undefined), shownAddressType('entity', 'mailing')]).toEqual(['home', 'business', 'mailing'])
    const person = newContactCreateBody(draft({ firstName: 'Dee', lastName: 'Newton', addressLine1: '1 Main', otherAddresses: [address({ city: 'Plano' })] }), { type: 'person', kind: 'individual' })
    expect([person.addressType, person.otherAddresses?.[0]?.addressType]).toEqual(['home', 'home'])
    const business = newContactCreateBody(draft({ displayName: 'Zed LLC', city: 'Plano' }), { type: 'business', kind: 'entity' })
    expect(business.addressType).toBe('business')
    expect(newContactCreateBody(draft({ firstName: 'Dee', lastName: 'Newton' }), { type: 'person', kind: 'individual' }).addressType).toBeUndefined()
  })
})

describe('the quick box question (web patch 670, stage 5)', () => {
  it('asks about the matches and tells the API every contact shown', async () => {
    const { quickBoxName, quickBoxQuestion } = await import('./newContactDraft')
    const { newContactForm } = await import('./newContactForm')
    const ann = { contact: CONTACTS[0]!, reasons: ['email' as const] }
    const acme = { contact: CONTACTS[1]!, reasons: [] }
    const { warnings, seen } = quickBoxQuestion([ann], [acme])
    expect(warnings.map((warning) => warning.contact.id)).toContain('ann')
    expect(seen.map((match) => match.contact.id)[0]).toBe('ann')
    expect(quickBoxQuestion([], []).warnings).toEqual([])
    expect(quickBoxName(newContactForm('dee q newton'))).toBe('Dee Q Newton')
    expect(quickBoxName(newContactForm())).toBe('without a name')
  })
})

describe('the duplicate question', () => {
  it('asks about the same email first, and a contact the API named', () => {
    const { warnings } = newContactWarnings(draft({ firstName: 'Dee', lastName: 'Newton', email: 'ann@example.com' }), 'individual', CONTACTS, INDEXES)
    expect(warnings.map((warning) => [warning.contact.id, warning.strong])).toEqual([['ann', true]])
    const named = newContactWarnings(draft({ firstName: 'Dee', lastName: 'Newton' }), 'individual', CONTACTS, INDEXES, [{ contact: CONTACTS[1]!, reasons: ['name'] }])
    expect(named.warnings.map((warning) => warning.contact.id)).toEqual(['acme'])
  })

  // Web patch 695 (B001): a second email is checked against every saved first and second email.
  it('asks about a contact whose first or second email is the new second email', () => {
    const withSecond = [...CONTACTS, contact({ id: 'bea', displayName: 'Bea Other', firstName: 'Bea', lastName: 'Other', email: 'bea@example.com', emailSecondary: 'bea.home@example.com' })]
    const indexes = buildContactFuzzyIndexes(withSecond)
    expect(newContactWarnings(draft({ firstName: 'Dee', lastName: 'Newton', emailSecondary: 'ANN@example.com' }), 'individual', withSecond, indexes).warnings.map((warning) => warning.contact.id)).toEqual(['ann'])
    expect(newContactWarnings(draft({ firstName: 'Dee', lastName: 'Newton', email: 'bea.home@example.com' }), 'individual', withSecond, indexes).warnings.map((warning) => warning.contact.id)).toEqual(['bea'])
  })

  // Web patch 695: Email 3 and on, on either side.
  it('asks about a contact that holds one of the new emails after its first two, or the other way round', () => {
    const withMore = [...CONTACTS, contact({ id: 'cy', displayName: 'Cy Other', firstName: 'Cy', lastName: 'Other', email: 'cy@example.com', otherEmails: [{ id: 'm1', email: 'cy.3@example.com' }] })]
    const indexes = buildContactFuzzyIndexes(withMore)
    expect(newContactWarnings(draft({ firstName: 'Dee', lastName: 'Newton', email: 'CY.3@example.com' }), 'individual', withMore, indexes).warnings.map((warning) => warning.contact.id)).toEqual(['cy'])
    expect(newContactWarnings(draft({ firstName: 'Dee', lastName: 'Newton', otherEmails: [{ email: 'ann@example.com' }] }), 'individual', withMore, indexes).warnings.map((warning) => warning.contact.id)).toEqual(['ann'])
  })

  it('asks nothing about someone new', () => {
    expect(newContactWarnings(draft({ firstName: 'Dee', lastName: 'Newton' }), 'individual', CONTACTS, INDEXES).warnings).toEqual([])
  })
})

describe('the editor in create mode', () => {
  it('names the type in the header', () => {
    expect(newContactTitle('person', 'individual', draft({}))).toBe('New Non-Client')
    expect(newContactTitle('lead', 'individual', draft({}))).toBe('New Lead')
    expect(newContactTitle('client', 'individual', draft({}))).toBe('New Client')
    expect(newContactTitle('business', 'entity', draft({ entitySubtype: 'llc' }))).toMatch(/^New Entity - /)
    expect(newContactTitle('client', 'entity', draft({ entitySubtype: 'llc' }))).toMatch(/\(Client\)$/)
  })

  it('follows the Is Client box', () => {
    expect(newContactTypeForClientBox('person', 'individual', true)).toBe('client')
    expect(newContactTypeForClientBox('client', 'individual', false)).toBe('person')
    expect(newContactTypeForClientBox('client', 'entity', false)).toBe('business')
    expect(newContactTypeForClientBox('lead', 'individual', false)).toBe('lead')
  })

  it('draws a record with nothing saved', () => {
    expect(newContactRecord('entity')).toMatchObject({ id: '', kind: 'entity', detailsLoaded: true, isClient: false, relatedContacts: [] })
  })
})
