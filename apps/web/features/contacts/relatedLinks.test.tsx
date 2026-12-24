// file: apps/web/features/contacts/relatedLinks.test.tsx
/**
 * Relationship types on the contact card and in its editor (docs/28, section 6; web patch 723).
 *
 * Run: pnpm --dir apps/web exec vitest run features/contacts/relatedLinks.test.tsx
 */

import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import ContactEditRelationships from './components/ContactEditRelationships.client'
import ContactIdentityDetails from './components/ContactIdentityDetails.client'
import RelationshipTypePicker from './components/RelationshipTypePicker.client'
import { editableLinks, plainBusinesses, relatedGroups, relationshipChoices, sameLinks, withRelatedContact } from './relatedLinks'
import type { KRContactDraft, KRContactRecord } from './types'

const contact = (extra: Partial<KRContactRecord>): KRContactRecord =>
  ({ id: 'ind-ann', kind: 'individual', typeLabel: 'Person', displayName: 'Ann Example', addressLine1: '', addressLine2: '', city: '', state: '', postalCode: '', status: 'active', notes: null, isClient: false, clientId: null, clientNumber: null, clientStatus: null, relatedMatters: [], relatedContacts: [], ...extra }) as KRContactRecord

const ann = contact({
  relatedContacts: [
    { id: 'ind-jane', displayName: 'Jane Example', relationship: 'Parent', type: 'parent' },
    { id: 'ind-cal', displayName: 'Cal Counts', relationship: 'Advisor · CPA', type: 'advisor', occupation: 'cpa' },
    { id: 'ind-old', displayName: 'Old Link', relationship: 'Related contact', type: 'related_contact' },
  ],
  relatedEntities: [
    { id: 'ent-job', displayName: 'Job Test LLC', ecid: 'EC1', clientNumber: null, role: 'Employer', type: 'employer' },
    { id: 'ent-poc', displayName: 'Acme Test LLC', ecid: 'EC2', clientNumber: '077', role: 'Point of contact', type: null },
    { id: 'ent-old', displayName: 'Zed Holdings LLC', ecid: 'EC3', clientNumber: null, role: 'Related contact', type: 'related_contact' },
  ],
})

describe('the card', () => {
  it('groups people and typed businesses, leaving out the empty groups', () => {
    expect(relatedGroups(ann).map((group) => `${group.label}: ${group.lines.map((line) => line.displayName).join(', ')}`)).toEqual([
      'Family: Jane Example',
      'Employer: Job Test LLC',
      'Advisors: Cal Counts',
      'Other: Old Link',
    ])
    expect(plainBusinesses(ann).map((entity) => entity.displayName)).toEqual(['Acme Test LLC', 'Zed Holdings LLC'])
    const html = renderToStaticMarkup(<ContactIdentityDetails contact={ann} />)
    expect(html).toContain('data-kr-element="related-group-family"')
    expect(html).toContain('Advisor · CPA')
  })

  it("lists a business's linked businesses under Businesses and its roles under Other", () => {
    const acme = contact({
      id: 'ent-acme', kind: 'entity', displayName: 'Acme Test LLC',
      pointOfContact: { id: 'ind-ann', displayName: 'Ann Example' },
      relatedContacts: [{ id: 'ind-bob', displayName: 'Bob Example', relationship: 'Employee', type: 'employee' }],
      relatedEntities: [
        { id: 'ent-top', displayName: 'Top Test LLC', ecid: null, clientNumber: null, role: 'Parent company', type: 'parent_company' },
        { id: 'ent-any', displayName: 'Any Test LLC', ecid: null, clientNumber: null, role: 'Related contact', type: 'related_contact' },
      ],
    })
    expect(relatedGroups(acme).map((group) => `${group.label}: ${group.lines.map((line) => line.displayName).join(', ')}`)).toEqual(['Employees: Bob Example', 'Businesses: Top Test LLC, Any Test LLC', 'Other: Ann Example'])
    expect(plainBusinesses(acme)).toEqual([])
  })

  it('draws no heading when every link is a plain related contact', () => {
    const html = renderToStaticMarkup(<ContactIdentityDetails contact={contact({ relatedContacts: [{ id: 'x', displayName: 'X Example' }] })} />)
    expect(html).toContain('X Example')
    expect(html).not.toContain('related-group-')
  })
})

describe('the editor', () => {
  it('changes only the links it holds: a role set elsewhere is not sent', () => {
    expect(editableLinks(ann)).toEqual([
      { kind: 'individual', contactId: 'ind-jane', type: 'parent' },
      { kind: 'individual', contactId: 'ind-cal', type: 'advisor', occupation: 'cpa', occupationOther: null },
      { kind: 'individual', contactId: 'ind-old', type: 'related_contact' },
      { kind: 'entity', contactId: 'ent-job', type: 'employer' },
      { kind: 'entity', contactId: 'ent-old', type: 'related_contact' },
    ])
  })

  it('notices a changed type or occupation, and not a changed order', () => {
    const links = editableLinks(ann)
    expect(sameLinks(links, [...links].reverse())).toBe(true)
    expect(sameLinks(links, links.map((link) => (link.contactId === 'ind-old' ? { ...link, type: 'sibling' as const } : link)))).toBe(false)
    expect(sameLinks(links, links.map((link) => (link.occupation ? { ...link, occupation: 'therapist' as const } : link)))).toBe(false)
  })

  it('adds a contact once as a plain link, also beside a typed one', () => {
    const once = withRelatedContact([{ kind: 'individual', contactId: 'a', type: 'sibling' }], 'individual', 'a')
    expect(once).toHaveLength(2)
    expect(withRelatedContact(once, 'individual', 'a')).toHaveLength(2)
  })

  it('offers only the types that fit the two contacts', () => {
    const types = (ends: Parameters<typeof relationshipChoices>[0]) => relationshipChoices(ends).flatMap((group) => group.types)
    expect(types('individual-individual')).toContain('parent')
    expect(types('entity-entity')).toEqual(expect.arrayContaining(['parent_company', 'subsidiary', 'affiliate']))
    expect(types('entity-entity')).not.toContain('parent')
    expect(types('entity-individual')).toContain('employee')
  })

  it('asks the occupation of an advisor, and its name for Other', () => {
    const draw = (value: Parameters<typeof RelationshipTypePicker>[0]['value']) => renderToStaticMarkup(<RelationshipTypePicker ends="individual-individual" name="Cal" value={value} onChange={() => {}} />)
    expect(draw({ type: 'parent' })).not.toContain('relationship-occupation')
    expect(draw({ type: 'advisor' })).toContain('Therapist')
    expect(draw({ type: 'advisor', occupation: 'other', occupationOther: 'Farrier' })).toContain('value="Farrier"')
  })

  it('shows a role set elsewhere with no picker', () => {
    const html = renderToStaticMarkup(<ContactEditRelationships contact={ann} draft={{ relatedLinks: editableLinks(ann) } as KRContactDraft} onDraftChange={() => {}} />)
    expect(html).toContain('Relationships (6)')
    expect(html.match(/data-kr-element="relationship-row"/g)).toHaveLength(5)
    expect(html.match(/data-kr-element="relationship-row-fixed"/g)).toHaveLength(1)
  })
})
