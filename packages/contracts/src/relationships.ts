/**
 * How two contacts are related (docs/28_Relationships_Proposal_LeadStream_Plan.md, section 6; the requester, Dec 24,
 * 2026: "Related contacts can be of a certain type, family, employer, employee, advisor such as CPA, Therapist").
 *
 * **The one list of types.** The API reads it to save and label a link, the web to group the card and draw the type
 * picker. The `lookup` rows stay, because the link tables point at them; `relationships.test.ts` (API) holds the two
 * together. The category always follows from the type, so the two cannot disagree.
 *
 * A type says what the **other** contact is to the one whose card is open: on Ann's card, "Parent" beside Jane means
 * Jane is Ann's parent. `opposite` is what Jane's card then says about Ann, so one choice labels both cards.
 *
 * Where a link is kept:
 *   - two people: `individual_relationship`, a type for each direction (`lk_relationship_<type>`);
 *   - two businesses: `entity_relationship` (migration 183), the same way;
 *   - a person and a business: `entity_contact`, one role, which is the person's type as the business's card shows it
 *     (`lk_entity_contact_role_<type>`). The point of contact, registered agent, executor, administrator and trustee
 *     are roles there too, but they are not chosen here (`ENTITY_ONLY_ROLES`).
 */

import { z } from 'zod'

export const RELATIONSHIP_CATEGORIES = ['family', 'employer', 'employee', 'advisor', 'business', 'other'] as const
export type RelationshipCategory = (typeof RELATIONSHIP_CATEGORIES)[number]

/** The card's group headings, in the order they are drawn. */
export const RELATIONSHIP_CATEGORY_LABELS: Record<RelationshipCategory, string> = {
  family: 'Family',
  employer: 'Employer',
  employee: 'Employees',
  advisor: 'Advisors',
  business: 'Businesses',
  other: 'Other',
}

export const RELATIONSHIP_TYPES = [
  'spouse', 'domestic_partner', 'former_spouse', 'parent', 'child', 'stepparent', 'stepchild', 'grandparent', 'grandchild', 'sibling',
  'aunt_uncle', 'niece_nephew', 'cousin', 'parent_in_law', 'child_in_law', 'sibling_in_law', 'other_family',
  'employer', 'employee', 'advisor', 'advisee',
  'parent_company', 'subsidiary', 'affiliate',
  'guardian', 'ward', 'emergency_contact', 'related_contact',
] as const
export const RelationshipType = z.enum(RELATIONSHIP_TYPES).describe('What the other contact is to this one, for example `parent`: the other person is this person\'s parent.')
export type RelationshipType = z.infer<typeof RelationshipType>

/** The two ends of a link: the card that is open, then the contact listed on it. */
export type RelationshipEnds = 'individual-individual' | 'individual-entity' | 'entity-individual' | 'entity-entity'

export interface RelationshipTypeInfo {
  label: string
  category: RelationshipCategory
  /** What the other contact's card says about this one. */
  opposite: RelationshipType
  /** Which kinds of link may use it. */
  fits: readonly RelationshipEnds[]
}

const PEOPLE = ['individual-individual'] as const
const BUSINESSES = ['entity-entity'] as const
const ANY = ['individual-individual', 'individual-entity', 'entity-individual', 'entity-entity'] as const
const family = (label: string, opposite: RelationshipType): RelationshipTypeInfo => ({ label, category: 'family', opposite, fits: PEOPLE })

