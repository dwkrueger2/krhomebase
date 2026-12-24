// file: apps/api/src/features/contact-edits/links.ts
/**
 * A contact's related people and businesses with their types, as a replace set (docs/28, section 6; API patch 154).
 *
 * One rule for the three kinds of link: two people (`individual_relationship`), two businesses (`entity_relationship`),
 * and a person with a business (`entity_contact`). A `LinkStore` reads and writes each kind **in the words of the open
 * card**: a type says what the other contact is to this one, and the store saves what the other card then says.
 *
 * `linkStatements`, with the whole list sent:
 *   - the same contact with the same type is kept (only its occupation may change);
 *   - a contact whose type changed keeps its row, so the link's history stays in one place;
 *   - a new one brings back the earlier ended row of that contact, else gets a new row;
 *   - one left out is ended for both cards, or, when it is in `hideHere`, only taken off this card (FB-0023).
 * One contact may have several types (a sister who is also the CPA), each its own row.
 */

import {
  entityRoleLookupId,
  occupationLookupId,
  occupationOfLookup,
  RELATIONSHIP_TYPE_INFO,
  relationshipLookupId,
  relationshipTakesOccupation,
  relationshipTypeOfLookup,
  relationshipTypeOfRole,
  type RelatedLinkInput,
  type RelationshipType,
} from '@krhomebase/contracts'
import { RELATIONSHIP_SIDE_REMOVED_LOOKUP_ID } from '../contacts/rules.ts'
import type { ContactEditQueries, ContactKind, LinkOccupation } from './queries.ts'

export type LinkTable = 'individual_relationship' | 'entity_relationship' | 'entity_contact'

/** One saved link, seen from the open card. */
export interface SavedLink {
  id: string
  otherId: string
  /** Null when the link was taken off this card only. */
  type: RelationshipType | null
  /** True when it was taken off the other card only. */
  offOtherCard: boolean
  ended: boolean
  occupation: LinkOccupation
}

export interface LinkStore {
  table: LinkTable
  rows: SavedLink[]
  /** Makes a row current with this type. */
  save(row: SavedLink, type: RelationshipType, occupation: LinkOccupation): D1PreparedStatement
  insert(id: string, otherId: string, type: RelationshipType, occupation: LinkOccupation): D1PreparedStatement
  end(row: SavedLink): D1PreparedStatement
  /** Takes the link off this card only; left out where the kind of link has no such state. */
  hide?(row: SavedLink): D1PreparedStatement
}

export const occupationOf = (link: Pick<RelatedLinkInput, 'type' | 'occupation' | 'occupationOther'>): LinkOccupation => {
  if (!relationshipTakesOccupation(link.type) || !link.occupation) return { lookupId: null, other: null }
  return { lookupId: occupationLookupId(link.occupation), other: link.occupation === 'other' ? link.occupationOther?.trim() || null : null }
}

const REMOVED = RELATIONSHIP_SIDE_REMOVED_LOOKUP_ID
const opposite = (type: RelationshipType): RelationshipType => RELATIONSHIP_TYPE_INFO[type].opposite

/** Two contacts of one kind: a type for each direction. */
export async function pairStore(q: ContactEditQueries, kind: ContactKind, selfId: string, now: string): Promise<LinkStore> {
  const saved = await q.pairLinksOf(kind, selfId)
  const isA = new Map(saved.map((row) => [row.id, row.a_id === selfId]))
  // What the other card says, or "taken off that card" when it was.
  const sides = (row: SavedLink, own: string, type: RelationshipType | null) => {
    const other = row.offOtherCard ? REMOVED : type ? relationshipLookupId(opposite(type)) : null
    return isA.get(row.id) ? { a: own, b: other } : { a: other, b: own }
  }
  return {
    table: kind === 'individual' ? 'individual_relationship' : 'entity_relationship',
    rows: saved.map((row) => {
      const own = row.a_id === selfId ? row.a_type : row.b_type
      const other = row.a_id === selfId ? row.b_type : row.a_type
      return {
        id: row.id,
        otherId: row.a_id === selfId ? row.b_id : row.a_id,
        type: own === REMOVED ? null : (relationshipTypeOfLookup(own) ?? 'related_contact'),
        offOtherCard: other === REMOVED,
        ended: Boolean(row.valid_to),
        occupation: { lookupId: row.occupation_lookup_id, other: row.occupation_other },
      }
    }),
    save: (row, type, occupation) => {
      // A row brought back after it was ended is on both cards again.
      const { a, b } = sides(row.ended ? { ...row, offOtherCard: false } : row, relationshipLookupId(type), type)
      return q.savePairLink(kind, row.id, a, b, occupation, now)
    },
    insert: (id, otherId, type, occupation) => q.insertPairLink(kind, id, selfId, otherId, relationshipLookupId(type), relationshipLookupId(opposite(type)), occupation, now),
    end: (row) => q.endPairLink(kind, row.id, now),
    ...(kind === 'individual' ? { hide: (row: SavedLink) => q.setRelationshipSide(row.id, isA.get(row.id) ? 'a_to_b' : 'b_to_a', REMOVED, now) } : {}),
  }
}

