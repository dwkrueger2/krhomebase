// file: apps/web/features/contacts/relatedLinks.ts
/**
 * A contact's relationships on the screens (docs/28, section 6; web patch 723; the requester, Dec 24, 2026: "Related
 * contacts can be of a certain type, family, employer, employee, advisor such as CPA, Therapist"). Pure functions; the
 * types, their groups and their opposites are the contracts' (`relationships.ts`).
 *
 *  - `relatedGroups`: the contact card's Related Contacts box, under Family, Employer, Employees, Advisors, Businesses
 *    and Other. People and typed businesses share the groups.
 *  - `plainBusinesses`: what stays in a person's Related Entities box: a business linked with no type yet, or one where
 *    the person holds a role set elsewhere (point of contact, registered agent, executor and so on).
 *  - `editableLinks`: the links the contact editor changes, as it saves them (`relatedLinks`).
 */

import { RELATIONSHIP_CATEGORIES, RELATIONSHIP_CATEGORY_LABELS, RELATIONSHIP_TYPE_INFO, relationshipTakesOccupation, relationshipTypesFor, type RelatedLinkInput, type RelationshipCategory, type RelationshipEnds, type RelationshipType } from '@krhomebase/contracts'
import type { KRContactKind, KRContactRecord, KRRelatedContact, KRRelatedEntity } from './types'

/** One line of the card's groups. */
export interface RelatedLine extends KRRelatedContact {
  kind: KRContactKind
  /** What the line says after the name: "Parent", "Advisor · CPA", "Point of contact". */
  relationship: string
  /** A business's client number (people find theirs in the data store). */
  clientNumber?: string | null
}

export interface RelatedGroup {
  category: RelationshipCategory
  label: string
  lines: RelatedLine[]
}

/** The picker's ends for a link from this kind of contact to that one. */
export const relationshipEnds = (from: KRContactKind, to: KRContactKind): RelationshipEnds => `${from}-${to}`

/**
 * The people of the Related Contacts box: a person's related contacts; for a business, its point of contact and
 * registered agent (with those roles) and then its related contacts. One line per person and role.
 */
export function relatedPeopleOf(contact: Pick<KRContactRecord, 'kind' | 'relatedContacts' | 'pointOfContact' | 'registeredAgent'>): KRRelatedContact[] {
  if (contact.kind !== 'entity') return contact.relatedContacts
  const people = [
    ...(contact.pointOfContact ? [{ ...contact.pointOfContact, relationship: 'Point of contact' }] : []),
    ...(contact.registeredAgent ? [{ ...contact.registeredAgent, relationship: 'Registered agent' }] : []),
    ...contact.relatedContacts,
  ]
  return people.filter((person, index) => people.findIndex((other) => other.id === person.id && other.relationship === person.relationship) === index)
}

const isPlain = (entity: Pick<KRRelatedEntity, 'type'>): boolean => !entity.type || entity.type === 'related_contact'

/** A person's Related Entities box (see the file comment); a business has none, its businesses are in the groups. */
export function plainBusinesses(contact: Pick<KRContactRecord, 'kind' | 'relatedEntities'>): KRRelatedEntity[] {
  return contact.kind === 'individual' ? (contact.relatedEntities ?? []).filter(isPlain) : []
}

/** The card's groups in their order; empty groups are left out. */
export function relatedGroups(contact: Pick<KRContactRecord, 'kind' | 'relatedContacts' | 'relatedEntities' | 'pointOfContact' | 'registeredAgent'>): RelatedGroup[] {
  const businesses = (contact.relatedEntities ?? []).filter((entity) => contact.kind === 'entity' || !isPlain(entity))
  const lines: RelatedLine[] = [
    ...relatedPeopleOf(contact).map((person) => ({ ...person, kind: 'individual' as const, relationship: person.relationship || 'Related contact' })),
    ...businesses.map((entity) => ({ ...entity, icid: entity.ecid, kind: 'entity' as const, relationship: entity.role })),
  ]
  const categoryOf = (line: RelatedLine): RelationshipCategory => {
    const category = line.type ? RELATIONSHIP_TYPE_INFO[line.type].category : 'other'
    return category === 'other' && line.kind === 'entity' ? 'business' : category
  }
  return RELATIONSHIP_CATEGORIES.map((category) => ({ category, label: RELATIONSHIP_CATEGORY_LABELS[category], lines: lines.filter((line) => categoryOf(line) === category) })).filter((group) => group.lines.length)
}

const inputOf = (kind: KRContactKind, link: Pick<KRRelatedContact, 'id' | 'type' | 'occupation' | 'occupationOther'>, type: RelationshipType): RelatedLinkInput => ({
  kind,
  contactId: link.id,
  type,
  ...(relationshipTakesOccupation(type) ? { occupation: link.occupation ?? null, occupationOther: link.occupationOther ?? null } : {}),
})

/** The links the editor changes. A role set elsewhere has no type and is never sent, so a save cannot touch it. */
export function editableLinks(contact: Pick<KRContactRecord, 'relatedContacts' | 'relatedEntities'>): RelatedLinkInput[] {
  return [
    // A person's row from an older browser copy has no type; it is a plain related contact.
    ...contact.relatedContacts.flatMap((person) => (person.type === null ? [] : [inputOf('individual', person, person.type ?? 'related_contact')])),
    ...(contact.relatedEntities ?? []).flatMap((entity) => (entity.type ? [inputOf('entity', entity, entity.type)] : [])),
  ]
}

/** True when two lists hold the same links with the same types and occupations, in any order. */
export function sameLinks(left: readonly RelatedLinkInput[] | undefined, right: readonly RelatedLinkInput[] | undefined): boolean {
  const key = (links: readonly RelatedLinkInput[] | undefined) => (links ?? []).map((link) => [link.kind, link.contactId, link.type, link.occupation ?? '', link.occupationOther ?? ''].join('|')).sort().join('\n')
  return key(left) === key(right)
}

/** Adds a contact as a plain Related contact, unless it is already listed so. */
export function withRelatedContact(links: readonly RelatedLinkInput[] | undefined, kind: KRContactKind, contactId: string): RelatedLinkInput[] {
  const list = links ?? []
  return list.some((link) => link.contactId === contactId && link.type === 'related_contact') ? [...list] : [...list, { kind, contactId, type: 'related_contact' }]
}

/** The picker's choices for one kind of link, under their group headings. */
export function relationshipChoices(ends: RelationshipEnds): Array<{ label: string; types: RelationshipType[] }> {
  const types = relationshipTypesFor(ends)
  return RELATIONSHIP_CATEGORIES.map((category) => ({ label: RELATIONSHIP_CATEGORY_LABELS[category], types: types.filter((type) => RELATIONSHIP_TYPE_INFO[type].category === category) })).filter((group) => group.types.length)
}
