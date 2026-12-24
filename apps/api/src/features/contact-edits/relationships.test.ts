// file: apps/api/src/features/contact-edits/relationships.test.ts
/**
 * Relationship types (docs/28, section 6), against the real schema with migration 183. Made-up people only.
 * Checks: the list in contracts and the `lookup` rows agree; both cards read a link correctly, for two people, a person
 * and a business, and two businesses; a save keeps a link's row; an older browser's id lists never change a type; and
 * the list that sorts the old untyped links.
 */

import type { DatabaseSync } from 'node:sqlite'
import {
  ADVISOR_OCCUPATIONS,
  ContactDetailData,
  entityRoleLookupId,
  ErrorEnvelope,
  occupationLookupId,
  RELATIONSHIP_TYPE_INFO,
  RELATIONSHIP_TYPES,
  relationshipFits,
  relationshipLookupId,
  UntypedLinksData,
} from '@krhomebase/contracts'
import { beforeEach, describe, expect, it } from 'vitest'
import { createApp } from '../../app.ts'
import { clearSessionCache } from '../../platform/sessionClient.ts'
import { clearPermissionCache } from '../permissions/rules.ts'
import { createTestD1, SIGNED_IN_HEADERS, signedInEnv } from '../../../test/fakes.ts'

const app = createApp()
const OLD = '2026-01-01T00:00:00.000Z'
let env: { db: D1Database; sqlite: DatabaseSync }

beforeEach(() => {
  env = createTestD1({ fullSchema: true })
  const run = (sql: string, ...values: Array<string | number | null>) => env.sqlite.prepare(sql).run(...values)
  // The rows that were there before migration 183.
  for (const id of ['spouse', 'former_spouse', 'parent', 'grandparent', 'child', 'grandchild', 'sibling', 'guardian', 'ward', 'emergency_contact', 'related_contact'])
    run("INSERT OR IGNORE INTO lookup (id, category, value, label) VALUES (?1, 'relationship_type', ?2, ?2)", `lk_relationship_${id}`, id)
  for (const id of ['principal', 'registered_agent', 'related_contact', 'trustee'])
    run("INSERT OR IGNORE INTO lookup (id, category, value, label) VALUES (?1, 'entity_contact_role', ?2, ?2)", `lk_entity_contact_role_${id}`, id)
  for (const [id, first] of [['ind-ann', 'Ann'], ['ind-jane', 'Jane'], ['ind-carl', 'Carl']])
    run("INSERT INTO individual (id, icid, first_name, last_name, created_at, updated_at) VALUES (?1, ?1, ?2, 'Example', ?3, ?3)", id!, first!, OLD)
  for (const [id, name] of [['ent-acme', 'Acme Test LLC'], ['ent-zed', 'Zed Test LLC']])
    run("INSERT INTO entity (id, ecid, legal_name, entity_subtype_legacy, entity_subtype, created_at, updated_at) VALUES (?1, ?1, ?2, 'llc', 'llc', ?3, ?3)", id!, name!, OLD)
  run("INSERT INTO role_set (id, role_key, label, is_system) VALUES ('rs', 'test_editor', 'Editor', 0)")
  run("INSERT INTO role_set_permission (id, role_set_id, permission_key, permission_label, permission_group, can_create, can_read, can_update) VALUES ('p1', 'rs', 'contacts', 'Contacts', 'People', 1, 1, 1)")
  run("INSERT INTO user (id, email, password_hash, role) VALUES ('user-editor', 'editor@example.com', 'x', 'staff')")
  run("INSERT INTO user_role_set (id, user_id, role_set_id) VALUES ('urs', 'user-editor', 'rs')")
  clearSessionCache()
  clearPermissionCache()
})