/**
 * A person and a business: one role, the person's type as the business's card shows it. The roles set elsewhere (point
 * of contact, registered agent, executor, administrator, trustee) are left out, so no save here touches them.
 */
export async function roleStore(q: ContactEditQueries, selfKind: ContactKind, selfId: string, now: string): Promise<LinkStore> {
  const saved = selfKind === 'entity' ? await q.entityContactsOf(selfId) : await q.entityLinksOfPerson(selfId)
  const roleOf = (type: RelationshipType) => entityRoleLookupId(selfKind === 'entity' ? type : opposite(type))
  return {
    table: 'entity_contact',
    rows: saved.flatMap((row) => {
      const role = relationshipTypeOfRole(row.role_lookup_id)
      if (!role) return []
      return [
        {
          id: row.id,
          otherId: 'individual_id' in row ? row.individual_id : row.entity_id,
          type: selfKind === 'entity' ? role : opposite(role),
          offOtherCard: false,
          ended: Boolean(row.end_date),
          occupation: { lookupId: row.occupation_lookup_id, other: row.occupation_other },
        },
      ]
    }),
    save: (row, type, occupation) => q.saveRoleLink(row.id, roleOf(type), occupation, now),
    insert: (id, otherId, type, occupation) =>
      q.insertRoleLink(id, selfKind === 'entity' ? selfId : otherId, selfKind === 'entity' ? otherId : selfId, roleOf(type), occupation, now),
    end: (row) => q.endEntityContact(row.id, now),
  }
}

/** One change of a link, for its audit row. */
export interface LinkChange {
  action: 'CREATE' | 'UPDATE'
  id: string
  detail: Record<string, unknown>
  statement: D1PreparedStatement
}

/** What saving the whole list changes (see the file header). */
export function linkChanges(store: LinkStore, desired: readonly RelatedLinkInput[], hideHere: ReadonlySet<string>, newId: () => string): LinkChange[] {
  const changes: LinkChange[] = []
  const change = (action: LinkChange['action'], id: string, detail: Record<string, unknown>, statement: D1PreparedStatement) => changes.push({ action, id, detail, statement })
  const saveAs = (row: SavedLink, link: RelatedLinkInput) => {
    const occupation = occupationOf(link)
    change('UPDATE', row.id, { type: link.type, occupation: occupationOfLookup(occupation.lookupId), from: row.type, ...(row.ended ? { restored: true } : {}) }, store.save(row, link.type, occupation))
  }

  const seen = new Set<string>()
  let waiting = desired.filter((link) => {
    const key = `${link.contactId}:${link.type}`
    return seen.has(key) ? false : Boolean(seen.add(key))
  })
  let loose = store.rows.filter((row) => !row.ended)
  // The same contact with the same type.
  waiting = waiting.filter((link) => {
    const row = loose.find((candidate) => candidate.otherId === link.contactId && candidate.type === link.type)
    if (!row) return true
    loose = loose.filter((candidate) => candidate !== row)
    const occupation = occupationOf(link)
    if (occupation.lookupId !== row.occupation.lookupId || occupation.other !== row.occupation.other) saveAs(row, link)
    return false
  })
  // A changed type keeps its row; then an earlier ended row; then a new one.
  const ended = store.rows.filter((row) => row.ended)
  for (const link of waiting) {
    const row = loose.find((candidate) => candidate.otherId === link.contactId)
    if (row) {
      loose = loose.filter((candidate) => candidate !== row)
      saveAs(row, link)
      continue
    }
    const at = ended.findIndex((candidate) => candidate.otherId === link.contactId)
    if (at >= 0) {
      saveAs(ended.splice(at, 1)[0]!, link)
      continue
    }
    const id = newId()
    const occupation = occupationOf(link)
    change('CREATE', id, { type: link.type, occupation: occupationOfLookup(occupation.lookupId) }, store.insert(id, link.contactId, link.type, occupation))
  }
  const kept = new Set(desired.map((link) => link.contactId))
  for (const row of loose) {
    if (row.type === null) continue // already off this card only
    if (store.hide && hideHere.has(row.otherId) && !kept.has(row.otherId) && !row.offOtherCard) change('UPDATE', row.id, { removed: 'this card only' }, store.hide(row))
    else change('UPDATE', row.id, { ended: true, type: row.type }, store.end(row))
  }
  return changes
}