export const RELATIONSHIP_TYPE_INFO: Record<RelationshipType, RelationshipTypeInfo> = {
  spouse: family('Spouse', 'spouse'),
  domestic_partner: family('Domestic partner', 'domestic_partner'),
  former_spouse: family('Former spouse', 'former_spouse'),
  parent: family('Parent', 'child'),
  child: family('Child', 'parent'),
  stepparent: family('Stepparent', 'stepchild'),
  stepchild: family('Stepchild', 'stepparent'),
  grandparent: family('Grandparent', 'grandchild'),
  grandchild: family('Grandchild', 'grandparent'),
  sibling: family('Sibling', 'sibling'),
  aunt_uncle: family('Aunt or uncle', 'niece_nephew'),
  niece_nephew: family('Niece or nephew', 'aunt_uncle'),
  cousin: family('Cousin', 'cousin'),
  parent_in_law: family('Parent-in-law', 'child_in_law'),
  child_in_law: family('Child-in-law', 'parent_in_law'),
  sibling_in_law: family('Sibling-in-law', 'sibling_in_law'),
  other_family: family('Other family', 'other_family'),
  employer: { label: 'Employer', category: 'employer', opposite: 'employee', fits: ['individual-individual', 'individual-entity'] },
  employee: { label: 'Employee', category: 'employee', opposite: 'employer', fits: ['individual-individual', 'entity-individual'] },
  advisor: { label: 'Advisor', category: 'advisor', opposite: 'advisee', fits: ANY },
  advisee: { label: 'Advises', category: 'other', opposite: 'advisor', fits: ANY },
  parent_company: { label: 'Parent company', category: 'business', opposite: 'subsidiary', fits: BUSINESSES },
  subsidiary: { label: 'Subsidiary', category: 'business', opposite: 'parent_company', fits: BUSINESSES },
  affiliate: { label: 'Affiliate', category: 'business', opposite: 'affiliate', fits: BUSINESSES },
  guardian: { label: 'Guardian', category: 'other', opposite: 'ward', fits: PEOPLE },
  ward: { label: 'Ward', category: 'other', opposite: 'guardian', fits: PEOPLE },
  emergency_contact: { label: 'Emergency contact', category: 'other', opposite: 'emergency_contact', fits: PEOPLE },
  related_contact: { label: 'Related contact', category: 'other', opposite: 'related_contact', fits: ANY },
}

/** The types a link between these two kinds of contact may have, in the picker's order. */
export function relationshipTypesFor(ends: RelationshipEnds): RelationshipType[] {
  return RELATIONSHIP_TYPES.filter((type) => RELATIONSHIP_TYPE_INFO[type].fits.includes(ends))
}

export const relationshipFits = (type: RelationshipType, ends: RelationshipEnds): boolean => RELATIONSHIP_TYPE_INFO[type].fits.includes(ends)

/** The kinds of advisor. Kept on the link, because the same person may be one client's CPA and another's trustee. */
export const ADVISOR_OCCUPATIONS = [
  'cpa', 'bookkeeper', 'financial_advisor', 'insurance_agent', 'banker', 'attorney', 'real_estate_agent', 'therapist', 'doctor', 'caregiver', 'clergy', 'other',
] as const
export const AdvisorOccupation = z.enum(ADVISOR_OCCUPATIONS).describe('What kind of advisor; `other` goes with a typed name.')
export type AdvisorOccupation = z.infer<typeof AdvisorOccupation>

export const ADVISOR_OCCUPATION_LABELS: Record<AdvisorOccupation, string> = {
  cpa: 'CPA',
  bookkeeper: 'Bookkeeper',
  financial_advisor: 'Financial advisor',
  insurance_agent: 'Insurance agent',
  banker: 'Banker',
  attorney: 'Attorney',
  real_estate_agent: 'Real estate agent',
  therapist: 'Therapist',
  doctor: 'Doctor',
  caregiver: 'Caregiver',
  clergy: 'Clergy',
  other: 'Other',
}

/** Only an advisor link (from either side) carries an occupation. */
export const relationshipTakesOccupation = (type: RelationshipType): boolean => type === 'advisor' || type === 'advisee'

/** "CPA", or the typed name of an Other occupation; empty when none was given. */
export function occupationLabel(occupation: AdvisorOccupation | null | undefined, other: string | null | undefined): string {
  if (!occupation) return ''
  return occupation === 'other' ? other?.trim() || ADVISOR_OCCUPATION_LABELS.other : ADVISOR_OCCUPATION_LABELS[occupation]
}

/** The label a card shows: "Parent", "Advisor · CPA", "Advises · CPA". */
export function relationshipLabel(type: RelationshipType, occupation?: AdvisorOccupation | null, other?: string | null): string {
  const label = RELATIONSHIP_TYPE_INFO[type].label
  const work = relationshipTakesOccupation(type) ? occupationLabel(occupation, other) : ''
  return work ? `${label} · ${work}` : label
}

/** The roles of `entity_contact` that are set elsewhere (the business's editor and an account's People), with their labels. */
export const ENTITY_ONLY_ROLES = {
  principal: 'Point of contact',
  registered_agent: 'Registered agent',
  executor: 'Executor',
  administrator: 'Administrator',
  trustee: 'Trustee',
} as const

