// file: apps/web/features/ai-connector/aiConnector.test.tsx
/**
 * Tests for AI connector keys in the web app (web patch 701; plan `docs/24_AI_Connector_Plan.md`): the User Settings
 * item, the card's first draw, and the WorkStream badge on an entry an AI key made.
 * Run: `pnpm --dir apps/web exec vitest run features/ai-connector`.
 *
 * Rendering is to text with `react-dom/server`, so the card's read of the keys does not run here; the API side is
 * tested in `apps/api/src/features/ai-connector/aiConnector.test.ts`.
 */

import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { AiKey, WorkstreamActivity } from '@krhomebase/contracts'
import AiKeysCard, { aiKeyLabelProblem, wipeClosedWords, wipeReachWords } from '@/features/ai-connector/components/AiKeysCard.client'
import { AiKeysWalkthrough } from '@/features/ai-connector/components/AiKeysWalkthrough.client'
import { AI_KEYS_WALKTHROUGH } from '@/features/ai-connector/aiKeysWalkthrough'
import { clockWords, narrationSeconds, pickVoice, rankVoices, sentencesOf, stepAtTime, voiceLabel } from '@/components/narration/narrationText'
import AiEntryLinkList, { AiEntryLinkCount } from '@/features/communications/components/AiEntryLinks.client'
import WorkstreamAiBadge from '@/features/communications/components/WorkstreamAiBadge.client'
import { findPreferenceItem, preferenceTrail } from '@/features/preferences/preferencesNav'

describe('AI keys in User Settings', () => {
  it('is its own item with one card', () => {
    expect(findPreferenceItem('ai-keys')?.item.cards).toEqual(['ai-keys'])
    expect(preferenceTrail('ai-keys')).toEqual(['AI keys'])
  })

  it('draws the label field with its info mark, the days and Make key off until a label is typed', () => {
    const html = renderToStaticMarkup(<AiKeysCard />)
    expect(html).toContain('data-kr-id="user-ai-keys-KRModuleCard"')
    expect(html).toContain('id="ai-key-label"')
    expect(html).toContain('maxLength="24"')
    expect(html).toContain('Keep it short (24 characters at most)')
    expect(html).toContain('<option value="90" selected="">90 days</option>')
    expect(html).toMatch(/data-kr-action="ai-key-make" disabled=""/)
    expect(html).toContain('Reading your keys...')
    expect(html).toContain('data-kr-element="ai-keys-help"')
  })

  it('says why Make key waits (web patch 702)', () => {
    expect(aiKeyLabelProblem('')).toBe('Type a label of 2 to 24 characters to make a key.')
    expect(aiKeyLabelProblem('A')).toContain('2 to 24')
    expect(aiKeyLabelProblem('x'.repeat(25))).toBe('Keep the label to 24 characters.')
    expect(aiKeyLabelProblem('Dan <GPT>')).toBe('The label may not hold < or >.')
    expect(aiKeyLabelProblem("Dan's GPT")).toBeNull()
  })

  it('follows the key\'s removal window: 30 days, and 7 days after a revoke', () => {
    const key = (change: Partial<AiKey>): AiKey => ({ id: 'aik_1', label: 'Test', hint: 'abcd', state: 'active', createdAt: '', expiresAt: '', revokedAt: null, revokedReason: null, lastUsedAt: null, entryCount: 2, entriesLastHour: 0, ownerUserId: 'usr_1', ownerName: 'Dan', wipeOpen: true, wipeSince: '', wipeClosesAt: null, ...change })
    expect(wipeClosedWords(key({}))).toBeNull()
    expect(wipeClosedWords(key({ entryCount: 0 }))).toBe('This key has made no entries.')
    expect(wipeClosedWords(key({ state: 'revoked', wipeOpen: false }))).toContain('one at a time in the WorkStream')
    expect(wipeReachWords(key({}))).toBe('Entries made in the last 30 days that nobody changed.')
    expect(wipeReachWords(key({ state: 'revoked', wipeClosesAt: '2026-12-18T12:00:00.000Z' }))).toContain('Open until Dec 18, 2026 (7 days after the key stopped)')
  })
})

describe('The AI badge on a WorkStream entry', () => {
  const entry = (aiKey: WorkstreamActivity['aiKey']) => ({ aiKey }) as WorkstreamActivity

  it('reads AI and the key label', () => {
    const html = renderToStaticMarkup(<WorkstreamAiBadge activity={entry({ id: 'aik_1', label: "Dan's GPT", ownerUserId: 'usr_1' })} />)
    expect(html).toContain('data-kr-element="workstream-ai-badge"')
    expect(html).toContain('AI · Dan&#x27;s GPT')
  })

  it('draws nothing for an entry a person wrote', () => {
    expect(renderToStaticMarkup(<WorkstreamAiBadge activity={entry(null)} />)).toBe('')
    expect(renderToStaticMarkup(<WorkstreamAiBadge activity={entry(undefined)} />)).toBe('')
  })
})

