// file: apps/web/features/contacts/contactPaste.test.ts
/** The paste reader (New contact, web patch 635). Made-up people and 555 numbers only. */

import { describe, expect, it } from 'vitest'
import { businessSubtype, phoneKindOfWord, readContactText, readPersonName } from './contactPaste'

describe('readContactText', () => {
  it('reads an email signature', () => {
    const { fields, guessed, kind } = readContactText('Thanks,\n\nAnn B. Example\nManager\nAcme Test, L.L.C.\n123 Main St, Suite 4\nPlano, TX 75024\nO: 972.555.0100 | F: 972.555.0199\nAnn.Example@Example.com')
    expect(fields).toEqual({
      firstName: 'Ann', middleName: 'B.', lastName: 'Example', legalName: 'Acme Test, L.L.C.', entitySubtype: 'llc',
      email: 'ann.example@example.com', phone: '(972) 555-0100',
      addressLine1: '123 Main St', addressLine2: 'Suite 4', city: 'Plano', state: 'TX', postalCode: '75024',
    })
    expect(kind).toBe('individual')
    // Patterns that are sure are not marked; names, street and city are.
    expect(guessed).toEqual(expect.arrayContaining(['firstName', 'lastName', 'legalName', 'addressLine1', 'city']))
    expect(guessed).not.toContain('email')
    expect(guessed).not.toContain('phone')
    expect(guessed).not.toContain('state')
    expect(guessed).not.toContain('postalCode')
  })

  it('reads one line', () => {
    expect(readContactText('Bob Sample <bob@example.com> (620) 555-0111').fields).toEqual({ firstName: 'Bob', lastName: 'Sample', email: 'bob@example.com', phone: '(620) 555-0111' })
    expect(readContactText('456 Oak Ave Wichita KS 67202-1234').fields).toEqual({ addressLine1: '456 Oak Ave', city: 'Wichita', state: 'KS', postalCode: '67202-1234' })
    expect(readContactText('Address: P.O. Box 12, Tulsa, Oklahoma 74101').fields).toEqual({ addressLine1: 'P.O. Box 12', city: 'Tulsa', state: 'OK', postalCode: '74101' })
  })

  it('reads a second phone, and a cell phone goes second', () => {
    expect(readContactText('Office 972-555-0100, Alt 972-555-0111, Fax 972-555-0199').fields).toEqual({ phone: '(972) 555-0100', phoneSecondary: '(972) 555-0111' })
    expect(readContactText('Cell: 972-555-0100\nOffice: 972-555-0111\nOffice: 972-555-0111').fields).toEqual({ phone: '(972) 555-0111', phoneSecondary: '(972) 555-0100' })
    expect(readContactText('Cell: 972-555-0100').fields).toEqual({ phone: '(972) 555-0100' })
    expect(readContactText('972-555-0100 (fax)\nP 972-555-0111 F 972-555-0199').fields).toEqual({ phone: '(972) 555-0111' })
  })

  it('reads the fax and what each number is from short labels (web patch 663)', () => {
    const sample = readContactText('o 972.555.0142  c 214.555.0187  fx 972.555.0199')
    expect(sample).toMatchObject({ fields: { phone: '(972) 555-0142', phoneSecondary: '(214) 555-0187' }, fax: '(972) 555-0199', phoneKinds: { phone: 'office', phoneSecondary: 'cell' } })
    expect(sample.extraPhones).toBeUndefined()
    // Shortened the way people shorten them, before the number or after it.
    const short = readContactText('Ofc: 620-555-0100\nMob 620-555-0111\n620-555-0122 (h)\nF. 620-555-0133\n620-555-0144 fax')
    expect(short).toMatchObject({ fields: { phone: '(620) 555-0100', phoneSecondary: '(620) 555-0111' }, fax: '(620) 555-0133', phoneKinds: { phone: 'office', phoneSecondary: 'cell' } })
    expect(short.extraPhones).toEqual([{ phone: '(620) 555-0122', kind: 'home' }, { phone: '(620) 555-0144', kind: 'fax' }])
    // "Cell phone #:" and "call my cell at": filler words are passed over; a name before a number is no label.
    expect(readContactText('Cell phone #: 620-555-0100').phoneKinds).toEqual({ phone: 'cell' })
    expect(readContactText('call my cell at 620-555-0100').phoneKinds).toEqual({ phone: 'cell' })
    expect(readContactText('Ann Example 620-555-0100').phoneKinds).toBeUndefined()
    // A home number alone is the phone, called Home.
    expect(readContactText('Home: 620-555-0100')).toMatchObject({ fields: { phone: '(620) 555-0100' }, phoneKinds: { phone: 'home' } })
  })

  it('knows the shortened label words', () => {
    expect(['ofc', 'off', 'o', 'w', 'wk', 'direct'].map(phoneKindOfWord)).toEqual(['office', 'office', 'office', 'office', 'office', 'office'])
    expect(['c', 'cel', 'cell', 'm', 'mob', 'mobile'].map(phoneKindOfWord)).toEqual(['cell', 'cell', 'cell', 'cell', 'cell', 'cell'])
    expect(['f', 'fx', 'fax', 'Fax.'].map(phoneKindOfWord)).toEqual(['fax', 'fax', 'fax', 'fax'])
    expect(['ann', 'p', 'phone', 'x', 'example'].map(phoneKindOfWord)).toEqual([null, null, null, null, null])
  })

  it('reads a website, and not a social page or an email address', () => {
    expect(readContactText('https://www.facebook.com/sample\nWebsite: Example.com/')).toMatchObject({ fields: { website: 'https://example.com' }, guessed: [] })
    expect(readContactText('Visit www.example.com.').fields).toEqual({ website: 'https://www.example.com' })
    expect(readContactText('example.com')).toMatchObject({ fields: { website: 'https://example.com' }, guessed: ['website'] })
    expect(readContactText('ann@example.com').fields).toEqual({ email: 'ann@example.com' })
    expect(readContactText('https://www.linkedin.com/in/ann').fields).toEqual({})
  })

  it('reads a trade as a business, not a person', () => {
    expect(readContactText("Sample's Electric\n(555) 010-0100\nsampleelectric.com")).toMatchObject({ fields: { legalName: "Sample's Electric", website: 'https://sampleelectric.com' }, kind: 'entity' })
  })

  it('reads labels', () => {
    expect(readContactText('First name: Cal\nLast name: Sample\nCompany: Zed Holdings').fields).toMatchObject({ firstName: 'Cal', lastName: 'Sample', legalName: 'Zed Holdings' })
    expect(readContactText('Name: Sample, Dee\nPhone: 5550100123').fields).toMatchObject({ firstName: 'Dee', lastName: 'Sample', phone: '(555) 010-0123' })
  })

  it('reads a business on its own', () => {
    const { fields, kind } = readContactText('Example Holdings Inc.\n12 Elm Road\nUnit 3\nDallas, TX 75201')
    expect(fields).toEqual({ legalName: 'Example Holdings Inc.', entitySubtype: 'corporation', addressLine1: '12 Elm Road', addressLine2: 'Unit 3', city: 'Dallas', state: 'TX', postalCode: '75201' })
    expect(kind).toBe('entity')
  })

  it('leaves blank what it cannot tell', () => {
    expect(readContactText('please call them back about the deed')).toEqual({ fields: {}, guessed: [], kind: null })
    // "in 75024" is not Indiana, and a tax number is not a phone.
    expect(readContactText('we met in 75024 and the EIN is 12-3456789').fields).toEqual({})
    expect(readContactText('Hello Ann,').fields).toEqual({})
    expect(readContactText('Fax: 972-555-0199').fields).toEqual({})
    expect(readContactText('')).toEqual({ fields: {}, guessed: [], kind: null })
  })

  it('answers quickly on long text', () => {
    const start = Date.now()
    readContactText(`${'Aaaa '.repeat(4000)}\n${'123 '.repeat(4000)}`)
    expect(Date.now() - start).toBeLessThan(500)
  })
})

describe('names', () => {
  it('splits a person', () => {
    expect(readPersonName('Mr. John Q. Sample Jr.')).toEqual({ firstName: 'John', middleName: 'Q.', lastName: 'Sample', suffix: 'Jr' })
    expect(readPersonName('Maria de la Cruz')).toEqual({ firstName: 'Maria', middleName: '', lastName: 'de la Cruz', suffix: '' })
    expect(readPersonName('Ann Example, CPA')).toMatchObject({ firstName: 'Ann', lastName: 'Example' })
    expect(readPersonName('call Ann')).toBeNull()
    expect(readPersonName('Ann')).toBeNull()
  })

  it('says what kind of business a name is', () => {
    expect(['Acme, L.L.C.', 'Doe Inc', 'A & B LLP', 'The Doe Family Trust', 'Doe Church', 'Doe Ranch'].map(businessSubtype)).toEqual(['llc', 'corporation', 'partnership', 'trust', 'nonprofit', 'unknown'])
  })
})
