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
import type { WorkstreamActivity } from '@krhomebase/contracts'
import AiKeysCard from '@/features/ai-connector/components/AiKeysCard.client'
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
