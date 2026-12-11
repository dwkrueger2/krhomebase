// file: apps/web/features/preferences/preferences.test.tsx
/**
 * Tests for the preferences area (Settings plan, stage 2): the Preferences page draws the person's saved choices,
 * the frame takes its theme and first section from the provider, and the idle logout's timing rules.
 * Run: `pnpm --dir apps/web exec vitest run features/preferences`.
 *
 * Rendering is to text with `react-dom/server`, so effects and saves do not run here; the API side of a save is
 * tested in `apps/api/src/features/preferences/preferences.test.ts`.
 */

import type { ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { UserPreferencesData } from '@krhomebase/contracts'
import ApplicationShell from '@/components/shell/ApplicationShell.client'
import { idleStatus } from '@/components/shell/IdleLogoutMonitor.client'
import { SHELL_NAV_ITEMS, type ShellSectionId } from '@/components/shell/navigation'
import PreferenceFieldsCard from '@/features/preferences/components/PreferenceFieldsCard.client'
import PreferencesPage from '@/features/preferences/components/PreferencesPage.client'
import TaskDefaultsCard from '@/features/preferences/components/TaskDefaultsCard.client'
import { clockWords, readClockText } from '@/features/preferences/components/TimerAutoPauseCard.client'
import { choosePreferenceItem, findPreferenceItem, movePreferenceItem, PREFERENCE_NAV_GROUPS, preferenceItemsInOrder, preferenceTrail, takeRequestedPreferenceItem } from '@/features/preferences/preferencesNav'
import { addBusinessDays, assignedWords, parseDueBusinessDays, staffName, taskDefaultsChanged, taskDefaultsDraft, taskDefaultsPeopleProblem } from '@/features/preferences/taskDefaults'
import type { SuggestedTaskDefaultsPreference } from '@krhomebase/contracts'
import { PreferencesProvider } from '@/features/preferences/PreferencesProvider.client'
import { AUTH_ERROR_MESSAGES, AUTH_NOTICE_CODES } from '@/features/auth/authErrors'

const SAVED: UserPreferencesData = { preferences: { theme: 'dark', autoLogoutMinutes: 15, startingSection: 'timekeeping', dashboardWidgets: {}, teamStatusRoster: [], personalTheme: { themeId: 'firm-default', density: 'compact', light: {}, dark: {} }, workstreamTypes: [], workstreamTagPrefixes: { client: '@@', entity: '$$', person: '!!', matter: '##' }, workstreamContactTags: { contact: '++', newContact: '+++' }, assignCreatorByDefault: true, suggestedTaskDefaults: { assignWhenNoStaff: 'me', assignUserIds: [], dueInBusinessDays: 2 }, timerAutoPause: { afterHours: 8, atClock: '02:30', onSignOut: false }, aiModelCode: null, billingNoteContext: { pastBilling: true, workstreamMonths: 'none' }, trainer: { enabled: null, skipHintSeen: false, tours: {} } }, updatedAt: '2026-11-11T20:00:00.000Z' }
const USER = { displayName: 'Test Person', firmName: 'Test Firm', avatarInitials: 'TP' }
const PANELS = Object.fromEntries(SHELL_NAV_ITEMS.map((item) => [item.id, <p key={item.id}>panel-{item.id}</p>])) as Record<ShellSectionId, ReactNode>

/** The value shown by a `<select>` in rendered text: the option marked selected. */
function selected(html: string, id: string): string | undefined {
  const select = html.match(new RegExp(`<select[^>]*id="${id}"[^>]*>(.*?)</select>`))?.[1] ?? ''
  return select.match(/<option[^>]*selected=""[^>]*>([^<]*)</)?.[1]
}

describe('Preferences page', () => {
  it("draws the person's saved Light or Dark, starting page and auto logout time, with no actions until something changes", () => {
    const html = renderToStaticMarkup(
      <PreferencesProvider initial={SAVED}>
        <PreferenceFieldsCard part="light-or-dark" />
        <PreferenceFieldsCard part="start-and-sign-out" />
      </PreferencesProvider>,
    )
    expect(selected(html, 'user-preferences-theme')).toBe('Dark')
    expect(selected(html, 'user-preferences-starting-page')).toBe('Attendance')
    expect(selected(html, 'user-preferences-auto-logout')).toBe('15 minutes')
    expect(html).not.toContain('Save changes')
    expect(html).toContain('data-kr-element="user-preferences-auto-logout-row"')
    expect(html).toContain('data-kr-id="user-light-or-dark-KRModuleCard"')
  })

  it('opens on Theme and text size: the nav with Appearance as its one heading, then the item\'s two cards (web patch 688)', () => {
    const html = renderToStaticMarkup(
      <PreferencesProvider initial={SAVED}>
        <PreferencesPage />
      </PreferencesProvider>,
    )
    expect(html).toContain('data-kr-element="preferences-section-nav"')
    expect(html.match(/<h3[^>]*>[^<]*<\/h3>/g)?.join('')).toContain('Appearance')
    expect(html).toContain('data-kr-element="preferences-item-theme"')
    expect(html).toContain('data-kr-id="user-light-or-dark-KRModuleCard"')
    expect(html).toContain('data-kr-id="ThemeSelector"')
    // My colors' ledger is another item.
    expect(html).not.toContain('data-kr-id="ThemeTokenLedger"')
    expect(html).toContain('aria-current="page"')
  })
})

describe('Preferences nav (web patch 688)', () => {
  it('lists every item once and every card once', () => {
    const ids = preferenceItemsInOrder().map((item) => item.id)
    expect(new Set(ids).size).toBe(ids.length)
    const cards = preferenceItemsInOrder().flatMap((item) => item.cards)
    expect(new Set(cards).size).toBe(cards.length)
    expect(cards).toHaveLength(13) // 13 since web patch 701 (AI keys)
  })

  it('has Timers with the open timers and Auto-pause (web patch 692), and shows an item asked for from elsewhere once', () => {
    expect(findPreferenceItem('timers')?.item.cards).toEqual(['timer-notes', 'timer-auto-pause'])
    expect(preferenceTrail('timers')).toEqual(['Timers'])
    choosePreferenceItem('timers')
    expect([takeRequestedPreferenceItem(), takeRequestedPreferenceItem()]).toEqual(['timers', null])
  })

  it('reads the auto-pause time of day as typed', () => {
    expect(['2:30 am', '2:30a', '0230', '14:30', '2 pm', '12:05 a.m.'].map(readClockText)).toEqual(['02:30', '02:30', '02:30', '14:30', '14:00', '00:05'])
    expect(['25:00', '13 pm', '2:75', 'soon', ''].map(readClockText)).toEqual([null, null, null, null, null])
    expect(['02:30', '14:00', '00:05'].map(clockWords)).toEqual(['2:30 AM', '2:00 PM', '12:05 AM'])
  })

  it('has Appearance as its only heading, and WorkStream and Tasks as one item each with their two cards', () => {
    expect(PREFERENCE_NAV_GROUPS.filter((group) => group.label).map((group) => group.label)).toEqual(['Appearance'])
    expect(findPreferenceItem('workstream')?.item.cards).toEqual(['workstream-view', 'workstream-tags'])
    expect(findPreferenceItem('tasks')?.item.cards).toEqual(['task-settings', 'task-defaults'])
    expect(preferenceTrail('my-colors')).toEqual(['Appearance', 'My colors'])
    expect(preferenceTrail('tasks')).toEqual(['Tasks'])
  })

  it('moves with the arrow keys across the heading without wrapping', () => {
    expect(movePreferenceItem('my-colors', 1)).toBe('start-and-sign-out')
    expect(movePreferenceItem('start-and-sign-out', -1)).toBe('my-colors')
    expect(movePreferenceItem('theme', -1)).toBe('theme')
    expect(movePreferenceItem('help-tours', 1)).toBe('help-tours')
    expect(movePreferenceItem('ai-model', 'first')).toBe('theme')
    expect(movePreferenceItem('theme', 'last')).toBe('help-tours')
  })
})

describe('Task defaults (web patch 688)', () => {
  it('reads 1 to 30 whole days only', () => {
    expect(parseDueBusinessDays(' 2 ')).toBe(2)
    expect(parseDueBusinessDays('30')).toBe(30)
    expect(parseDueBusinessDays('0')).toBeNull()
    expect(parseDueBusinessDays('31')).toBeNull()
    expect(parseDueBusinessDays('2.5')).toBeNull()
  })

  it('skips Saturday and Sunday', () => {
    expect(addBusinessDays(new Date(2026, 11, 10, 9), 2).getDate()).toBe(14)
    expect(addBusinessDays(new Date(2026, 11, 12, 9), 1).getDate()).toBe(14)
  })

  it('is dirty only while a value differs from the saved one', () => {
    const saved: SuggestedTaskDefaultsPreference = { assignWhenNoStaff: 'users', assignUserIds: ['u-1', 'u-2'], dueInBusinessDays: 2 }
    expect(taskDefaultsChanged(saved, { ...saved, assignUserIds: ['u-1', 'u-2'] })).toBe(false)
    expect(taskDefaultsChanged(saved, { ...saved, dueInBusinessDays: 3 })).toBe(true)
    expect(taskDefaultsChanged(saved, { ...saved, assignUserIds: ['u-2', 'u-1'] })).toBe(true)
    expect(taskDefaultsChanged(saved, { ...saved, assignWhenNoStaff: 'task-default' })).toBe(true)
  })

  it('keeps the people only with These people, and asks for at least one', () => {
    expect(taskDefaultsDraft('me', ['u-1'], 2)).toEqual({ assignWhenNoStaff: 'me', assignUserIds: [], dueInBusinessDays: 2 })
    expect(taskDefaultsDraft('users', ['u-1', 'u-2'], 4)).toEqual({ assignWhenNoStaff: 'users', assignUserIds: ['u-1', 'u-2'], dueInBusinessDays: 4 })
    expect(taskDefaultsPeopleProblem('users', [])).toBe('Choose at least one person, or another choice.')
    expect(taskDefaultsPeopleProblem('users', ['u-1'])).toBeNull()
    expect(taskDefaultsPeopleProblem('task-default', [])).toBeNull()
  })

  it('draws the three choices, a chip for each saved person and the Add list', () => {
    const chosen: UserPreferencesData = { ...SAVED, preferences: { ...SAVED.preferences, assignCreatorByDefault: false, suggestedTaskDefaults: { assignWhenNoStaff: 'users', assignUserIds: ['u-1', 'u-2'], dueInBusinessDays: 3 } } }
    const html = renderToStaticMarkup(
      <PreferencesProvider initial={chosen}>
        <TaskDefaultsCard />
      </PreferencesProvider>,
    )
    expect(html).toContain('data-kr-id="user-task-defaults-KRModuleCard"')
    expect(html).toContain('When the note names no staff member, assign the task to')
    expect(html).toContain('These people')
    expect(html).toContain('My task default (nobody, from Task Settings)')
    expect(html.match(/data-kr-element="task-defaults-person"/g)).toHaveLength(2)
    expect(html).toContain('data-kr-element="task-defaults-add-person"')
    expect(html).toContain('Add another person...')
  })

  it('names the people and the task default in the sample', () => {
    const staff = [
      { id: 'u-1', label: 'AB - Ann Bell', displayName: 'Ann Bell', staffCode: 'AB' },
      { id: 'u-2', label: 'Cy Dunn', displayName: 'Cy Dunn', staffCode: null },
    ]
    expect(staffName('u-1', staff)).toBe('AB · Ann Bell')
    expect(staffName('u-9', staff)).toBe('A user no longer listed')
    expect(assignedWords(taskDefaultsDraft('users', ['u-1', 'u-2'], 2), staff, true)).toBe('Ann Bell, Cy Dunn')
    expect(assignedWords(taskDefaultsDraft('task-default', [], 2), staff, false)).toBe('nobody yet (your Task Settings)')
    expect(assignedWords(taskDefaultsDraft('me', [], 2), staff, false)).toBe('you')
  })
})

describe('the frame with preferences', () => {
  it('draws the dark theme and opens on the starting section', () => {
    const html = renderToStaticMarkup(
      <PreferencesProvider initial={SAVED}>
        <ApplicationShell user={USER} panels={PANELS} versionLabel="v9.9.9 p999" />
      </PreferencesProvider>,
    )
    expect(html).toContain('data-kr-theme="dark"')
    // The workspace names the starting section at once; its panel is drawn after the address is read (web patch 702).
    expect(html).toContain('data-kr-id="WorkingPanel-timekeeping"')
  })

  it('uses the light theme and the Dashboard without a provider', () => {
    const html = renderToStaticMarkup(<ApplicationShell user={USER} panels={PANELS} versionLabel="v9.9.9 p999" />)
    expect(html).toContain('data-kr-theme="light"')
    expect(html).toContain('data-kr-id="WorkingPanel-dashboard"')
  })
})

describe('idle logout timing', () => {
  const minute = 60_000
  it('stays quiet until 5 minutes before the limit, then counts down the whole minutes left', () => {
    expect(idleStatus(54 * minute, 60)).toEqual({ state: 'active' })
    expect(idleStatus(55 * minute, 60)).toEqual({ state: 'warning', minutesLeft: 5 })
    expect(idleStatus(59.5 * minute, 60)).toEqual({ state: 'warning', minutesLeft: 1 })
    expect(idleStatus(60 * minute, 60)).toEqual({ state: 'timeout' })
  })

  it('warns at 10 minutes for the 15-minute choice, as the old app did', () => {
    expect(idleStatus(9 * minute, 15)).toEqual({ state: 'active' })
    expect(idleStatus(10 * minute, 15)).toEqual({ state: 'warning', minutesLeft: 5 })
  })

  it('sends the person to a login notice that says why', () => {
    expect(AUTH_NOTICE_CODES).toContain('idle_timeout')
    expect(AUTH_ERROR_MESSAGES.idle_timeout).toMatch(/without activity/)
  })
})

describe('Task Settings (plan 10, stage 5, D20)', () => {
  it('says what a new task does for each choice', async () => {
    const { taskAssignHint } = await import('@/features/preferences/components/TaskPreferencesCard.client')
    expect(taskAssignHint(true)).toMatch(/assigned to you/)
    expect(taskAssignHint(false)).toMatch(/unassigned/)
  })
})

describe('WorkStream view preference (Nov 13, 2026)', () => {
  it('ticking All or unticking the last type means All; types keep the standard order', async () => {
    const { nextWorkstreamTypes } = await import('@/features/preferences/components/WorkstreamPreferencesCard.client')
    expect(nextWorkstreamTypes([], 'Notes', true)).toEqual(['Notes'])
    expect(nextWorkstreamTypes(['Notes'], 'PhoneCalls', true)).toEqual(['PhoneCalls', 'Notes'])
    expect(nextWorkstreamTypes(['Notes'], 'Notes', false)).toEqual([])
    expect(nextWorkstreamTypes(['Notes', 'WIP'], 'all', true)).toEqual([])
  })
})

describe('WorkStream tags (web patch 636)', () => {
  it('shows six boxes in one row, ++ and +++ the last two (web patch 637)', async () => {
    const { default: WorkstreamTagPreferencesCard } = await import('@/features/preferences/components/WorkstreamTagPreferencesCard.client')
    const html = renderToStaticMarkup(<WorkstreamTagPreferencesCard />)
    expect(html.match(/<input/g)).toHaveLength(6)
    expect(html).toMatch(/workstream-tag-prefix-contact"[^>]*value="\+\+"/)
    expect(html).toMatch(/workstream-tag-prefix-newContact"[^>]*value="\+\+\+"/)
    expect(html).not.toContain('role="alert"')
  })
})
