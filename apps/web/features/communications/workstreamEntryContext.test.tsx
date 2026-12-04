// file: apps/web/features/communications/workstreamEntryContext.test.tsx
/**
 * Entry Context (web patch 601): the groups built from the chosen client and the note's chips, the formatted rows and
 * what Insert puts in, and the panel's first draw. Made-up names only.
 *
 * Run: pnpm --dir apps/web exec vitest run features/communications/workstreamEntryContext.test.tsx
 */
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { KRContactRecord } from '@/features/contacts/types'
import CommunicationAttributionPanel from './components/CommunicationAttributionPanel.client'
import { entryContextPhone, entryContextPlace, workstreamEntryContext, workstreamNoteChipKey, workstreamNoteChips } from './workstreamEntryContext'

const contact = (extra: Partial<KRContactRecord> & Pick<KRContactRecord, 'id' | 'displayName'>): KRContactRecord => ({
  kind: 'individual', typeLabel: 'Individual', titlePrefix: null, firstName: null, middleName: null, lastName: null, suffix: null,
  preferredName: null, dob: null, ssn: null, ssnLast4: null, isMinor: false, isAttorney: false, email: null, phone: null, addressLine1: '',
  addressLine2: '', city: '', state: '', postalCode: '', status: 'active', notes: null, isClient: false, clientId: null, clientNumber: null,
  clientStatus: null, createdAt: '2026-11-01T00:00:00.000Z', updatedAt: null, relatedMatters: [], relatedContacts: [], ...extra,
})

const CONTACTS: KRContactRecord[] = [
  contact({
    id: 'ent-90', kind: 'entity', typeLabel: 'Business', displayName: 'Best Example LLC', ecid: 'E0090', isClient: true, clientId: 'cl-90',
    clientNumber: '090', phone: '9725550100', email: 'Office@BestExample.test', addressLine1: '1 Main St', city: 'Plano', state: 'TX', postalCode: '75074',
    pointOfContact: { id: 'ind-ann', displayName: 'Ann Example', icid: 'I0007' },
    relatedMatters: [{ id: 'm-90-1', matterNumber: '090.1', title: 'Formation', role: 'Client', status: 'open' }],
  }),
  contact({ id: 'ind-ann', displayName: 'Ann Example', icid: 'I0007', phone: '1-469-555-0101', email: 'ann@example.test' }),
  contact({
    id: 'ind-bob', displayName: 'Bob Sample', icid: 'I0008', phone: '214 555 0199',
    relatedEntities: [{ id: 'ent-sm', displayName: 'Sample Holdings', ecid: 'E0100', clientNumber: null, role: 'Related contact' }],
  }),
  contact({ id: 'ent-sm', kind: 'entity', typeLabel: 'Business', displayName: 'Sample Holdings', ecid: 'E0100' }),
]

const chip = (kind: string, code: string, client?: string) => `<span data-ws-tag="${kind}" data-ws-code="${code}"${client ? ` data-ws-client="${client}"` : ''} role="link" tabindex="0" title="t">x</span>`

