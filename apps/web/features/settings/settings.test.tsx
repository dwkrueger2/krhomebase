// file: apps/web/features/settings/settings.test.tsx
/**
 * Tests for the Settings frame (plan `docs/08_Settings_Dashboard_Plan.md`, stage 1): which pages and cards each
 * viewer sees, the breadcrumb trail with a third step, and the page chosen from the address bar.
 * Run: `pnpm --dir apps/web run test` (or `pnpm --dir apps/web exec vitest run features/settings`).
 *
 * The tests render to text with `react-dom/server`, so effects do not run; the address bar is read in the page
 * hook's first state, which these tests reach by giving the test a stand-in `window.location`.
 */

import { afterEach, describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import type { ReactElement } from 'react'
import { buildBreadcrumbTrail, SECTION_SUB_PAGE_PARAMS } from '@/components/shell/navigation'
import { SectionPlaceContext, type SectionPlace } from '@/components/shell/shellNavigation'
import ApplicationSettingsPanel from '@/features/settings/components/ApplicationSettingsPanel.client'
import FirmSettingsPanel from '@/features/settings/components/FirmSettingsPanel.client'
import SettingsPanel from '@/features/settings/components/SettingsPanel.client'
import UserSettingsPanel from '@/features/settings/components/UserSettingsPanel.client'
import {
  APPLICATION_SETTINGS_PAGES,
  FIRM_SETTINGS_ALIASES,
  FIRM_SETTINGS_GROUPS,
  FIRM_SETTINGS_PAGES,
  SETTINGS_IT_CARDS,
  USER_SETTINGS_PAGES,
  visibleSettingsGroups,
  visibleSettingsPages,
} from '@/features/settings/settingsAreas'

/** Draws a panel as the frame would in the workspace, with `search` as the address bar's query. */
function renderInWorkspace(element: ReactElement, sectionId: SectionPlace['sectionId'], search = ''): string {
  const globals = globalThis as { window?: unknown }
  globals.window = { location: { search, href: `http://localhost/${search}` } }
  return renderToStaticMarkup(<SectionPlaceContext.Provider value={{ sectionId, place: 'workspace' }}>{element}</SectionPlaceContext.Provider>)
}

/** The ids of the tabs in a rendered tab strip, in order. */
function tabIds(html: string): string[] {
  return [...html.matchAll(/data-kr-element-menu-item="([^"]+)"/g)].map((match) => match[1]!)
}

/** The ids of a group's left nav items, in order (web patch 700). */
function navIds(html: string): string[] {
  return [...html.matchAll(/data-kr-element="settings-nav-item-([^"]+)"/g)].map((match) => match[1]!)
}

/** The id of the chosen left nav item. */
function chosenNavItem(html: string): string | undefined {
  return html.match(/aria-current="page"[^>]*data-kr-element="settings-nav-item-([^"]+)"/)?.[1]
}

/** The id of the selected tab. */
function selectedTab(html: string): string | undefined {
  return html.match(/aria-selected="true"[^>]*data-kr-element-menu-item="([^"]+)"/)?.[1]
}

afterEach(() => {
  delete (globalThis as { window?: unknown }).window
})

