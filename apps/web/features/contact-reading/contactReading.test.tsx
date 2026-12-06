// file: apps/web/features/contact-reading/contactReading.test.tsx
/** Read with AI in the New contact box (web patch 636). Made-up people only. */

import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import NewContactBox from '@/features/contacts/components/NewContactBox.client'
import { newContactDirty, newContactForm, readingWords, withField, withPaste, withReading } from '@/features/contacts/newContactForm'
import { ContactReadingApiError } from './api.client'
import { failureLine, readingLines } from './contactReadingText'
import ContactReadingCard from './components/ContactReadingCard.client'

const READING = { kind: 'individual' as const, fields: { firstName: 'Jordan', lastName: 'Sample', legalName: 'Sample Electric', email: 'jordan@sample.example', phone: '(972) 555-0142', city: 'Frisco', notes: 'Ask for Riley' } }

describe('withReading', () => {
  it('fills the fields and marks each one Check', () => {
    const { filled, form } = withReading(newContactForm(), READING)
    expect(form.fields).toMatchObject({ firstName: 'Jordan', email: 'jordan@sample.example', notes: 'Ask for Riley' })
    expect([...form.guessed].sort()).toEqual(['city', 'email', 'firstName', 'lastName', 'legalName', 'notes', 'phone'])
    expect(form.type).toBe('person')
    // A person's form has no business name, so it is not counted.
    expect(filled).not.toContain('legalName')
    expect(filled).toHaveLength(6)
    expect(newContactDirty(form, newContactForm())).toBe(true)
  })

  it('never changes what the person typed, their notes, or the type they chose', () => {
    const typed = { ...withField(withField(newContactForm(), 'email', 'mine@example.com'), 'notes', 'Mine'), type: 'lead' as const, typeChosen: true }
    const { filled, form } = withReading(typed, { ...READING, kind: 'entity' })
    expect(form.fields).toMatchObject({ email: 'mine@example.com', notes: 'Mine', phone: '(972) 555-0142' })
    expect(form.type).toBe('lead')
    expect(filled).not.toContain('email')
    expect(form.guessed).not.toContain('notes')
  })

  it('keeps a field the patterns had right, and clears their other guesses of the same group', () => {
    const pasted = { ...newContactForm(), fields: { ...newContactForm().fields, firstName: 'Thanks', middleName: 'So', lastName: 'Much', phone: '972.555.0142' }, guessed: ['firstName', 'middleName', 'lastName'] as const }
    const { form } = withReading(pasted, READING)
    expect(form.fields).toMatchObject({ firstName: 'Jordan', middleName: '', lastName: 'Sample', phone: '972.555.0142' })
    expect(form.guessed).not.toContain('phone')
    expect(form.guessed).not.toContain('middleName')
  })

  it('reads a business, and changes nothing when nothing was read', () => {
    expect(withReading(newContactForm(), { kind: 'entity', fields: { legalName: 'Sample Electric' } }).form).toMatchObject({ type: 'business', clientKind: 'entity' })
    const form = withPaste(newContactForm(), 'Fay New\nfay@example.com')
    expect(withReading(form, { kind: null, fields: {} })).toEqual({ form, filled: [] })
  })

  it('says what it did', () => {
    expect(readingWords(1, 0)).toBe('AI read 1 field. Check it.')
    expect(readingWords(6, 2)).toBe('AI read 6 fields. Check them. 2 left out: not in the text.')
    expect(readingWords(0, 0)).toBe('The AI found nothing to fill in.')
  })
})

describe('the box', () => {
  const box = (extra: Partial<Parameters<typeof NewContactBox>[0]> = {}) =>
    renderToStaticMarkup(<NewContactBox aiOn aiReading={false} aiStatus="" busy={false} dirty={false} error="" exact={[]} form={newContactForm()} onCancel={() => {}} onChecked={() => {}} onClientKind={() => {}} onCreate={() => {}} onField={() => {}} onPasteText={() => {}} onReadWithAi={() => {}} onStopAi={() => {}} onType={() => {}} onUse={() => {}} pasteFound={null} pasteText="Jordan" similar={[]} {...extra} />)

  it('offers Read with AI and says what is sent, only when it is on', () => {
    expect(box()).toContain('new-contact-read-ai')
    expect(box()).toContain('sends this text to the firm&#x27;s AI model.')
    expect(box({ aiOn: false })).not.toContain('AI')
  })

  it('locks the text and offers Stop while it reads', () => {
    const html = box({ aiReading: true })
    expect(html).toContain('new-contact-stop-ai')
    expect(html).not.toContain('new-contact-read-ai')
    // Web patch 664: text already in the box shows as "Input received - click to view", locked while the AI reads.
    expect(html).toMatch(/<button[^>]*data-kr-element="new-contact-paste"[^>]*disabled=""[^>]*>Input received - click to view/)
  })

  it('keeps an empty paste box a text box, with Read with AI to its right (web patch 664)', () => {
    const empty = box({ pasteText: '' })
    expect(empty).toMatch(/<textarea[^>]*data-kr-element="new-contact-paste"/)
    expect(empty).not.toContain('Input received')
    expect(empty).toMatch(/new-contact-paste"[\s\S]*new-contact-read-ai[\s\S]*new-contact-paste-row/)
  })

  it('marks AI notes Check', () => {
    expect(box({ form: withReading(newContactForm(), { kind: null, fields: { notes: 'Ask for Riley' } }).form })).toMatch(/new-contact-notes-row[\s\S]*new-contact-checked/)
  })
})

describe('the settings card and the test', () => {
  it('draws the card while it loads', () => {
    expect(renderToStaticMarkup(<ContactReadingCard />)).toContain('data-kr-id="contact-reading-KRModuleCard"')
  })

  it('lists what was read, and a failure with its codes', () => {
    expect(readingLines({ kind: 'entity', fields: { city: 'Frisco', legalName: 'Sample Electric' } })).toEqual([['Read as', 'A business'], ['Business', 'Sample Electric'], ['City', 'Frisco']])
    expect(failureLine(new ContactReadingApiError('CONTACT_READING_MODEL_FAILED', 'It failed.', 502, 'PROVIDER_X', 'r-1'))).toBe('It failed. (CONTACT_READING_MODEL_FAILED · PROVIDER_X · request r-1)')
    expect(failureLine('x')).toBe('The test did not complete.')
  })
})
