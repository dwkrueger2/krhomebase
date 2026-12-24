// file: packages/contracts/src/narrations.test.ts
/**
 * Tests for the spoken guides' catalog and versions (web patch 702, API patch 136).
 * Run: `pnpm --dir packages/contracts exec vitest run src/narrations.test.ts`.
 */

import { describe, expect, it } from 'vitest'
import { findNarration, NARRATION_IDS, narrationKey, narrationVersion, narrationWords, NARRATIONS } from './narrations.ts'

describe('spoken guides', () => {
  it('lists each id once, in step with NARRATION_IDS', () => {
    expect(NARRATIONS.map((script) => script.id)).toEqual([...NARRATION_IDS])
    expect(findNarration('ai-keys')?.steps).toHaveLength(5)
    // The billing Help tab's guides: the five-step workflow and the flat fee in parts, apart (web patch 702), and the
    // six entry types with the categories (web patch 721).
    expect(findNarration('billing-entry-types')?.steps).toHaveLength(7)
    expect(findNarration('billing-workflow')?.steps).toHaveLength(5)
    expect(findNarration('billing-flat-fees')?.steps).toHaveLength(4)
    expect(findNarration('nope')).toBeNull()
  })

  it('keeps each guide under three minutes at 150 words a minute', () => {
    for (const script of NARRATIONS) expect(narrationWords(script)).toBeLessThan(450)
  })

  it('changes the version with a spoken word or the voice, not with a card title', () => {
    const script = findNarration('ai-keys')!
    const version = narrationVersion(script)
    expect(version).toMatch(/^[0-9a-f]{8}$/)
    expect(narrationVersion({ ...script, steps: script.steps.map((step) => ({ ...step, title: 'Other' })) })).toBe(version)
    expect(narrationVersion({ ...script, voice: 'sage' })).not.toBe(version)
    expect(narrationVersion({ ...script, steps: [{ ...script.steps[0]!, say: 'Hello.' }, ...script.steps.slice(1)] })).not.toBe(version)
  })

  it('names the R2 keys', () => {
    expect(narrationKey('ai-keys', '0a1b2c3d', 'mp3')).toBe('narrations/ai-keys/0a1b2c3d.mp3')
  })
})