describe('Settings areas', () => {
  it('keeps the old address values for the pages the old app had', () => {
    expect(SECTION_SUB_PAGE_PARAMS).toEqual({
      'user-settings': 'userSettingsSection',
      'application-settings': 'applicationSettingsTab',
      'firm-settings': 'firmSettingsSection',
      // Billing part 7b: Reports' open report, the old Reports panel's `?report=`.
      reports: 'report',
      // Web patch 571, "Following a code": the lead to open (`?lead=L007`).
      leads: 'lead',
      // Web patch 625: whose tasks (the record panel's jumps).
      tasks: 'tasks',
      // Web patch 633: whose entries (the person card's Show more).
      communications: 'workstream',
      // Web patch 724: Clients & Contacts' tab.
      contacts: 'contactsView',
    })
    expect(USER_SETTINGS_PAGES.map((page) => page.id)).toEqual(['user-settings', 'dashboard-settings', 'employee-file'])
    for (const old of ['role-specifications', 'team-management', 'other-configuration', 'site-feedback']) {
      expect(APPLICATION_SETTINGS_PAGES.some((page) => page.id === old)).toBe(true)
    }
    // Users and Invites moved to Firm Settings → Users (Nov 12, 2026); its old tab name still opens it there.
    expect(FIRM_SETTINGS_ALIASES['user-management']).toBe('users')
    for (const old of ['profile', 'employee-policies', 'data-management', 'gpt-model-gateway', 'stripe-payment-configuration']) {
      expect(FIRM_SETTINGS_PAGES.some((page) => page.id === old)).toBe(true)
    }
    expect(FIRM_SETTINGS_ALIASES['stripe-dev-tests']).toBe('stripe-payment-configuration')
  })

  it('shows Users and the IT pages of Firm Settings (Data Import last) to a super admin only', () => {
    const superAdminPages = ['users', 'gpt-model-gateway', 'gpt-performance', 'spoken-guides', 'stripe-payment-configuration', 'it-overview', 'data-management']
    // Billing Rates (FB-0008) is read by everyone and saved by a super admin.
    expect(visibleSettingsPages(FIRM_SETTINGS_PAGES, false).map((page) => page.id)).toEqual(['profile', 'employee-policies', 'billing-rates', 'employee-documents'])
    expect(visibleSettingsPages(FIRM_SETTINGS_PAGES, true).map((page) => page.id).slice(4)).toEqual(superAdminPages)
  })

  it('groups Firm Settings into Firm and Firm IT, every page in exactly one group (web patch 700)', () => {
    const grouped = FIRM_SETTINGS_GROUPS.flatMap((group) => group.pageIds)
    expect(new Set(grouped).size).toBe(grouped.length)
    for (const page of FIRM_SETTINGS_PAGES) expect(grouped).toContain(page.id)
    expect(grouped).toContain('edit-user')
    const superAdmin = visibleSettingsGroups(FIRM_SETTINGS_GROUPS, visibleSettingsPages(FIRM_SETTINGS_PAGES, true))
    expect(superAdmin.map((group) => [group.label, group.pages.map((page) => page.id)])).toEqual([
      ['Firm', ['profile', 'employee-policies', 'billing-rates', 'employee-documents', 'users']],
      ['Firm IT', ['gpt-model-gateway', 'gpt-performance', 'spoken-guides', 'stripe-payment-configuration', 'it-overview', 'data-management']],
    ])
    // Anyone else: only the Firm group, with no Firm IT tab at all.
    expect(visibleSettingsGroups(FIRM_SETTINGS_GROUPS, visibleSettingsPages(FIRM_SETTINGS_PAGES, false)).map((group) => group.id)).toEqual(['firm'])
  })

  it('keeps the old ids of the three IT cards, with GPT Performance Reports and IT Overview after them', () => {
    expect(SETTINGS_IT_CARDS.map((card) => card.krId)).toEqual([
      'FirmSettingsMenu-option-data-management',
      'firm-settings-gpt-model-gateway-card',
      'firm-settings-gpt-performance-card',
      'firm-settings-stripe-payment-configuration-card',
      'firm-settings-it-overview-card',
    ])
  })
})

describe('buildBreadcrumbTrail', () => {
  it('adds the page inside a section as a third step, with the earlier steps opening their sections', () => {
    expect(buildBreadcrumbTrail('firm-settings', undefined, 'Firm Profile')).toEqual([
      { label: 'Settings', sectionId: 'settings' },
      { label: 'Firm Settings', sectionId: 'firm-settings' },
      { label: 'Firm Profile' },
    ])
    expect(buildBreadcrumbTrail('settings')).toEqual([{ label: 'Settings', sectionId: 'settings' }])
    expect(buildBreadcrumbTrail('leads', undefined, null)).toEqual([{ label: 'LeadStream', sectionId: 'leads' }])
  })
})

describe('Settings landing page', () => {
  it('shows User and Firm Settings, without Application Settings or the IT cards, to anyone but a super admin', () => {
    const html = renderToStaticMarkup(<SettingsPanel />)
    expect(html).toContain('data-kr-id="settings-choice-user-settings"')
    expect(html).toContain('data-kr-id="settings-choice-firm-settings"')
    expect(html).not.toContain('settings-choice-application-settings')
    expect(html).not.toContain('FirmSettingsMenu-option-data-management')
    expect(html).not.toContain('firm-settings-it-overview-card')
    expect(html).not.toContain('settings-it-card-grid')
  })

  it('shows a super admin the Application Settings card and the IT cards, IT Overview among them', () => {
    const html = renderToStaticMarkup(<SettingsPanel isSuperAdmin />)
    expect(html).toContain('data-kr-id="settings-choice-application-settings"')
    for (const card of SETTINGS_IT_CARDS) expect(html).toContain(`data-kr-id="${card.krId}"`)
    expect(html).toContain('data-kr-action="open-stripe-payment-configuration-workspace"')
    expect(html).toContain('data-kr-element="settings-it-card-grid"')
    expect(html).toContain('data-kr-action="open-it-overview"')
  })
})

