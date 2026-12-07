// file: apps/web/features/communications/workstreamContactTag.test.tsx
/** `++` in WorkStream notes (web patch 635): its trigger, its lines, the list's New contact, and the box. Made-up people only. */

import { DEFAULT_WORKSTREAM_TAGS } from '@krhomebase/contracts'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import NewContactBox from '@/features/contacts/components/NewContactBox.client'
import { newContactForm, withPaste } from '@/features/contacts/newContactForm'
import type { KRContactRecord } from '@/features/contacts/types'
import WorkstreamTagList from './components/WorkstreamTagList.client'
import { contactTagCandidate, contactTagCandidates, createdContactCandidate, createdLeadCandidate } from './workstreamContactTag'
import { findWorkstreamTagTrigger, newContactShortcut, workstreamComposerPrompt, workstreamTagChipAttributes } from './workstreamTags'

const contact = (id: string, displayName: string, extra: Partial<KRContactRecord> = {}): KRContactRecord =>
  ({ id, kind: 'individual', typeLabel: 'Individual', displayName, firstName: null, lastName: null, preferredName: null, email: null, phone: null, isClient: false, clientId: null, clientNumber: null, clientStatus: null, relatedMatters: [], relatedContacts: [], ...extra }) as KRContactRecord

const CONTACTS = [
  contact('c-ann', 'Ann Example', { isClient: true, clientId: 'cl-077', clientNumber: '077', clientDisplayName: 'Ann & Bob Example' }),
  contact('c-bob', 'Robert Example', { isClient: true, clientId: 'cl-077', clientNumber: '077', clientDisplayName: 'Ann & Bob Example' }),
  contact('c-acme', 'Acme Widgets LLC', { kind: 'entity', ecid: 'E0012' }),
  contact('c-cal', 'Cal Sample', { icid: 'I0040' }),
  contact('c-dee', 'Dee Lead', { icid: 'I0041' }),
]
const LEADS = [
  { id: 'lead-1', lcid: 'L007', individualId: 'c-dee', displayName: 'Dee Lead', email: null, phone: null },
  { id: 'lead-2', lcid: 'L008', individualId: 'c-unknown', displayName: 'Eve Elsewhere', email: null, phone: null },
]
const lines = (query: string) => contactTagCandidates(query, { contacts: CONTACTS, leads: LEADS }).map((line) => line.label)

describe('the ++ trigger', () => {
  const prefixes = DEFAULT_WORKSTREAM_TAGS

  it('follows a name at the start of a word', () => {
    expect(findWorkstreamTagTrigger('Called ++Cal Sam', prefixes)).toEqual({ kind: 'contact', prefix: '++', query: 'Cal Sam', start: 7 })
    expect(findWorkstreamTagTrigger('++', prefixes)?.kind).toBe('contact')
  })

  it('leaves ordinary text alone', () => {
    expect(findWorkstreamTagTrigger('C++ code', prefixes)).toBeNull()
    expect(findWorkstreamTagTrigger('one ++ two', prefixes)).toBeNull()
    expect(findWorkstreamTagTrigger('++Cal Sample called me today', prefixes)).toBeNull()
  })

  it('opens New contact at a third +, alone or after a name (web patch 636)', () => {
    const name = (text: string, own = prefixes) => newContactShortcut(findWorkstreamTagTrigger(text, own), own)
    expect(name('+++')).toEqual({ name: '', extra: 0 })
    expect(name('Called ++Cal Sample+')).toEqual({ name: 'Cal Sample', extra: 1 })
    expect(name('++')).toBeNull()
    expect(name('++Cal')).toBeNull()
    expect(name('++Cal +')).toBeNull()
    expect(name('C+++')).toBeNull()
    expect(findWorkstreamTagTrigger('+++ and more', prefixes)).toBeNull()
  })

  it("follows the person's own symbols (web patch 637)", () => {
    const own = { ...prefixes, contact: '~', newContact: '&&' }
    const name = (text: string) => newContactShortcut(findWorkstreamTagTrigger(text, own), own)
    expect(findWorkstreamTagTrigger('Met ~Cal', own)?.kind).toBe('contact')
    expect(findWorkstreamTagTrigger('++Cal', own)).toBeNull()
    expect(name('&&')).toEqual({ name: '', extra: 0 })
    expect(name('~Cal Sample&&')).toEqual({ name: 'Cal Sample', extra: 2 })
    expect(name('+++')).toBeNull()
    expect(workstreamComposerPrompt(own)).toContain('~ any contact, && new contact')
  })

  it('is off when empty', () => {
    const off = { ...prefixes, entity: '+', contact: '', newContact: '' }
    expect(findWorkstreamTagTrigger('++Cal', off)?.kind).toBe('entity')
    expect(workstreamComposerPrompt(off)).not.toContain('new contact')
  })
})

