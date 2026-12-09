'use client'
// file: apps/test/user-settings/UserSettingsMockupPage.client.tsx
/**
 * Development only (the requester, Dec 8, 2026: "User Settings Preferences is getting to be a pretty long list. I think
 * we need a Nav Panel for the section. We already have a menu across the top … We can move Time Card to the Employee
 * File Contact card. Propose a mockup design and put it on the test route."). The page at `/test/user-settings` under
 * `pnpm dev` (door: `apps/web/app/test/user-settings/page.tsx`).
 *
 * What it draws, top to bottom:
 *
 * 1. **Title band** with the page's switches: Light or Dark, the nav's mode (one section at a time, or the whole list
 *    with jump links), where Dashboard goes (top tab, or a nav section) and the width (the window, or a 390px phone).
 * 2. **Proposal and decisions:** what changes, and the choices the requester makes before it is built.
 * 3. **The mockup:** User Settings as it would be, with the Menu Style One tab strip across the top (`MenuStyleOne`,
 *    the real one; it only switches tabs) holding Preferences, Dashboard (unless it moves into the nav) and Employee
 *    File, and no Time Card tab. Preferences is `PreferencesNavLayout` (nav panel and the chosen item's cards); Dashboard
 *    is its stand-in; Employee File is `EmployeeFileMock` (the real contact card header with a sample person, a Time
 *    Card strip at its foot, and the documents).
 *
 * Nothing on this page reaches the API: every section is a stand-in with local state and sample data
 * (`PreferenceSectionMocks`, `TaskDefaultsMock`, `EmployeeFileMock`). The real components reused are only drawing
 * parts: `MenuStyleOne`, `KRModuleCard`, `KRHomebaseIcon`, `U6ConfirmationDialog`, `PREFERENCE_SECTION_BAR`, the
 * unsaved-changes reporter (`UnsavedChangesContext`, `useReportUnsavedChanges`) and the contact card's header
 * (`IndividualSummaryDetails`, `ContactIdentityPhotoColumn`), given a sample person and no camera, so it reads nothing.
 *
 * Unsaved changes: Task defaults reports its draft; while it has one, a tab, a nav section (in one-section mode) or a
 * mode switch asks "Leave without saving?" (Leave, Stay) in `U6ConfirmationDialog`, as `SettingsAreaFrame` does.
 *
 * The tab shows the orange T (`useTestFavicon`), as on every `/test` page.
 */

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { U6ConfirmationDialog } from '@/components/dialogs/U6ConfirmationDialog.client'
import { KRModuleCard } from '@/components/ui/KRModuleCard.client'
import MenuStyleOne from '@/components/ui/MenuStyleOne.client'
import { UnsavedChangesContext, type UnsavedChangesReporter } from '@/components/ui/unsavedChanges.client'
import { useTestFavicon } from '@test/route/useTestFavicon.client'
import EmployeeFileMock from '@test/user-settings/EmployeeFileMock.client'
import { preferenceNavGroups } from '@test/user-settings/preferencesNav'
import PreferencesNavLayout from '@test/user-settings/PreferencesNavLayout.client'

/** Color, type, border, and general-esthetic utilities. */
const STYLES = {
  page: 'min-h-screen bg-(--kr-theme-shell-surface) font-(family-name:--kr-theme-font-body) text-(color:--kr-theme-text)',
  band: 'bg-(--kr-theme-brand-secondary) text-(color:--kr-theme-text-inverse)',
  title: 'm-0 text-[16px] font-[850]',
  note: 'm-0 text-[11px] text-(color:--kr-theme-text-inverse) opacity-80',
  link: 'text-(color:--kr-theme-text-inverse) underline',
  switchLabel: 'text-[10.5px] font-[800] uppercase tracking-[0.05em] text-(color:--kr-theme-text-inverse) opacity-80',
  switchButton: 'cursor-pointer rounded-[2px] border border-(--kr-theme-text-inverse) bg-transparent text-[11px] font-[700] text-(color:--kr-theme-text-inverse) transition-colors duration-100 enabled:hover:bg-(--kr-theme-text-inverse) enabled:hover:text-(color:--kr-theme-brand-secondary)',
  switchOn: 'cursor-default rounded-[2px] border border-(--kr-theme-text-inverse) bg-(--kr-theme-text-inverse) text-[11px] font-[800] text-(color:--kr-theme-brand-secondary)',
  item: 'text-[12px] leading-[1.35]',
  code: 'font-mono text-[11px]',
  strong: 'font-[800]',
  trail: 'm-0 text-[11px] text-(color:--kr-theme-text-muted)',
  frame: 'rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface)',
  frameLabel: 'm-0 text-[10.5px] font-[850] uppercase tracking-[0.06em] text-(color:--kr-theme-text-muted)',
  placeholder: 'm-0 text-[12px] text-(color:--kr-theme-text-muted)',
  // b1: ' border-red-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b2: ' border-blue-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b3: ' border-green-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b4: ' border-purple-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
} as const

