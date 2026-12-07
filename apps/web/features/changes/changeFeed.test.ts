// file: apps/web/features/changes/changeFeed.test.ts
/**
 * The feed of other people's changes (web patch 676): a change is acted on once, a later one again, and which areas
 * the news names.
 */

import type { ChangeItem } from '@krhomebase/contracts'
import { describe, expect, it } from 'vitest'
import { newChanges, newsTouches } from './changeFeed.client'

const item = (area: ChangeItem['area'], clientId: string | null, at: string): ChangeItem => ({ area, clientId, at })

describe('change feed', () => {
  it('acts on each area and client once per time, and again on a later change', () => {
    const acted = new Map<string, string>()
    const first = [item('billing', 'cl-1', '2026-12-07T10:00:00.000Z'), item('contacts', null, '2026-12-07T10:00:01.000Z')]
    expect(newChanges(first, acted)).toEqual(first)
    // The overlap answers the same changes again: nothing new.
    expect(newChanges(first, acted)).toEqual([])
    const later = item('billing', 'cl-1', '2026-12-07T10:00:30.000Z')
    expect(newChanges([later, item('billing', 'cl-2', '2026-12-07T10:00:00.000Z')], acted)).toEqual([later, item('billing', 'cl-2', '2026-12-07T10:00:00.000Z')])
  })

  it('says which areas the news names; everything names them all', () => {
    const news = { changes: [item('billing', 'cl-1', '2026-12-07T10:00:00.000Z')], everything: false }
    expect(newsTouches(news, 'billing')).toBe(true)
    expect(newsTouches(news, 'leads')).toBe(false)
    expect(newsTouches({ changes: [], everything: true }, 'leads')).toBe(true)
  })
})