// See the lookup table as described in Schema 9.0: docs/Schema_9.0/table_lookup.html (section "How KR Homebase uses this table").
const RELATIONSHIP_PREFIX = 'lk_relationship_'
const ENTITY_ROLE_PREFIX = 'lk_entity_contact_role_'
const OCCUPATION_PREFIX = 'lk_advisor_occupation_'

const typeOf = (value: string): RelationshipType | null => ((RELATIONSHIP_TYPES as readonly string[]).includes(value) ? (value as RelationshipType) : null)

export const relationshipLookupId = (type: RelationshipType): string => `${RELATIONSHIP_PREFIX}${type}`
export const entityRoleLookupId = (type: RelationshipType): string => `${ENTITY_ROLE_PREFIX}${type}`
export const occupationLookupId = (occupation: AdvisorOccupation): string => `${OCCUPATION_PREFIX}${occupation}`

/** The type of a `lk_relationship_...` row; null for one this list does not know. */
export const relationshipTypeOfLookup = (id: string): RelationshipType | null => (id.startsWith(RELATIONSHIP_PREFIX) ? typeOf(id.slice(RELATIONSHIP_PREFIX.length)) : null)
/** The type of a `lk_entity_contact_role_...` row; null for the roles set elsewhere. */
export const relationshipTypeOfRole = (id: string): RelationshipType | null => (id.startsWith(ENTITY_ROLE_PREFIX) ? typeOf(id.slice(ENTITY_ROLE_PREFIX.length)) : null)
export function occupationOfLookup(id: string | null | undefined): AdvisorOccupation | null {
  const value = id?.startsWith(OCCUPATION_PREFIX) ? id.slice(OCCUPATION_PREFIX.length) : ''
  return (ADVISOR_OCCUPATIONS as readonly string[]).includes(value) ? (value as AdvisorOccupation) : null
}

/** One link as the contact editor saves it. */
export const RelatedLinkInput = z
  .object({
    kind: z.enum(['individual', 'entity']).describe('Whether the other contact is a person or a business.'),
    contactId: z.string().trim().min(1).max(200).describe('The other contact.'),
    type: RelationshipType,
    occupation: AdvisorOccupation.nullable().optional(),
    occupationOther: z.string().trim().max(80).nullable().optional().describe('The occupation typed for `other`.'),
  })
  .strict()
export type RelatedLinkInput = z.infer<typeof RelatedLinkInput>

/** The new fields a related person or business carries on a contact; optional so a browser can read an older API. */
export const relatedLinkFields = {
  type: RelationshipType.nullable().optional().describe('The relationship\'s type; null for a role this list does not hold (point of contact, executor and so on).'),
  occupation: AdvisorOccupation.nullable().optional(),
  occupationOther: z.string().nullable().optional().describe('The occupation typed for `other`.'),
}

/* ---------- The list of links not sorted yet ---------- */

/** One link still saved only as "Related contact". */
export const UntypedLink = z.object({
  id: z.string().describe('The link.'),
  table: z.enum(['individual', 'entity_contact', 'entity']).describe('Two people, a person and a business, or two businesses.'),
  from: z.object({ kind: z.enum(['individual', 'entity']), id: z.string(), displayName: z.string(), code: z.string().nullable() }).describe('The contact whose card the type is written from.'),
  to: z.object({ kind: z.enum(['individual', 'entity']), id: z.string(), displayName: z.string(), code: z.string().nullable() }).describe('The other contact: the type says what this one is to `from`.'),
})
export type UntypedLink = z.infer<typeof UntypedLink>

export const UntypedLinksData = z.object({ links: z.array(UntypedLink).describe('By name.') })
export type UntypedLinksData = z.infer<typeof UntypedLinksData>

export const LinkTypeParams = z.object({
  table: z.enum(['individual', 'entity_contact', 'entity']).describe('Which kind of link, as the list gives it.'),
  linkId: z.string().trim().min(1).max(200).describe('The link.'),
})
export type LinkTypeParams = z.infer<typeof LinkTypeParams>

export const LinkTypeBody = z
  .object({ type: RelationshipType, occupation: AdvisorOccupation.nullable().optional(), occupationOther: z.string().trim().max(80).nullable().optional().describe('The occupation typed for `other`.') })
  .strict()
export type LinkTypeBody = z.infer<typeof LinkTypeBody>

export const LinkTypeData = z.object({ id: z.string().describe('The link.'), label: z.string().describe('What the first contact\'s card now says.') })
export type LinkTypeData = z.infer<typeof LinkTypeData>
