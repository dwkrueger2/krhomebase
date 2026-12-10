// file: apps/web/features/communications/workstreamPractice.test.ts
/**
 * Practice accounts in the WorkStream's More filters (web patch 698; docs/19; the requester, Dec 9, 2026: "only allow
 * the practice entries with the drop down More Filters"). Made-up entries only.
 *
 * Run: pnpm --dir apps/web exec vitest run features/communications/workstreamPractice.test.ts
 */

import type { WorkstreamActivity } from '@krhomebase/contracts'
import { describe, expect, it } from 'vitest'
import { matchesMoreFilters, moreFilterCount, moreFilterQuery, moreFilterWords, NO_MORE_FILTERS } from './workstreamFilters'

const NOW = new Date(2026, 11, 9, 15, 30)
const entry = (clientIsPractice: boolean): WorkstreamActivity => ({ performedByUserId: 'u1', assigneeUserId: null, noteHtml: null, activityAt: new Date(2026, 11, 8).toISOString(), tasks: [], clientIsPractice }) as unknown as WorkstreamActivity

describe('Practice accounts filter', () => {
  it('is off at first: practice entries are left out, others stay', () => {
    expect(NO_MORE_FILTERS.practice).toBe(false)
    expect(matchesMoreFilters(entry(true), NO_MORE_FILTERS, 'u1', NOW)).toBe(false)
    expect(matchesMoreFilters(entry(false), NO_MORE_FILTERS, 'u1', NOW)).toBe(true)
  })

  it('on, shows them, asks the feed for them and counts as a filter', () => {
    const on = { ...NO_MORE_FILTERS, practice: true }
    expect(matchesMoreFilters(entry(true), on, 'u1', NOW)).toBe(true)
    expect(moreFilterQuery(on, 'u1', NOW)).toEqual({ practice: 'true' })
    expect(moreFilterCount(on)).toBe(1)
    expect(moreFilterWords(on, () => '')).toEqual(['Practice accounts'])
  })
})