// const b1 = STYLES.b1
// const b2 = STYLES.b2
// const b3 = STYLES.b3
// const b4 = STYLES.b4

/** Padding, spacing, display, and layout utilities. */
const LAYOUT_STYLES = {
  band: 'px-[12px] py-[8px] gap-[8px] flex flex-wrap items-center justify-between',
  bandText: 'gap-[2px] grid',
  switches: 'gap-x-[10px] gap-y-[4px] flex flex-wrap items-center',
  switch: 'gap-[3px] flex items-center',
  switchButton: 'px-[7px] h-[24px]',
  main: 'p-[10px] gap-[10px] grid max-w-[1280px]',
  // Proposal and decisions side by side on a desktop.
  briefs: 'gap-[8px] grid grid-cols-1 lg:grid-cols-2 items-start',
  list: 'm-0 pl-[16px] gap-[2px] grid',
  mockup: 'gap-[4px] grid',
  // The mockup's frame: the workspace panel (the real frame pads 8px, 36px on the right for the pop-out button).
  frame: 'p-[8px] min-w-0',
  framePhone: 'p-[6px] min-w-0 w-full max-w-[390px]',
} as const

/** The User Settings tabs in the proposal (Time Card is gone; Dashboard may move into the nav). */
type MockTabId = 'user-settings' | 'dashboard-settings' | 'employee-file'

/** A two-or-more-choice switch in the title band. */
function BandSwitch<T extends string>({ label, value, choices, onChange }: { label: string; value: T; choices: ReadonlyArray<{ id: T; label: string }>; onChange: (next: T) => void }) {
  return (
    <div aria-label={label} className={LAYOUT_STYLES.switch} role="group">
      <span className={STYLES.switchLabel}>{label}</span>
      {choices.map((choice) => (
        <button aria-pressed={value === choice.id} className={`${LAYOUT_STYLES.switchButton} ${value === choice.id ? STYLES.switchOn : STYLES.switchButton}`} key={choice.id} onClick={() => onChange(choice.id)} type="button">
          {choice.label}
        </button>
      ))}
    </div>
  )
}

