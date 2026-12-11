// file: packages/contracts/src/aiKeyLabel.test.ts
/**
 * Tests for the label a new AI key starts with (`suggestedAiKeyLabel`; web patch 702, the requester, Dec 11, 2026).
 * Run: `pnpm --dir packages/contracts exec vitest run src/aiKeyLabel.test.ts`.
 */

import { describe, expect, it } from 'vitest'
import { AI_KEY_LABEL_MAX, suggestedAiKeyLabel } from './aiConnector.ts'

describe('suggestedAiKeyLabel', () => {
  it('starts at _1 and follows the highest number used, revoked keys included', () => {
    expect(suggestedAiKeyLabel('Dan', [])).toBe('Dan API Key_1')
    expect(suggestedAiKeyLabel('Dan', ['Dan API Key_1', "Dan'sKRHTest", 'dan api key_4'])).toBe('Dan API Key_5')
  })

  it('takes the first word, and My without a name', () => {
    expect(suggestedAiKeyLabel('Mary Ann', [])).toBe('Mary API Key_1')
    expect(suggestedAiKeyLabel(null, ['My API Key_2'])).toBe('My API Key_3')
  })

  it('keeps within the longest label', () => {
    const label = suggestedAiKeyLabel('Bartholomewandersonius', [])
    expect(label.length).toBeLessThanOrEqual(AI_KEY_LABEL_MAX)
    expect(label).toMatch(/^Bart\w* API Key_1$/)
  })
})
