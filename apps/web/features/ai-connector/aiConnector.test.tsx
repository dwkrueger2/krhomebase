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
import { AI_CONNECTOR_SKILL_VERSION, type AiKey, type WorkstreamActivity } from '@krhomebase/contracts'
import AiKeysCard, { aiKeyLabelProblem, aiKeySkill, canUpdateSkill, isStoppedKey, NewKeyNotice, replacementDays, stateWords, wipeClosedWords, wipeReachWords } from '@/features/ai-connector/components/AiKeysCard.client'
import { AiKeysWalkthrough } from '@/features/ai-connector/components/AiKeysWalkthrough.client'
import { AI_KEYS_WALKTHROUGH } from '@/features/ai-connector/aiKeysWalkthrough'
import { clockWords, narrationSeconds, pickVoice, rankVoices, sentencesOf, stepAtTime, voiceLabel } from '@/components/narration/narrationText'
import AiEntryLinkList, { AiEntryLinkCount } from '@/features/communications/components/AiEntryLinks.client'
import WorkstreamAiBadge from '@/features/communications/components/WorkstreamAiBadge.client'
import { findPreferenceItem, preferenceTrail } from '@/features/preferences/preferencesNav'

/** A made-up key, with the fields a test names. */
const key = (change: Partial<AiKey>): AiKey => ({ id: 'aik_1', label: 'Test', hint: 'abcd', state: 'active', createdAt: '', expiresAt: '', revokedAt: null, revokedReason: null, lastUsedAt: null, skillDownloaded: null, lastApp: null, lastSkillVersion: null, replacedBy: null, entryCount: 2, entriesLastHour: 0, ownerUserId: 'usr_1', ownerName: 'Dan', wipeOpen: true, wipeSince: '', wipeClosesAt: null, ...change })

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
    expect(wipeClosedWords(key({}))).toBeNull()
    expect(wipeClosedWords(key({ entryCount: 0 }))).toBe('This key has made no entries.')
    expect(wipeClosedWords(key({ state: 'revoked', wipeOpen: false }))).toContain('one at a time in the WorkStream')
    expect(wipeReachWords(key({}))).toBe('Entries made in the last 30 days that nobody changed.')
    expect(wipeReachWords(key({ state: 'revoked', wipeClosesAt: '2026-12-18T12:00:00.000Z' }))).toContain('Open until Dec 18, 2026 (7 days after the key stopped)')
  })
})

describe('the Skill column and Update skill (web patch 704)', () => {
  it('shows what last used the key, else what was downloaded', () => {
    expect(aiKeySkill(key({ lastApp: 'skill', lastSkillVersion: '1.0.0', skillDownloaded: '1.1.0' }))).toMatchObject({ words: '1.0.0 · update available', older: true })
    expect(aiKeySkill(key({ lastApp: 'skill', lastSkillVersion: AI_CONNECTOR_SKILL_VERSION }))).toMatchObject({ words: AI_CONNECTOR_SKILL_VERSION, older: false })
    expect(aiKeySkill(key({ skillDownloaded: AI_CONNECTOR_SKILL_VERSION })).words).toBe(`${AI_CONNECTOR_SKILL_VERSION} · not used yet`)
    expect(aiKeySkill(key({ lastApp: 'mcp' })).words).toBe('Claude Code')
    expect(aiKeySkill(key({ lastApp: 'actions' })).words).toBe('ChatGPT')
    expect(aiKeySkill(key({})).words).toBe('Not used yet')
    // Used before KR Homebase kept this.
    expect(aiKeySkill(key({ lastUsedAt: '2026-12-11T12:00:00.000Z' })).words).toBe('Not known yet')
    // Nothing to update on a key that stopped or is being replaced.
    expect(aiKeySkill(key({ state: 'revoked', lastApp: 'skill', lastSkillVersion: '1.0.0' }))).toMatchObject({ words: '1.0.0', older: false })
    expect(aiKeySkill(key({ replacedBy: 'aik_2', lastApp: 'skill', lastSkillVersion: '1.0.0' })).older).toBe(false)
  })

  it('offers Update skill only where there is a file to update, and starts with the same length', () => {
    expect(canUpdateSkill(key({}))).toBe(true)
    expect(canUpdateSkill(key({ lastApp: 'skill' }))).toBe(true)
    expect(canUpdateSkill(key({ lastApp: 'actions' }))).toBe(false)
    expect(canUpdateSkill(key({ state: 'expired' }))).toBe(false)
    expect(canUpdateSkill(key({ replacedBy: 'aik_2' }))).toBe(false)
    expect(replacementDays(key({ createdAt: '2026-12-11T12:00:00.000Z', expiresAt: '2027-06-09T12:00:00.000Z' }))).toBe(180)
    expect(replacementDays(key({ createdAt: '2026-12-11T12:00:00.000Z', expiresAt: '2026-12-18T12:00:00.000Z' }))).toBe(90)
    expect(stateWords(key({ replacedBy: 'aik_2' }))).toBe('Active until the new one is used')
    expect(stateWords(key({ state: 'revoked', revokedReason: 'owner', replacedBy: 'aik_2' }))).toBe('Replaced')
  })

  it('leaves revoked and replaced keys out until asked, and says what the tip can know', () => {
    expect(isStoppedKey(key({}))).toBe(false)
    expect(isStoppedKey(key({ state: 'revoked' }))).toBe(true)
    expect(isStoppedKey(key({ replacedBy: 'aik_2' }))).toBe(false)
    expect(isStoppedKey(key({ state: 'expired', replacedBy: 'aik_2' }))).toBe(true)
    expect(isStoppedKey(key({ state: 'expired' }))).toBe(false)
    expect(aiKeySkill(key({})).tip).toContain('no skill download is recorded')
  })

  it('draws the new key\'s two buttons as buttons, and the last step of an update', () => {
    const draw = (updated: boolean) => renderToStaticMarkup(<NewKeyNotice created={{ key: key({}), token: 'krai_made_up' }} onClose={() => undefined} onDownload={() => undefined} origin="https://ai.krhomebase.com" updated={updated} />)
    const button = (action: string) => new RegExp(`<button class="([^"]*)" data-kr-action="${action}"`).exec(draw(false))?.[1] ?? ''
    expect(button('ai-key-download-skill')).toContain('var(--kr-theme-orange)')
    expect(button('ai-key-new-close')).toContain('bg-(--kr-theme-button-primary-background)')
    expect(draw(false)).not.toContain('ai-key-update-step')
    expect(draw(true)).toContain('ai-key-update-step')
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
