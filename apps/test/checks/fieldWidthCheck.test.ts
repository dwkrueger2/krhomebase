// file: apps/test/checks/fieldWidthCheck.test.ts
/** The width check's rule (web patch 660): twice the expected width and more than 100px over. */

import { describe, expect, it } from 'vitest'
import { isOversized } from './fieldWidthCheck.client'

describe('the field width check', () => {
  it('flags a box twice as wide as its text and more than 100px over', () => {
    expect(isOversized(646, 220)).toBe(true) // an email box across the whole card
    expect(isOversized(240, 220)).toBe(false) // an email box sized for an email
    expect(isOversized(150, 60)).toBe(false) // a short box in a moderate column: under 100px over
    expect(isOversized(273, 100)).toBe(true) // a date box across a half column
  })
})