const send = (method: string, path: string, body?: unknown) => {
  clearSessionCache()
  return app.request(
    path,
    { method, headers: { ...SIGNED_IN_HEADERS, 'content-type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) },
    signedInEnv('staff', { krhomebase: env.db }, 'user-editor'),
  )
}
const person = (id: string, first: string, more: Record<string, unknown>) => send('PATCH', `/v1/contacts/${id}`, { kind: 'individual', firstName: first, lastName: 'Example', ...more })
const business = (id: string, name: string, more: Record<string, unknown>) => send('PATCH', `/v1/contacts/${id}`, { kind: 'entity', displayName: name, entitySubtype: 'llc', ...more })
const card = async (id: string) => {
  const res = await send('GET', `/v1/contacts/${id}`)
  const contact = ContactDetailData.parse(((await res.json()) as { data: unknown }).data).contacts[0]!
  return { people: contact.relatedContacts.map((one) => `${one.id}: ${one.relationship}`), businesses: (contact.relatedEntities ?? []).map((one) => `${one.id}: ${one.role}`) }
}
const code = async (res: Response) => ErrorEnvelope.parse(await res.json()).error.code
const rows = (sql: string) => env.sqlite.prepare(sql).all()

describe('the list of types and the lookup rows', () => {
  it('every type has its lookup row, and every opposite points back and fits the other end', () => {
    const ids = new Set((rows('SELECT id FROM lookup') as Array<{ id: string }>).map((row) => row.id))
    for (const type of RELATIONSHIP_TYPES) {
      const { opposite, fits } = RELATIONSHIP_TYPE_INFO[type]
      expect(RELATIONSHIP_TYPE_INFO[opposite].opposite).toBe(type)
      for (const ends of fits) expect(relationshipFits(opposite, ends.split('-').reverse().join('-') as typeof ends), `${type} ${ends}`).toBe(true)
      expect(ids.has(relationshipLookupId(type)), type).toBe(true)
      if (relationshipFits(type, 'entity-individual')) expect(ids.has(entityRoleLookupId(type)), `${type} role`).toBe(true)
    }
    for (const occupation of ADVISOR_OCCUPATIONS) expect(ids.has(occupationLookupId(occupation)), occupation).toBe(true)
  })
})

describe('both cards of a link', () => {
  it('two people: one choice labels both cards, and an advisor carries an occupation', async () => {
    const res = await person('ind-ann', 'Ann', {
      relatedLinks: [
        { kind: 'individual', contactId: 'ind-jane', type: 'parent' },
        { kind: 'individual', contactId: 'ind-carl', type: 'advisor', occupation: 'cpa' },
        { kind: 'individual', contactId: 'ind-carl', type: 'sibling' },
      ],
    })
    expect(res.status).toBe(200)
    expect((await card('ind-ann')).people.sort()).toEqual(['ind-carl: Advisor · CPA', 'ind-carl: Sibling', 'ind-jane: Parent'])
    expect((await card('ind-jane')).people).toEqual(['ind-ann: Child'])
    expect((await card('ind-carl')).people.sort()).toEqual(['ind-ann: Advises · CPA', 'ind-ann: Sibling'])
  })

  it('a person and a business, saved from either card', async () => {
    await person('ind-ann', 'Ann', { relatedLinks: [{ kind: 'entity', contactId: 'ent-acme', type: 'employer' }] })
    expect((await card('ind-ann')).businesses).toEqual(['ent-acme: Employer'])
    expect((await card('ent-acme')).people).toEqual(['ind-ann: Employee'])
    await business('ent-acme', 'Acme Test LLC', {
      relatedLinks: [
        { kind: 'individual', contactId: 'ind-ann', type: 'employee' },
        { kind: 'individual', contactId: 'ind-jane', type: 'advisor', occupation: 'other', occupationOther: 'Surveyor' },
      ],
    })
    expect((await card('ent-acme')).people.sort()).toEqual(['ind-ann: Employee', 'ind-jane: Advisor · Surveyor'])
    expect((await card('ind-jane')).businesses).toEqual(['ent-acme: Advises · Surveyor'])
    expect(rows('SELECT id FROM entity_contact')).toHaveLength(2)
  })

  it('two businesses', async () => {
    await business('ent-acme', 'Acme Test LLC', { relatedLinks: [{ kind: 'entity', contactId: 'ent-zed', type: 'subsidiary' }] })
    expect((await card('ent-acme')).businesses).toEqual(['ent-zed: Subsidiary'])
    expect((await card('ent-zed')).businesses).toEqual(['ent-acme: Parent company'])
    // The other card sees the change in the list's next update.
    const since = await send('GET', `/v1/contacts?mode=delta&since=${encodeURIComponent('2026-06-01T00:00:00.000Z')}`)
    expect(JSON.stringify(await since.json())).toContain('Zed Test LLC')
    await business('ent-zed', 'Zed Test LLC', { relatedLinks: [] })
    expect((await card('ent-acme')).businesses).toEqual([])
  })

  it('a new contact is saved with its links', async () => {
    const res = await send('POST', '/v1/contacts', { kind: 'individual', firstName: 'Dee', lastName: 'Worker', relatedLinks: [{ kind: 'entity', contactId: 'ent-acme', type: 'employer' }, { kind: 'individual', contactId: 'ind-ann', type: 'spouse' }] })
    expect(res.status).toBe(201)
    expect((await card('ent-acme')).people.map((one) => one.split(': ')[1])).toEqual(['Employee'])
    expect((await card('ind-ann')).people.map((one) => one.split(': ')[1])).toEqual(['Spouse'])
  })
})

describe('saving the list again', () => {
  const links = () => rows('SELECT id, a_to_b_relationship_lookup_id AS type, valid_to FROM individual_relationship') as Array<{ id: string; type: string; valid_to: string | null }>

  it('keeps the row when nothing changed, when the type changed, and when the link comes back', async () => {
    await person('ind-ann', 'Ann', { relatedLinks: [{ kind: 'individual', contactId: 'ind-jane', type: 'related_contact' }] })
    const first = links()[0]!.id
    const audits = () => rows("SELECT id FROM audit_log WHERE target_table = 'individual_relationship'").length
    const before = audits()
    await person('ind-ann', 'Ann', { relatedLinks: [{ kind: 'individual', contactId: 'ind-jane', type: 'related_contact' }] })
    expect(audits()).toBe(before)
    await person('ind-ann', 'Ann', { relatedLinks: [{ kind: 'individual', contactId: 'ind-jane', type: 'grandparent' }] })
    expect((await card('ind-jane')).people).toEqual(['ind-ann: Grandchild'])
    await person('ind-ann', 'Ann', { relatedLinks: [] })
    expect((await card('ind-jane')).people).toEqual([])
    await person('ind-jane', 'Jane', { relatedLinks: [{ kind: 'individual', contactId: 'ind-ann', type: 'grandchild' }] })
    expect((await card('ind-ann')).people).toEqual(['ind-jane: Grandparent'])
    expect(links()).toEqual([{ id: first, type: 'lk_relationship_grandparent', valid_to: null }])
  })

  it('a contact taken off this card only stays on the other', async () => {
    await person('ind-ann', 'Ann', { relatedLinks: [{ kind: 'individual', contactId: 'ind-jane', type: 'parent' }] })
    await person('ind-ann', 'Ann', { relatedLinks: [], relatedContactsRemovedHereOnly: ['ind-jane'] })
    expect((await card('ind-ann')).people).toEqual([])
    expect((await card('ind-jane')).people).toEqual(['ind-ann: Child'])
    await person('ind-ann', 'Ann', { relatedLinks: [{ kind: 'individual', contactId: 'ind-jane', type: 'parent' }] })
    expect((await card('ind-ann')).people).toEqual(['ind-jane: Parent'])
    expect(links()).toHaveLength(1)
  })

  it('the id lists of an older browser keep every type', async () => {
    await person('ind-ann', 'Ann', { relatedLinks: [{ kind: 'individual', contactId: 'ind-jane', type: 'parent' }, { kind: 'entity', contactId: 'ent-acme', type: 'employer' }] })
    await person('ind-ann', 'Ann', { relatedContactIds: ['ind-jane'], relatedEntityIds: ['ent-acme'] })
    await business('ent-acme', 'Acme Test LLC', { relatedContactIds: ['ind-ann'] })
    expect(await card('ind-ann')).toEqual({ people: ['ind-jane: Parent'], businesses: ['ent-acme: Employer'] })
  })

  it('leaves the roles set elsewhere alone', async () => {
    env.sqlite.prepare("INSERT INTO entity_contact (id, entity_id, individual_id, role_lookup_id, is_primary, created_at, updated_at) VALUES ('ec-t', 'ent-acme', 'ind-ann', 'lk_entity_contact_role_trustee', 0, ?1, ?1)").run(OLD)
    await person('ind-ann', 'Ann', { relatedLinks: [] })
    expect((await card('ind-ann')).businesses).toEqual(['ent-acme: Trustee'])
  })

  it('refuses a type that does not fit, and a contact that is not there', async () => {
    expect(await code(await person('ind-ann', 'Ann', { relatedLinks: [{ kind: 'entity', contactId: 'ent-acme', type: 'spouse' }] }))).toBe('VALIDATION_RELATIONSHIP_TYPE')
    expect(await code(await person('ind-ann', 'Ann', { relatedLinks: [{ kind: 'entity', contactId: 'ent-none', type: 'employer' }] }))).toBe('VALIDATION_RELATED_ENTITY_NOT_FOUND')
  })
})

describe('sorting the links saved only as Related contact', () => {
  it('lists them, sets a type from the first card, and drops them from the list', async () => {
    await person('ind-ann', 'Ann', { relatedLinks: [{ kind: 'individual', contactId: 'ind-jane', type: 'related_contact' }, { kind: 'individual', contactId: 'ind-carl', type: 'cousin' }, { kind: 'entity', contactId: 'ent-acme', type: 'related_contact' }] })
    await business('ent-acme', 'Acme Test LLC', { relatedLinks: [{ kind: 'individual', contactId: 'ind-ann', type: 'related_contact' }, { kind: 'entity', contactId: 'ent-zed', type: 'related_contact' }] })
    const list = async () => UntypedLinksData.parse(((await (await send('GET', '/v1/contact-links/untyped')).json()) as { data: unknown }).data).links
    const all = await list()
    expect(all.map((link) => [link.table, link.from.displayName, link.to.displayName])).toEqual([
      ['entity_contact', 'Acme Test LLC', 'Ann Example'],
      ['entity', 'Acme Test LLC', 'Zed Test LLC'],
      ['individual', 'Ann Example', 'Jane Example'],
    ])
    for (const [table, type] of [['entity_contact', 'employee'], ['entity', 'affiliate'], ['individual', 'parent']] as const) {
      const link = all.find((one) => one.table === table)!
      expect((await send('PATCH', `/v1/contact-links/${table}/${link.id}`, { type })).status).toBe(200)
    }
    expect(await list()).toEqual([])
    expect(await card('ind-ann')).toEqual({ people: expect.arrayContaining(['ind-jane: Parent', 'ind-carl: Cousin']), businesses: ['ent-acme: Employer'] })
    expect(await code(await send('PATCH', '/v1/contact-links/individual/none', { type: 'parent' }))).toBe('CONTACT_LINK_NOT_FOUND')
  })
})
