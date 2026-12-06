// file: apps/test/client-editor-dialog/contactEditPaste.test.ts
/** Paste into a saved contact (web patch 657). Made-up people only. */

import { describe, expect, it } from 'vitest'
import { markedFields, pasteIntoDraft, pasteTone, reapplyAll, revertAll, revertField, splitReadingKinds, undoAll, valuesFromText } from './contactEditPaste'
import type { KRContactDraft } from '@/features/contacts/types'

const draft = (over: Partial<KRContactDraft> = {}): KRContactDraft =>
  ({ displayName: 'Ann Example', firstName: 'Ann', middleName: '', lastName: 'Example', suffix: '', preferredName: '', email: 'old@example.com', phone: '', phoneSecondary: '', fax: '', website: '', addressLine1: '', addressLine2: '', city: '', state: '', postalCode: '', notes: 'Met at the fair.', isClient: false, clientNumber: '', relatedContactIds: [], ...over }) as KRContactDraft

describe('paste into a saved contact', () => {
  it('replaces values, marks empty ones blue and replaced ones orange, and adds notes under the old ones', () => {
    const { values, unsure } = valuesFromText('Ann Example\nann@example.com\n(555) 010-0001\n9 New Rd, Plano, TX 75001')
    const pasted = pasteIntoDraft(draft(), 'individual', { ...values, notes: 'Prefers mornings.' }, unsure, {})
    expect(pasted.draft).toMatchObject({ email: 'ann@example.com', phone: '(555) 010-0001', city: 'Plano', notes: 'Met at the fair.\nPrefers mornings.' })
    expect(pasted.changed).not.toContain('firstName')
    expect(pasteTone(pasted.draft, pasted.marks, 'email')).toBe('replaced')
    expect(pasteTone(pasted.draft, pasted.marks, 'phone')).toBe('filled')
    expect(pasteTone(pasted.draft, pasted.marks, 'firstName')).toBeNull()
  })

  it('keeps each field\'s first value through later pastes, and reverts one or all', () => {
    const first = pasteIntoDraft(draft(), 'individual', { email: 'one@example.com' }, [], {})
    const second = pasteIntoDraft(first.draft, 'individual', { email: 'two@example.com', city: 'Plano' }, ['city'], first.marks)
    expect(second.marks.email).toEqual({ before: 'old@example.com', unsure: false })
    expect(second.marks.city?.unsure).toBe(true)
    const one = revertField(second.draft, second.marks, 'email')
    expect(one.draft.email).toBe('old@example.com')
    expect(markedFields(one.draft, one.marks)).toEqual(['city'])
    expect(revertAll(second.draft, second.marks)).toMatchObject({ email: 'old@example.com', city: '' })
  })

  it('Revert all remembers the pasted values, and Re-apply puts them back with their marks', () => {
    const pasted = pasteIntoDraft(draft(), 'individual', { email: 'new@example.com', city: 'Plano' }, ['city'], {})
    const undo = undoAll(pasted.draft, pasted.marks)
    expect(undo.draft).toMatchObject({ email: 'old@example.com', city: '' })
    expect(undo.undone?.values).toEqual({ email: 'new@example.com', city: 'Plano' })
    const again = reapplyAll(undo.draft, undo.undone!)
    expect(again.draft).toMatchObject({ email: 'new@example.com', city: 'Plano' })
    expect(markedFields(again.draft, again.marks).sort()).toEqual(['city', 'email'])
    expect(again.marks.city?.unsure).toBe(true)
    expect(undoAll(draft(), {}).undone).toBeNull()
  })

  it('a field typed back to its old value shows no mark', () => {
    const pasted = pasteIntoDraft(draft(), 'individual', { email: 'new@example.com' }, [], {})
    expect(markedFields({ ...pasted.draft, email: 'old@example.com' }, pasted.marks)).toEqual([])
  })

  it('a person takes no business name, and a business no person name; a business name is its display name', () => {
    expect(pasteIntoDraft(draft(), 'individual', { legalName: 'Zed LLC', entitySubtype: 'llc' }, [], {}).changed).toEqual([])
    const business = pasteIntoDraft(draft({ displayName: 'Zed', firstName: '', lastName: '' }), 'entity', { legalName: 'Zed Holdings LLC', entitySubtype: 'llc', firstName: 'Ann' }, [], {})
    expect(business.changed).toEqual(['displayName', 'entitySubtype'])
    expect(business.draft.displayName).toBe('Zed Holdings LLC')
  })

  it('puts the fax in the fax number, names each phone, and puts further numbers under Notes (web patch 663)', () => {
    const { values, kinds } = valuesFromText('o 972.555.0142  c 214.555.0187  fx 972.555.0199\nh 972.555.0111')
    expect(values).toMatchObject({ phone: '(972) 555-0142', phoneSecondary: '(214) 555-0187', fax: '(972) 555-0199', notes: 'Other number: (972) 555-0111 (home)' })
    expect(kinds).toEqual({ phone: 'office', phoneSecondary: 'cell' })
    const pasted = pasteIntoDraft(draft({ fax: '972-555-0199' }), 'individual', values, [], {})
    // The same fax with other punctuation is no change.
    expect(pasted.changed).not.toContain('fax')
  })

  it("keeps a reading's phone kinds apart from its values (API patch 109)", () => {
    expect(splitReadingKinds({ phone: '(972) 555-0142', phoneKind: 'home', fax: '(972) 555-0199' })).toEqual({ values: { phone: '(972) 555-0142', fax: '(972) 555-0199' }, kinds: { phone: 'home' } })
  })
})