/** See the file comment. */
export default function UserSettingsMockupPage() {
  useTestFavicon()
  const [theme, setTheme] = useState<'light' | 'dark'>('light')
  const [mode, setMode] = useState<'one' | 'list'>('one')
  const [dashboardPlace, setDashboardPlace] = useState<'tab' | 'nav'>('tab')
  const [width, setWidth] = useState<'window' | 'phone'>('window')
  const [tab, setTab] = useState<MockTabId>('user-settings')

  // Unsaved changes, as SettingsAreaFrame keeps them: the sections that report a draft, and the move waiting to ask.
  const unsavedRef = useRef(new Set<string>())
  const [pendingLeave, setPendingLeave] = useState<{ run: () => void } | null>(null)
  const reporter = useMemo<UnsavedChangesReporter>(
    () => ({
      report: (key, dirty) => {
        if (dirty) unsavedRef.current.add(key)
        else unsavedRef.current.delete(key)
      },
    }),
    [],
  )

  /** Runs a move at once, or after "Leave without saving?" while a section holds unsaved changes. */
  function guardLeave(leave: () => void): void {
    if (unsavedRef.current.size) setPendingLeave({ run: leave })
    else leave()
  }

  // The theme on `<html>` too (as the frame sets it), so dialogs drawn into the body follow it; put back when leaving.
  useEffect(() => {
    const root = document.documentElement
    const before = root.getAttribute('data-kr-theme')
    root.setAttribute('data-kr-theme', theme)
    return () => {
      if (before === null) root.removeAttribute('data-kr-theme')
      else root.setAttribute('data-kr-theme', before)
    }
  }, [theme])

  const dashboardInNav = dashboardPlace === 'nav'
  const groups = useMemo(() => preferenceNavGroups(dashboardInNav), [dashboardInNav])
  const phone = width === 'phone'

  // Dashboard's tab goes when Dashboard moves into the nav; a chosen tab that went falls back to Preferences.
  useEffect(() => {
    if (dashboardInNav && tab === 'dashboard-settings') setTab('user-settings')
  }, [dashboardInNav, tab])

  const tabs: Array<{ id: MockTabId; label: string; card: ReactNode }> = [
    {
      id: 'user-settings',
      label: 'Preferences',
      card: <PreferencesNavLayout groups={groups} guardLeave={guardLeave} mode={mode} onThemeChange={setTheme} phone={phone} theme={theme} />,
    },
    ...(dashboardInNav
      ? []
      : [
          {
            id: 'dashboard-settings' as const,
            label: 'Dashboard',
            card: (
              <KRModuleCard krId="mock-dashboard-tab" note="Unchanged in this proposal: the Dashboard page stays as it is today." title="Dashboard">
                <p className={STYLES.placeholder}>Today&apos;s Dashboard widgets page. Switch &ldquo;Dashboard&rdquo; to &ldquo;In the nav&rdquo; above to see it as a Preferences section instead.</p>
              </KRModuleCard>
            ),
          },
        ]),
    { id: 'employee-file', label: 'Employee File', card: <EmployeeFileMock /> },
  ]

  return (
    <div className={STYLES.page} data-kr-id="TestUserSettingsMockup" data-kr-theme={theme} data-kr-theme-scope="krhomebase">
      {/* Title band: what this page is, the way back to /test and the mockup's switches */}
      <header className={`${LAYOUT_STYLES.band} ${STYLES.band}`}>
        <div className={LAYOUT_STYLES.bandText}>
          <h1 className={STYLES.title}>User Settings with a section nav (mockup)</h1>
          <p className={STYLES.note}>
            Development only (pnpm dev). Nothing on this page saves: every section is a stand-in with sample data. ·{' '}
            <a className={STYLES.link} href="/test">
              Back to /test
            </a>
          </p>
        </div>
        <div className={LAYOUT_STYLES.switches}>
          <BandSwitch choices={[{ id: 'light', label: 'Light' }, { id: 'dark', label: 'Dark' }]} label="Theme" onChange={setTheme} value={theme} />
          <BandSwitch choices={[{ id: 'one', label: 'One section' }, { id: 'list', label: 'Whole list' }]} label="Nav" onChange={(next) => guardLeave(() => setMode(next))} value={mode} />
          <BandSwitch choices={[{ id: 'tab', label: 'Top tab' }, { id: 'nav', label: 'In the nav' }]} label="Dashboard" onChange={(next) => guardLeave(() => setDashboardPlace(next))} value={dashboardPlace} />
          <BandSwitch choices={[{ id: 'window', label: 'Window' }, { id: 'phone', label: 'Phone 390' }]} label="Width" onChange={setWidth} value={width} />
        </div>
      </header>

      <main className={LAYOUT_STYLES.main}>
        {/* Proposal and the requester's decisions */}
        <div className={LAYOUT_STYLES.briefs}>
          <KRModuleCard krId="mock-proposal" note="The requester, Dec 8, 2026." title="Proposal">
            <ul className={LAYOUT_STYLES.list}>
              <li className={STYLES.item}>
                <span className={STYLES.strong}>The tabs across the top stay</span> (Menu Style One): Preferences, Dashboard, Employee File. <span className={STYLES.strong}>Time Card is no longer a tab.</span>
              </li>
              <li className={STYLES.item}>
                <span className={STYLES.strong}>Preferences gets a left nav</span> (184px). <span className={STYLES.strong}>Appearance</span> is the one heading, with Theme and text size and My colors indented under it; then Starting page and logout, WorkStream (its view and tags cards together), Tasks (Task Settings and Task defaults together, still two cards), AI model and Help tours, with no headings. The chosen item has the same 3px Identifier Blue bar as each Preferences card. Arrow keys move in the nav. Under 768px the nav is one select above the cards.
              </li>
              <li className={STYLES.item}>
                <span className={STYLES.strong}>Today&apos;s Preferences card splits:</span> Light or Dark joins the firm theme and text size; Starting page and Auto logout time become their own section. Each section keeps its own save, as each card does today.
              </li>
              <li className={STYLES.item}>
                <span className={STYLES.strong}>New: Tasks → Task defaults</span> for AI-suggested tasks: assign to me when the note names no staff member (on), due in N business days when the note gives no date (2). It follows the Unsaved Changes Standard.
              </li>
              <li className={STYLES.item}>
                <span className={STYLES.strong}>Employee File</span>: today&apos;s contact card (the real <span className={STYLES.code}>person-summary-card</span> header, with a sample person), and at its foot a Time Card strip (pay period, hours so far, clocked in, Open my time card); documents below.
              </li>
            </ul>
          </KRModuleCard>
          <KRModuleCard krId="mock-decisions" note="Use the switches in the band above to compare." title="Decisions for the requester">
            <ol className={LAYOUT_STYLES.list}>
              <li className={STYLES.item}>
                <span className={STYLES.strong}>Grouping (your second pass, Dec 8):</span> only Appearance keeps a heading; WorkStream and Tasks are one nav item each, showing their two cards. Say if any other item should join or split.
              </li>
              <li className={STYLES.item}>
                <span className={STYLES.strong}>Nav mode:</span> one section at a time (shorter page; leaving a changed section asks) or the whole list with jump links (today&apos;s page, easier to scan).
              </li>
              <li className={STYLES.item}>
                <span className={STYLES.strong}>Dashboard:</span> keep its top tab, or move it into the nav (then the top row is only Preferences and Employee File).
              </li>
              <li className={STYLES.item}>
                <span className={STYLES.strong}>Phone:</span> a select with groups above the section (shown), or a row of section chips.
              </li>
              <li className={STYLES.item}>
                <span className={STYLES.strong}>Address:</span> a new <span className={STYLES.code}>preferencesSection=</span> so a link and Back or Forward open a section; the old <span className={STYLES.code}>userSettingsSection=time-card</span> link would open Employee File.
              </li>
              <li className={STYLES.item}>
                <span className={STYLES.strong}>First section shown:</span> always Appearance, or the last one the person used (a preference).
              </li>
              <li className={STYLES.item}>
                <span className={STYLES.strong}>Time Card strip:</span> show the period, hours and clocked-in state (one Attendance read when the page opens), or only the button.
              </li>
              <li className={STYLES.item}>
                <span className={STYLES.strong}>Task defaults:</span> business days skip weekends only, or firm holidays too (Employee Policies); and the limit 1 to 30 days.
              </li>
            </ol>
          </KRModuleCard>
        </div>

        {/* The mockup: User Settings as proposed */}
        <section aria-label="User Settings mockup" className={LAYOUT_STYLES.mockup}>
          <h2 className={STYLES.frameLabel}>Mockup</h2>
          <p className={STYLES.trail}>Settings / User Settings / {tabs.find((each) => each.id === tab)?.label ?? 'Preferences'}</p>
          <div className={`${phone ? LAYOUT_STYLES.framePhone : LAYOUT_STYLES.frame} ${STYLES.frame}`} data-kr-element="user-settings-mockup-frame">
            <UnsavedChangesContext.Provider value={reporter}>
              <MenuStyleOne
                props={{
                  items: tabs,
                  activeItemId: tab,
                  onActiveItemChange: (itemId) => {
                    if (itemId !== tab) guardLeave(() => setTab(itemId as MockTabId))
                  },
                  ariaLabel: 'User Settings pages (mockup)',
                  idPrefix: 'UserSettingsMockup',
                  menuKrId: 'UserSettingsMockup-tabs',
                }}
              />
            </UnsavedChangesContext.Provider>
          </div>
        </section>
      </main>

      {/* Leave without saving? (Leave, Stay): asked before a move would drop the Task defaults draft */}
      <U6ConfirmationDialog
        cancelLabel="Stay"
        confirmLabel="Leave"
        description="Task defaults has changes that are not saved. Leave it and discard them?"
        onCancel={() => setPendingLeave(null)}
        onConfirm={() => {
          unsavedRef.current.clear()
          pendingLeave?.run()
          setPendingLeave(null)
        }}
        open={pendingLeave !== null}
        title="Leave without saving?"
      />
    </div>
  )
}