describe('Settings areas in the workspace', () => {
  it('opens the first page when the address names none, drawing the Preferences page it was given', () => {
    const html = renderInWorkspace(<UserSettingsPanel preferencesPage={<p data-kr-id="preferences-stand-in">prefs</p>} />, 'user-settings')
    expect(tabIds(html)).toEqual(['user-settings', 'dashboard-settings', 'employee-file'])
    expect(selectedTab(html)).toBe('user-settings')
    expect(html).toContain('data-kr-id="preferences-stand-in"')
  })

  it('shows the Employee File page it was given (a placeholder without one); the old Time Card address opens it (web patch 688)', () => {
    const employeeFile = renderInWorkspace(<UserSettingsPanel employeeFilePage={<p data-kr-id="employee-file-stand-in">file</p>} />, 'user-settings', '?userSettingsSection=employee-file')
    expect(employeeFile).toContain('data-kr-id="employee-file-stand-in"')
    expect(renderInWorkspace(<UserSettingsPanel />, 'user-settings', '?userSettingsSection=employee-file')).toContain('Not built yet: Settings port')
    const timeCard = renderInWorkspace(<UserSettingsPanel employeeFilePage={<p data-kr-id="employee-file-stand-in">file</p>} />, 'user-settings', '?userSettingsSection=time-card')
    expect(selectedTab(timeCard)).toBe('employee-file')
    expect(timeCard).toContain('data-kr-id="employee-file-stand-in"')
  })

  it('opens the page named in the address inside its group, reading the old Stripe alias', () => {
    const html = renderInWorkspace(<FirmSettingsPanel isSuperAdmin />, 'firm-settings', '?section=firm-settings&firmSettingsSection=stripe-dev-tests')
    expect(tabIds(html)).toEqual(['firm', 'firm-it'])
    expect(selectedTab(html)).toBe('firm-it')
    expect(navIds(html)).toEqual(['gpt-model-gateway', 'gpt-performance', 'spoken-guides', 'stripe-payment-configuration', 'it-overview', 'data-management'])
    expect(chosenNavItem(html)).toBe('stripe-payment-configuration')
    expect(html).toContain('data-kr-element="settings-section-nav"')
  })

  it('draws the GPT Performance Reports page it was given in Firm IT (web patch 700)', () => {
    const html = renderInWorkspace(
      <FirmSettingsPanel gptPerformance={<p data-kr-id="gpt-performance-stand-in">report</p>} isSuperAdmin />,
      'firm-settings',
      '?firmSettingsSection=gpt-performance',
    )
    expect(selectedTab(html)).toBe('firm-it')
    expect(chosenNavItem(html)).toBe('gpt-performance')
    expect(html).toContain('data-kr-id="gpt-performance-stand-in"')
  })

  it('falls back to the first page when the address names a page this person may not see', () => {
    const html = renderInWorkspace(<FirmSettingsPanel />, 'firm-settings', '?firmSettingsSection=stripe-payment-configuration')
    expect(tabIds(html)).toEqual(['firm'])
    expect(navIds(html)).toEqual(['profile', 'employee-policies', 'billing-rates', 'employee-documents'])
    expect(selectedTab(html)).toBe('firm')
    expect(chosenNavItem(html)).toBe('profile')
  })

  it('draws the finished Outside Tools page for a super admin, and a notice for anyone else', () => {
    const html = renderInWorkspace(
      <ApplicationSettingsPanel isSuperAdmin outsideTools={<p data-kr-id="outside-tools-stand-in">tools</p>} />,
      'application-settings',
      '?applicationSettingsTab=outside-tools',
    )
    expect(selectedTab(html)).toBe('outside-tools')
    expect(html).toContain('data-kr-id="outside-tools-stand-in"')
    const notice = renderInWorkspace(<ApplicationSettingsPanel />, 'application-settings', '?applicationSettingsTab=outside-tools')
    expect(notice).toContain('Application Settings require the Super Admin role.')
    expect(notice).not.toContain('outside-tools-stand-in')
  })

  it('leaves the address alone in a pop-out: the first page opens whatever the address says', () => {
    const globals = globalThis as { window?: unknown }
    globals.window = { location: { search: '?firmSettingsSection=employee-policies', href: 'http://localhost/' } }
    const html = renderToStaticMarkup(
      <SectionPlaceContext.Provider value={{ sectionId: 'firm-settings', place: 'popout' }}>
        <FirmSettingsPanel />
      </SectionPlaceContext.Provider>,
    )
    expect(selectedTab(html)).toBe('firm')
    expect(chosenNavItem(html)).toBe('profile')
  })
})