describe('the ++ lines', () => {
  it('finds each kind of contact', () => {
    expect(lines('cal')).toEqual(['Cal Sample'])
    expect(lines('acme')).toEqual(['Acme Widgets LLC'])
    expect(lines('dee')).toEqual(['L007 Dee Lead'])
    expect(lines('eve')).toEqual(['L008 Eve Elsewhere'])
    expect(lines('E0012')).toEqual(['Acme Widgets LLC'])
    expect(lines('nobody here')).toEqual([])
  })

  it('shows a joint client once, found by either name', () => {
    expect(lines('robert')).toEqual(['077 Ann & Bob Example'])
    expect(lines('example')).toEqual(['077 Ann & Bob Example'])
  })

  it('makes the same chips as the other tags', () => {
    const chip = (id: string) => workstreamTagChipAttributes(contactTagCandidate(CONTACTS.find((row) => row.id === id)!, new Map([['c-dee', LEADS[0]!]])))
    expect(chip('c-ann')).toMatchObject({ 'data-ws-tag': 'client', 'data-ws-code': '077' })
    expect(chip('c-acme')).toMatchObject({ 'data-ws-tag': 'contact', 'data-ws-code': 'E0012' })
    expect(chip('c-cal')).toMatchObject({ 'data-ws-tag': 'contact', 'data-ws-code': 'I0040' })
    expect(chip('c-dee')).toMatchObject({ 'data-ws-tag': 'lead', 'data-ws-code': 'L007' })
  })

  it('makes a chip for a contact just added, read back or not', () => {
    const saved = { contactId: 'c-new', kind: 'individual' as const, displayName: 'Fay New', recordCode: 'I0050', contactMethodCount: 0, clientId: null, clientNumber: null, generalMatterNumber: null }
    expect(createdContactCandidate(saved, null)).toMatchObject({ label: 'Fay New', target: { kind: 'contact', code: 'I0050' } })
    expect(createdContactCandidate({ ...saved, clientId: 'cl-9', clientNumber: '090' }, null)).toMatchObject({ label: '090 Fay New', target: { kind: 'client', code: '090' } })
    const client = contact('c-new', 'Fay New', { isClient: true, clientId: 'cl-9', clientNumber: '090' })
    // The full record lets a first client become the entry's client.
    expect(createdContactCandidate(saved, client).contact).toBe(client)
    expect(createdLeadCandidate({ id: 'lead-9', lcid: 'L009', displayName: 'Gus New' })).toMatchObject({ label: 'L009 Gus New', target: { kind: 'lead', code: 'L009' } })
  })
})

describe('New contact', () => {
  const list = (onNewContact?: () => void) => renderToStaticMarkup(<WorkstreamTagList candidates={[]} highlighted={0} kind="contact" onHighlight={() => {}} onNewContact={onNewContact} onPick={() => {}} prefix="++" query="Fay New" />)

  it('is the last line only for people who may add contacts', () => {
    expect(list(() => {})).toMatch(/aria-selected="true"[^>]*data-kr-element="workstream-tag-new-contact"/)
    expect(list()).not.toContain('workstream-tag-new-contact')
  })

  const box = (extra: Partial<Parameters<typeof NewContactBox>[0]> = {}) =>
    renderToStaticMarkup(<NewContactBox aiOn={false} aiReading={false} aiStatus="" busy={false} dirty={false} error="" exact={[]} form={newContactForm('Fay New')} onCancel={() => {}} onChecked={() => {}} onClientKind={() => {}} onCreate={() => {}} onField={() => {}} onPasteText={() => {}} onReadWithAi={() => {}} onStopAi={() => {}} onType={() => {}} onUse={() => {}} pasteFound={null} pasteText="" similar={[]} {...extra} />)

  it('starts with the typed name, and marks guesses', () => {
    expect(box()).toContain('value="Fay"')
    expect(box()).not.toContain('new-contact-checked')
    expect(box({ form: withPaste(newContactForm(), 'Fay New\nfay@example.com') })).toContain('new-contact-checked')
    expect(box()).not.toContain('<form')
  })

  it('has no Read button: the text is read by itself (web patch 636)', () => {
    expect(box({ pasteText: 'Fay' })).not.toContain('"new-contact-read"')
  })

  it('shows a match with Use; Create asks about it first (web patch 670), so the button is Create', () => {
    const html = box({ exact: [{ contact: CONTACTS[3]!, reasons: ['name'] }] })
    expect(html).toContain('Already in KR Homebase?')
    expect(html).toContain('Same name')
    expect(html).not.toContain('Create anyway')
  })

  it('shows business fields for a business', () => {
    const html = box({ form: newContactForm('Zed Holdings LLC') })
    expect(html).toContain('new-contact-business-row')
    expect(html).not.toContain('new-contact-first-name-row')
  })
})
