// file: apps/web/features/communications/freshEntries.test.ts
// The quiet WorkStream reload's merge (web patch 692): fresh entries replace shown ones, an entry with a change in place
// is kept, a deleted or moved entry leaves only within the fresh page's reach, older pages stay, and an unchanged list
// comes back as the same list. Made-up values only.
import { describe, expect, it } from 'vitest'
import { mergeFreshEntries } from './freshEntries'

const entry = (wsid: string, note = '') => ({ wsid, note })

describe('mergeFreshEntries', () => {
  it('puts new entries on top, replaces changed ones and keeps older pages', () => {
    const current = [entry('B'), entry('C'), entry('D'), entry('E')]
    const fresh = [entry('A'), entry('B', 'changed'), entry('C')]
    expect(mergeFreshEntries(current, fresh)).toEqual([entry('A'), entry('B', 'changed'), entry('C'), entry('D'), entry('E')])
  })

  it('drops an entry gone from the fresh page, keeps one being edited, and drops all others when the page is the whole list', () => {
    const current = [entry('A'), entry('B', 'mine'), entry('C'), entry('D')]
    expect(mergeFreshEntries(current, [entry('A'), entry('C')])).toEqual([entry('A'), entry('C'), entry('D')])
    expect(mergeFreshEntries(current, [entry('A'), entry('B', 'theirs'), entry('C')], new Set(['B']))).toEqual([entry('A'), entry('B', 'mine'), entry('C'), entry('D')])
    expect(mergeFreshEntries(current, [entry('A')], new Set(), true)).toEqual([entry('A')])
  })

  it('returns the same list when nothing changed', () => {
    const current = [entry('A'), entry('B')]
    expect(mergeFreshEntries(current, [entry('A'), entry('B')])).toBe(current)
  })
})