describe('the links of an AI entry (web patch 703)', () => {
  const links: NonNullable<WorkstreamActivity['aiLinks']> = [
    { kind: 'drive', address: 'https://drive.google.com/file/d/abc/view', host: 'drive.google.com', label: 'Signed deed' },
    { kind: 'web', address: 'https://example.com/', host: 'example.com', label: 'example.com' },
  ]
  const entry = { aiLinks: links } as WorkstreamActivity

  it('lists each link cut off from KR Homebase, with its site and a copy button', () => {
    const html = renderToStaticMarkup(<AiEntryLinkList activity={entry} />)
    expect(html.match(/target="_blank"/g)).toHaveLength(2)
    expect(html.match(/rel="noopener noreferrer"/g)).toHaveLength(2)
    expect(html.match(/data-kr-element="copy-button"/g)).toHaveLength(2)
    expect(html).toContain('>Signed deed</a>')
    expect(html).toContain('>drive.google.com</span>')
    // The site is not written twice when it is the label.
    expect(html.match(/>example\.com</g)).toHaveLength(1)
  })

  it('counts them, and draws nothing without any', () => {
    const toggle = () => undefined
    expect(renderToStaticMarkup(<AiEntryLinkCount activity={entry} open={false} onToggle={toggle} />)).toContain('2 links')
    expect(renderToStaticMarkup(<AiEntryLinkCount activity={{ aiLinks: links.slice(0, 1) } as WorkstreamActivity} open onToggle={toggle} />)).toContain('1 link<')
    expect(renderToStaticMarkup(<AiEntryLinkCount activity={{} as WorkstreamActivity} open onToggle={toggle} />)).toBe('')
    expect(renderToStaticMarkup(<AiEntryLinkList activity={null} />)).toBe('')
  })
})

describe('the AI keys walkthrough (web patch 702)', () => {
  it('is read in under three minutes and cut into sentences', () => {
    expect(AI_KEYS_WALKTHROUGH).toHaveLength(5)
    expect(narrationSeconds(AI_KEYS_WALKTHROUGH)).toBeLessThan(180)
    expect(sentencesOf('First. Then this? "Done."')).toEqual(['First.', 'Then this?', '"Done."'])
  })

  it('shows the time as minutes and seconds, and follows a recording by its step start seconds', () => {
    expect(clockWords(151)).toBe('2:31')
    const starts = [0, 24.1, 50.2, 71.9, 96.4]
    expect([0, 24, 24.1, 60, 200].map((second) => stepAtTime(starts, second))).toEqual([0, 0, 1, 2, 4])
  })

  it('picks a natural English voice first', () => {
    const voices = [
      { name: 'Microsoft David', lang: 'en-US' },
      { name: 'Google français', lang: 'fr-FR' },
      { name: 'Microsoft Aria Online (Natural)', lang: 'en-US' },
    ]
    expect(pickVoice(voices)?.name).toBe('Microsoft Aria Online (Natural)')
    expect(pickVoice([{ name: 'Google français', lang: 'fr-FR' }])).toBeNull()
    // A chosen voice wins while the browser still has it.
    expect(pickVoice(voices, 'Microsoft David')?.name).toBe('Microsoft David')
    expect(pickVoice(voices, 'Gone')?.name).toBe('Microsoft Aria Online (Natural)')
  })

  it('lists English voices best first, with short names', () => {
    const ranked = rankVoices([
      { name: 'Microsoft Zira - English (United States)', lang: 'en-US' },
      { name: 'Google UK English Female', lang: 'en-GB' },
      { name: 'Microsoft Jenny Online (Natural) - English (United States)', lang: 'en-US' },
      { name: 'Google Deutsch', lang: 'de-DE' },
    ])
    expect(ranked.map(voiceLabel)).toEqual(['Jenny (natural, US)', 'Google UK English Female', 'Zira (US)'])
  })

  it('draws every step with an arrow between them, and the player', () => {
    const html = renderToStaticMarkup(<AiKeysWalkthrough onToggle={() => undefined} open origin="https://ai.krhomebase.com" />)
    for (let n = 1; n <= 5; n += 1) expect(html).toContain(`data-kr-element="ai-keys-help-step-${n}"`)
    expect(html).toContain('data-kr-element="ai-keys-narration"')
    expect(html).toContain('data-kr-action="ai-keys-narration-speed-1.5"')
    expect(html.match(/lg:-rotate-90/g)).toHaveLength(4)
  })
})
