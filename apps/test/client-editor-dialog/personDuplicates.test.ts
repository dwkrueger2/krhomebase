// file: apps/test/client-editor-dialog/personDuplicates.test.ts
/** Which saved contacts to warn about before a person from the text is created (web patch 662). Made-up people only. */

import { describe, expect, it } from 'vitest'
import type { PossibleDuplicate } from '@/features/contacts/newContactForm'
import type { KRContactRecord } from '@/features/contacts/types'
import { duplicateWarnings, similarPercent } from './personDuplicates'

const person = (id: string): KRContactRecord => ({ id, kind: 'individual', displayName: `Person ${id}` }) as unknown as KRContactRecord
const exact = (id: string, reasons: PossibleDuplicate['reasons']): PossibleDuplicate => ({ contact: person(id), reasons })
const similar = (id: string, evidence: string): PossibleDuplicate => ({ contact: person(id), reasons: [], evidence })

describe('duplicate warnings for a person from the text', () => {
  it('reads the percentage of a similar name', () => {
    expect(similarPercent('82% name match')).toBe(82)
    expect(similarPercent('Exact email')).toBeNull()
    expect(similarPercent(undefined)).toBeNull()
  })

  it('warns about every exact match and only names above 80%, email and phone first', () => {
    const found = duplicateWarnings(
      [exact('n', ['name']), exact('e', ['email'])],
      [similar('s80', '80% name match'), similar('s81', '81% name match'), similar('p', 'Exact phone')],
    )
    expect(found.map((warning) => warning.contact.id)).toEqual(['e', 'p', 'n', 's81'])
    expect(found[0]?.why).toBe('Same email')
  })

  it('lists each contact once and at most four', () => {
    const found = duplicateWarnings(
      [exact('a', ['email', 'phone']), exact('b', ['phone']), exact('c', ['name']), exact('d', ['name']), exact('f', ['name'])],
      [similar('a', '95% name match')],
    )
    expect(found).toHaveLength(4)
    expect(found[0]?.why).toBe('Same email and phone')
    expect(new Set(found.map((warning) => warning.contact.id)).size).toBe(4)
  })

  it('gives nothing when nothing is close', () => {
    expect(duplicateWarnings([], [similar('x', '62% name match')])).toEqual([])
  })
})
