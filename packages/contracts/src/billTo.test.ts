// file: packages/contracts/src/billTo.test.ts
/** Bill to (Dec 2, 2026): what the shape accepts, and how a saved value is read back. */

import { describe, expect, it } from 'vitest'
import { BillTo, billToJson, parseBillTo, sameBillTo } from './billTo.ts'

const PAYER: BillTo = { name: 'Sample Family Trust', addressLines: ['10 Test Lane', 'Plano, TX 75024'], email: 'trustee@example.com', contactKind: 'entity', contactId: 'ent_1' }

describe('BillTo', () => {
  it('keeps a full payer and trims the words', () => {
    expect(BillTo.parse({ ...PAYER, name: '  Sample Family Trust ' })).toEqual(PAYER)
  })
  it('needs a name, a real email and a short address', () => {
    expect(BillTo.safeParse({ ...PAYER, name: '  ' }).success).toBe(false)
    expect(BillTo.safeParse({ ...PAYER, email: 'trustee' }).success).toBe(false)
    expect(BillTo.safeParse({ ...PAYER, addressLines: Array.from({ length: 7 }, () => 'Line') }).success).toBe(false)
    expect(BillTo.safeParse({ ...PAYER, email: null, contactKind: null, contactId: null, addressLines: [] }).success).toBe(true)
  })
  it('reads back what was saved, and reads anything else as none', () => {
    expect(parseBillTo(billToJson(PAYER))).toEqual(PAYER)
    expect(parseBillTo(null)).toBeNull()
    expect(parseBillTo('not json')).toBeNull()
    expect(parseBillTo('{"name":""}')).toBeNull()
    expect(billToJson(null)).toBeNull()
  })
  it('compares by what is printed and kept', () => {
    expect(sameBillTo(null, undefined)).toBe(true)
    expect(sameBillTo(PAYER, { ...PAYER })).toBe(true)
    expect(sameBillTo(PAYER, { ...PAYER, email: null })).toBe(false)
    expect(sameBillTo(PAYER, null)).toBe(false)
  })
})
