// file: apps/web/features/contacts/newContactSteps.test.ts
/** Several contacts in one paste (web patch 657). Made-up people only. */

import { ContactCreateBody, type ContactReadingOther } from '@krhomebase/contracts'
import { describe, expect, it } from 'vitest'
import { newContactBody } from './newContactDraft'
import { newContactForm, withPaste, withReading } from './newContactForm'
import { MAX_DISCOVERED_CONTACTS, mainStep, nextOpenStep, otherSteps, readingForContact, stepLabel, stepResults } from './newContactSteps'

const other = (fields: ContactReadingOther['fields'], kind: ContactReadingOther['kind'] = 'individual', relation = ''): ContactReadingOther => ({ kind, fields, dropped: [], relation })

describe('a new contact is never a client unless the person presses Client (item 5)', () => {
  it('a fresh, pasted or AI-read form sends createClient false', () => {
    const fresh = newContactForm('Dee New')
    const pasted = withPaste(newContactForm(), 'Dee Newton\ndee@example.com\n(555) 010-0001')
    const read = withReading(newContactForm(), { kind: 'entity', fields: { legalName: 'Zed Holdings LLC', entitySubtype: 'llc' } }).form
    for (const form of [fresh, pasted, read]) expect(ContactCreateBody.parse(newContactBody(form, [])).createClient).toBe(false)
  })

  it('every other contact in a reading starts as Non-client or Business', () => {
    const steps = otherSteps([other({ firstName: 'Bea', lastName: 'Newton' }, 'individual', 'wife'), other({ legalName: 'Newton Farms LLC' }, 'entity', 'their company')])
    expect(steps.map((step) => step.form.type)).toEqual(['person', 'business'])
    for (const step of steps) expect(ContactCreateBody.parse(newContactBody(step.form, [])).createClient).toBe(false)
    expect(steps[0]).toMatchObject({ relation: 'wife', result: null, form: { fields: { firstName: 'Bea', lastName: 'Newton' } } })
  })
})

describe('the steps', () => {
  it('hold at most five contacts in all', () => {
    const many = Array.from({ length: 6 }, (_none, at) => other({ firstName: `Person${at}`, lastName: 'Example' }))
    expect(otherSteps(many)).toHaveLength(MAX_DISCOVERED_CONTACTS - 1)
    expect(otherSteps(many, 2)).toHaveLength(2)
    expect(otherSteps(undefined)).toEqual([])
  })

  it('label, move to the next open one, and give results in order', () => {
    expect(stepLabel(0, 3)).toBe('1 of 3')
    expect(stepLabel(1, 3, 'wife')).toBe('2 of 3 · wife')
    const steps = [mainStep<string>(newContactForm('Ann Example')), ...otherSteps<string>([other({ firstName: 'Bea', lastName: 'B' }), other({ firstName: 'Cal', lastName: 'C' })])]
    expect(nextOpenStep(steps, 0)).toBe(1)
    steps[1] = { ...steps[1]!, result: 'bea' }
    expect(nextOpenStep(steps, 0)).toBe(2)
    steps[2] = { ...steps[2]!, result: 'cal' }
    expect(nextOpenStep(steps, 2)).toBe(0)
    steps[0] = { ...steps[0]!, result: 'ann' }
    expect(nextOpenStep(steps, 0)).toBeNull()
    expect(stepResults(steps)).toEqual(['ann', 'bea', 'cal'])
  })
})

describe('readingForContact', () => {
  const reading = { kind: 'individual' as const, fields: { firstName: 'Bea', lastName: 'Newton' }, dropped: [], others: [other({ firstName: 'Dee', lastName: 'Newton' }, 'individual', 'husband')] }

  it('picks the reading named like the contact being edited; the main one becomes another', () => {
    const picked = readingForContact(reading, { kind: 'individual', firstName: 'Dee', lastName: 'Newton', legalName: '' })
    expect(picked.self.fields.firstName).toBe('Dee')
    expect(picked.others.map((item) => [item.fields.firstName, item.relation])).toEqual([['Bea', '']])
  })

  it('keeps the main reading when none is nearer', () => {
    const picked = readingForContact(reading, { kind: 'individual', firstName: 'Zoe', lastName: 'Other', legalName: '' })
    expect(picked.self.fields.firstName).toBe('Bea')
    expect(picked.others).toHaveLength(1)
  })
})
