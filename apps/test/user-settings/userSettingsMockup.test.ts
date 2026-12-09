// file: apps/test/user-settings/userSettingsMockup.test.ts
/**
 * Development only. Tests the pure rules of the User Settings mockup (`/test/user-settings`): the proposed Preferences
 * nav (`preferencesNav.ts`) and the Task defaults section (`taskDefaults.ts`).
 */

import { describe, expect, it } from 'vitest'
import { findPreferenceItem, movePreferenceItem, PREFERENCE_NAV_GROUPS, preferenceItemsInOrder, preferenceNavGroups, preferenceTrail } from './preferencesNav'
import { addBusinessDays, DEFAULT_TASK_DEFAULTS, parseDueBusinessDays, taskDefaultsChanged } from './taskDefaults'

describe('preferences nav', () => {
  it('lists every item once and every card once', () => {
    const items = preferenceItemsInOrder(preferenceNavGroups(true))
    const ids = items.map((item) => item.id)
    expect(new Set(ids).size).toBe(ids.length)
    const cards = items.flatMap((item) => item.sections)
    expect(new Set(cards).size).toBe(cards.length)
  })

  it('has Appearance as its only heading, over Theme and text size and My colors', () => {
    const headed = PREFERENCE_NAV_GROUPS.filter((group) => group.label)
    expect(headed.map((group) => group.label)).toEqual(['Appearance'])
    expect(headed[0]?.items.map((item) => item.id)).toEqual(['theme', 'my-colors'])
  })

  it('shows WorkStream and Tasks as one item each, keeping their two cards', () => {
    expect(findPreferenceItem(PREFERENCE_NAV_GROUPS, 'workstream')?.item.sections).toEqual(['workstream-view', 'workstream-tags'])
    const tasks = findPreferenceItem(PREFERENCE_NAV_GROUPS, 'tasks')?.item
    expect(tasks?.sections).toEqual(['task-settings', 'task-defaults'])
    expect(tasks?.isNew).toBe(true)
  })

  it('names the heading in the trail only for an item under it', () => {
    expect(preferenceTrail(PREFERENCE_NAV_GROUPS, 'my-colors')).toEqual(['Appearance', 'My colors'])
    expect(preferenceTrail(PREFERENCE_NAV_GROUPS, 'start-and-sign-out')).toEqual(['Starting page and logout'])
    expect(preferenceTrail(PREFERENCE_NAV_GROUPS, 'dashboard')).toEqual([])
  })

  it('adds Dashboard right after Appearance only when Dashboard moves into the nav', () => {
    expect(findPreferenceItem(preferenceNavGroups(false), 'dashboard')).toBeNull()
    expect(preferenceItemsInOrder(preferenceNavGroups(true)).map((item) => item.id).slice(0, 3)).toEqual(['theme', 'my-colors', 'dashboard'])
  })

  it('moves with the arrow keys across the heading without wrapping', () => {
    const groups = preferenceNavGroups(false)
    expect(movePreferenceItem(groups, 'my-colors', 1)).toBe('start-and-sign-out')
    expect(movePreferenceItem(groups, 'start-and-sign-out', -1)).toBe('my-colors')
    expect(movePreferenceItem(groups, 'theme', -1)).toBe('theme')
    expect(movePreferenceItem(groups, 'help-tours', 1)).toBe('help-tours')
    expect(movePreferenceItem(groups, 'ai-model', 'first')).toBe('theme')
    expect(movePreferenceItem(groups, 'theme', 'last')).toBe('help-tours')
  })
})

describe('task defaults', () => {
  it('starts on, with 2 business days', () => {
    expect(DEFAULT_TASK_DEFAULTS).toEqual({ assignToMeWhenNoStaff: true, dueInBusinessDays: 2 })
  })

  it('reads 1 to 30 whole days only', () => {
    expect(parseDueBusinessDays(' 2 ')).toBe(2)
    expect(parseDueBusinessDays('30')).toBe(30)
    expect(parseDueBusinessDays('0')).toBeNull()
    expect(parseDueBusinessDays('31')).toBeNull()
    expect(parseDueBusinessDays('2.5')).toBeNull()
    expect(parseDueBusinessDays('')).toBeNull()
  })

  it('skips Saturday and Sunday', () => {
    // Thursday Dec 10, 2026 + 2 business days = Monday Dec 14.
    expect(addBusinessDays(new Date(2026, 11, 10, 9), 2).getDate()).toBe(14)
    // Tuesday Dec 8 + 2 = Thursday Dec 10.
    expect(addBusinessDays(new Date(2026, 11, 8, 9), 2).getDate()).toBe(10)
    // Saturday Dec 12 + 1 = Monday Dec 14.
    expect(addBusinessDays(new Date(2026, 11, 12, 9), 1).getDate()).toBe(14)
  })

  it('is dirty only while a value differs from the saved one', () => {
    expect(taskDefaultsChanged(DEFAULT_TASK_DEFAULTS, { ...DEFAULT_TASK_DEFAULTS })).toBe(false)
    expect(taskDefaultsChanged(DEFAULT_TASK_DEFAULTS, { ...DEFAULT_TASK_DEFAULTS, dueInBusinessDays: 3 })).toBe(true)
  })
})