describe('Entry Context groups (web patch 601)', () => {
  it('reads the chips in a note, and keys them so typing alone changes nothing', () => {
    const html = `Called ${chip('matter', 'm-90-1', 'cl-90')} about ${chip('contact', 'I0008')}.`
    expect(workstreamNoteChips(html)).toEqual([{ kind: 'matter', code: 'm-90-1', clientId: 'cl-90' }, { kind: 'contact', code: 'I0008', clientId: null }])
    expect(workstreamNoteChipKey(html)).toBe(workstreamNoteChipKey(`${html} and more words`))
    expect(workstreamNoteChips('plain words')).toEqual([])
  })

  it('lists a tagged matter\'s client, the matter, the business and its point of contact, then a tagged non-client', () => {
    const groups = workstreamEntryContext({ contacts: CONTACTS, html: `${chip('matter', 'm-90-1', 'cl-90')} ${chip('contact', 'I0008')}` })
    expect(groups.map((group) => group.heading)).toEqual(['Best Example LLC', 'Bob Sample'])
    const [client, tagged] = groups
    expect(client!.codeLabel).toBe('Client 090')
    expect(client!.matters.map((matter) => matter.number)).toEqual(['090.1'])
    expect(client!.people.map((person) => `${person.name.text} · ${person.meta}`)).toEqual(['Best Example LLC · Client business', 'Ann Example · Point of contact'])
    expect(tagged!.people.map((person) => person.name.text)).toEqual(['Bob Sample', 'Sample Holdings'])
  })

  it('formats what Insert puts in: a name chip, a phone, a lower-case mailto link, a one-line address', () => {
    const [client] = workstreamEntryContext({ contacts: CONTACTS, clientId: 'cl-90' })
    const business = client!.people[0]!
    expect(business.name.insert).toMatchObject({ kind: 'chip', candidate: { kind: 'entity', label: 'Best Example LLC', target: { kind: 'contact', code: 'E0090' } } })
    expect(business.fields.map((field) => `${field.label}: ${field.text}`)).toEqual(['Phone: (972) 555-0100', 'Email: office@bestexample.test', 'Address: 1 Main St, Plano, TX, 75074'])
    expect(business.fields[1]!.insert).toEqual({ kind: 'link', text: 'office@bestexample.test', href: 'mailto:office@bestexample.test' })
    expect(client!.insert).toMatchObject({ kind: 'chip', candidate: { kind: 'client', label: '090 Best Example LLC', target: { kind: 'client', code: '090' } } })
    expect(entryContextPhone('1-469-555-0101')).toBe('+1 (469) 555-0101')
    expect(entryContextPhone('ext 12')).toBe('ext 12')
  })

  it('finds the line a pressed contact or client chip opens (web patch 638)', () => {
    const groups = workstreamEntryContext({ contacts: CONTACTS, html: `${chip('client', '090')} ${chip('contact', 'I0008')}` })
    const business = groups[0]!.people[0]!.key
    expect(entryContextPlace(groups, { kind: 'client', code: '090' })).toBe(business)
    expect(entryContextPlace(groups, { kind: 'contact', code: 'E0090' })).toBe(business)
    expect(entryContextPlace(groups, { kind: 'contact', code: 'I0007' })).toBe(groups[0]!.people[1]!.key)
    expect(entryContextPlace(groups, { kind: 'contact', code: 'I9999' })).toBeNull()
    expect(entryContextPlace(groups, { kind: 'matter', code: 'm-90-1', clientId: 'cl-90' })).toBeNull()
  })

  it('lists nothing with no client chosen and nothing tagged', () => {
    expect(workstreamEntryContext({ contacts: CONTACTS, html: 'Just words' })).toEqual([])
  })
})

describe('Entry Context panel', () => {
  it('asks for a client or a tag when there is no context', () => {
    const html = renderToStaticMarkup(<CommunicationAttributionPanel contacts={CONTACTS} />)
    expect(html).toContain('data-kr-id="communication-attribution-panel"')
    expect(html).toContain('data-kr-element="entry-context-empty"')
  })

  it('draws the client as a code link and each row with Copy and Insert', () => {
    const html = renderToStaticMarkup(<CommunicationAttributionPanel clientId="cl-90" contacts={CONTACTS} matterId="m-90-1" />)
    expect(html).toContain('data-kr-element="code-link"')
    expect(html).toContain('Client 090')
    expect(html).toContain('090.1')
    // One line for each contact; its details are drawn when it opens (web patch 638).
    expect(html).toContain('Best Example LLC')
    expect(html.match(/data-kr-element="entry-context-person"/g)).toHaveLength(2)
    expect(html).not.toContain('(972) 555-0100')
    expect(html).toContain('data-kr-action="entry-context-insert"')
    expect(html).toContain('data-kr-action="entry-context-copy"')
    // FB-0030: the client's and matter's codes open their WorkStream in a new tab, not the record panel.
    expect(html).toMatch(/<a [^>]*data-kr-code-kind="client"[^>]*href="\/\?section=contacts&amp;go=client&amp;goId=[^"]*goTab=workstream"[^>]*target="_blank"/)
    expect(html).toMatch(/<a [^>]*data-kr-code-kind="matter"[^>]*href="[^"]*go=matter&amp;goId=m-90-1[^"]*goTab=workstream"/)
  })
})
