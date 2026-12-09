'use client'
// file: apps/test/user-settings/PreferenceSectionMocks.client.tsx
/**
 * Development only (the requester, Dec 8, 2026). Static stand-ins for the sections of User Settings → Preferences, as
 * they would read in the proposed nav: one card per section (a nav item shows one or more), each with the 3px
 * section bar (`PREFERENCE_SECTION_BAR`) and a "Mockup, not saved" tag. Every control here holds local state only; nothing calls the API, so the mockup never
 * writes the live database. The words and choices are copied from the real cards in `apps/web/features/preferences/
 * components/` (Preferences, Theme, WorkStream view, WorkStream tags, Task Settings, AI model, Help tours) and
 * `DashboardPreferencesPage`; model names, tour names and widgets are made-up samples.
 *
 * The one change in content the nav brings: today's Preferences card holds Theme (Light or Dark), Starting page and
 * Auto logout time together. In the proposal Light or Dark joins the firm theme and text size under Appearance → Theme
 * and text size, and Starting page and Auto logout time become their own section.
 *
 * Task defaults, the new section, is its own file (`TaskDefaultsMock.client.tsx`), because it follows the Unsaved
 * Changes Standard.
 *
 * @returns `PreferenceSectionMock`, which draws one section by its id.
 */

import { useState, type ReactNode } from 'react'
import { DEFAULT_WORKSTREAM_CONTACT_TAGS, DEFAULT_WORKSTREAM_TAG_PREFIXES, WORKSTREAM_SUBGROUP_LABELS, WORKSTREAM_SUBGROUPS, type WorkstreamSubgroup } from '@krhomebase/contracts'
import { KRModuleCard } from '@/components/ui/KRModuleCard.client'
import { PREFERENCE_SECTION_BAR } from '@/features/preferences/components/preferenceSectionStyles'
import type { PreferenceSectionId } from '@test/user-settings/preferencesNav'
import TaskDefaultsMock from '@test/user-settings/TaskDefaultsMock.client'

/** Color, type, border, and general-esthetic utilities. */
const STYLES = {
  label: 'text-[12px] font-[780] text-(color:--kr-theme-text-muted)',
  select:
    'px-[3px] py-[2px] min-w-0 w-full rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) text-[13px] text-(color:--kr-theme-text) outline-none focus:border-(--kr-theme-brand-primary-active)',
  help: 'text-[11px] text-(color:--kr-theme-text-muted)',
  hint: 'm-0 text-[11px] text-(color:--kr-theme-text-muted)',
  choice: 'cursor-pointer text-[12.5px] text-(color:--kr-theme-text)',
  mockTag: 'rounded-[2px] border border-dashed border-(--kr-theme-line) text-[10.5px] font-[700] text-(color:--kr-theme-text-muted)',
  tagLabel: 'text-[12px] font-semibold text-(color:--kr-theme-text)',
  tagField: 'px-[4px] py-[2px] h-[22px] w-[52px] rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) font-mono text-[12.5px] text-(color:--kr-theme-text)',
  swatch: 'size-[16px] rounded-[2px] border border-(--kr-theme-line)',
  colorName: 'text-[12px] text-(color:--kr-theme-text)',
  colorValue: 'font-mono text-[11px] text-(color:--kr-theme-text-muted)',
  table: 'w-full border-collapse text-[12px] leading-tight text-(color:--kr-theme-text)',
  th: 'border-b border-(--kr-theme-line) bg-(--kr-theme-muted-surface) text-left text-[11px] font-bold',
  row: 'border-b border-(--kr-theme-line)',
  play: 'border-0 bg-transparent p-0 text-left text-[12px] font-semibold text-(color:--kr-theme-accent2) cursor-not-allowed',
  codeChip: 'rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-muted-surface) font-mono text-[11px] font-bold',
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
  form: 'gap-[3px] grid',
  // Label, field, help on one row (the real Preferences card's row).
  row: 'gap-x-[3px] gap-y-[2px] grid grid-cols-1 md:grid-cols-[120px_minmax(0,260px)_minmax(0,1fr)] items-center',
  body: 'gap-[4px] grid',
  choicesRow: 'gap-x-[10px] gap-y-[3px] flex flex-wrap items-center',
  choice: 'gap-[3px] inline-flex items-center justify-self-start',
  mockTag: 'px-[4px] py-[1px]',
  colors: 'gap-x-[10px] gap-y-[3px] grid grid-cols-1 md:grid-cols-2',
  color: 'gap-[4px] flex items-center',
  table: 'w-full max-w-[640px]',
  cell: 'px-[4px] py-[1px]',
  codeChip: 'px-[3px] mr-[3px]',
} as const

/** The tag every mock card carries in its header. */
function MockTag() {
  return <span className={`${LAYOUT_STYLES.mockTag} ${STYLES.mockTag}`}>Mockup, not saved</span>
}

/** One mock card: the real card's frame (KRModuleCard with the section bar). */
function MockCard({ krId, title, note, children }: { krId: string; title: string; note: string; children: ReactNode }) {
  return (
    <KRModuleCard actions={<MockTag />} className={PREFERENCE_SECTION_BAR} component="PreferenceSectionMock" krId={krId} note={note} title={title}>
      {children}
    </KRModuleCard>
  )
}

/** Appearance → Theme and text size: Light or Dark (from today's Preferences card), firm theme and text size. */
function ThemeSectionMock({ theme, onThemeChange }: { theme: 'light' | 'dark'; onThemeChange: (theme: 'light' | 'dark') => void }) {
  const [firmTheme, setFirmTheme] = useState('firm-default')
  const [textSize, setTextSize] = useState('compact')
  return (
    <MockCard krId="mock-theme" note="Light or Dark now sits with the firm theme and text size. Light or Dark here changes this test page." title="Theme and text size">
      <div className={LAYOUT_STYLES.form}>
        {/* Light or Dark row: moved here from today's Preferences card */}
        <div className={LAYOUT_STYLES.row} data-kr-element="mock-theme-mode-row">
          <label className={STYLES.label} htmlFor="mock-theme-mode">
            Theme
          </label>
          <select className={STYLES.select} id="mock-theme-mode" onChange={(event) => onThemeChange(event.target.value === 'dark' ? 'dark' : 'light')} value={theme}>
            <option value="light">Light</option>
            <option value="dark">Dark</option>
          </select>
          <span className={STYLES.help}>Printing always uses the light theme.</span>
        </div>
        {/* Firm theme row: today the top of the Theme card */}
        <div className={LAYOUT_STYLES.row} data-kr-element="mock-firm-theme-row">
          <label className={STYLES.label} htmlFor="mock-firm-theme">
            Firm theme
          </label>
          <select className={STYLES.select} id="mock-firm-theme" onChange={(event) => setFirmTheme(event.target.value)} value={firmTheme}>
            <option value="firm-default">Firm default (KR Homebase built-in)</option>
            <option value="built-in">KR Homebase built-in</option>
            <option value="sample">Sample firm theme</option>
          </select>
          <span className={STYLES.help}>The colors My colors starts from.</span>
        </div>
        {/* Text size row */}
        <div className={LAYOUT_STYLES.row} data-kr-element="mock-text-size-row">
          <label className={STYLES.label} htmlFor="mock-text-size">
            Text size
          </label>
          <select className={STYLES.select} id="mock-text-size" onChange={(event) => setTextSize(event.target.value)} value={textSize}>
            <option value="compact">Compact 13/11</option>
            <option value="comfortable">Comfortable 14/12</option>
            <option value="large">Large 15/13</option>
          </select>
          <span className={STYLES.help}>Compact is the standard.</span>
        </div>
      </div>
    </MockCard>
  )
}

/** Sample personal colors for the My colors stand-in (the real section draws ThemeInAction and ThemeTokenLedger). */
const SAMPLE_COLORS: ReadonlyArray<{ name: string; token: string }> = [
  { name: 'Accent', token: '--kr-theme-accent' },
  { name: 'Identifier Blue', token: '--kr-theme-accent2' },
  { name: 'Signal Orange', token: '--kr-theme-orange' },
  { name: 'Card surface', token: '--kr-theme-card-surface' },
  { name: 'Muted surface', token: '--kr-theme-muted-surface' },
  { name: 'Selected row', token: '--kr-theme-table-row-selected' },
]

/** Appearance → My colors: the rest of today's Theme card. */
function MyColorsSectionMock() {
  return (
    <MockCard krId="mock-my-colors" note="The real section keeps today's Theme card parts unchanged: Theme in action, readability, and the colors ledger with Download and Upload Theme." title="My colors">
      {/* A few of the person's colors, drawn from the theme in use */}
      <div className={LAYOUT_STYLES.colors} data-kr-element="mock-my-colors-list">
        {SAMPLE_COLORS.map((color) => (
          <div className={LAYOUT_STYLES.color} key={color.token}>
            <span className={STYLES.swatch} style={{ background: `var(${color.token})` }} />
            <span className={STYLES.colorName}>{color.name}</span>
            <span className={STYLES.colorValue}>{color.token}</span>
          </div>
        ))}
      </div>
    </MockCard>
  )
}

/** Start and sign-out → Starting page and logout: the other two rows of today's Preferences card. */
function StartAndSignOutSectionMock() {
  const [start, setStart] = useState('dashboard')
  const [logout, setLogout] = useState('60')
  return (
    <MockCard krId="mock-start-sign-out" note="Saved to your account, so they follow you to any computer." title="Starting page and logout">
      <div className={LAYOUT_STYLES.form}>
        {/* Starting page row */}
        <div className={LAYOUT_STYLES.row} data-kr-element="mock-starting-page-row">
          <label className={STYLES.label} htmlFor="mock-starting-page">
            Starting page
          </label>
          <select className={STYLES.select} id="mock-starting-page" onChange={(event) => setStart(event.target.value)} value={start}>
            <option value="dashboard">Dashboard</option>
            <option value="communications">Workstream</option>
            <option value="tasks">Tasks</option>
            <option value="contacts">Clients &amp; Contacts</option>
            <option value="timekeeping">Attendance</option>
          </select>
          <span className={STYLES.help}>Opens when KR Homebase opens.</span>
        </div>
        {/* Auto logout row */}
        <div className={LAYOUT_STYLES.row} data-kr-element="mock-auto-logout-row">
          <label className={STYLES.label} htmlFor="mock-auto-logout">
            Auto logout time
          </label>
          <select className={STYLES.select} id="mock-auto-logout" onChange={(event) => setLogout(event.target.value)} value={logout}>
            <option value="15">15 minutes</option>
            <option value="30">30 minutes</option>
            <option value="60">60 minutes</option>
            <option value="120">2 hours</option>
            <option value="480">8 hours</option>
          </select>
          <span className={STYLES.help}>Without activity. A warning shows 5 minutes before.</span>
        </div>
      </div>
    </MockCard>
  )
}

/** WorkStream → WorkStream view: All, or any of the seven activity types. */
function WorkstreamViewSectionMock() {
  const [types, setTypes] = useState<WorkstreamSubgroup[]>([])
  return (
    <MockCard krId="mock-workstream-view" note="Which activity types WorkStream shows when it opens. The filter buttons in WorkStream change only the current view." title="WorkStream view">
      <div className={LAYOUT_STYLES.body}>
        {/* All, then the seven types */}
        <div className={LAYOUT_STYLES.choicesRow} data-kr-element="mock-workstream-view-row">
          <label className={`${LAYOUT_STYLES.choice} ${STYLES.choice}`}>
            <input checked={types.length === 0} type="checkbox" onChange={(event) => { if (event.target.checked) setTypes([]) }} />
            All
          </label>
          {WORKSTREAM_SUBGROUPS.map((type) => (
            <label className={`${LAYOUT_STYLES.choice} ${STYLES.choice}`} key={type}>
              <input
                checked={types.includes(type)}
                type="checkbox"
                onChange={(event) => setTypes((current) => WORKSTREAM_SUBGROUPS.filter((each) => (each === type ? event.target.checked : current.includes(each))))}
              />
              {WORKSTREAM_SUBGROUP_LABELS[type]}
            </label>
          ))}
        </div>
        <p className={STYLES.hint}>{types.length ? `Opens on: ${types.map((type) => WORKSTREAM_SUBGROUP_LABELS[type]).join(', ')}.` : 'Opens on All activity.'}</p>
      </div>
    </MockCard>
  )
}

/** WorkStream → WorkStream tags: the six symbol fields, with their defaults. */
function WorkstreamTagsSectionMock() {
  const fields: ReadonlyArray<{ label: string; value: string }> = [
    { label: 'Clients', value: DEFAULT_WORKSTREAM_TAG_PREFIXES.client },
    { label: 'Matters', value: DEFAULT_WORKSTREAM_TAG_PREFIXES.matter },
    { label: 'Leads and non-clients', value: DEFAULT_WORKSTREAM_TAG_PREFIXES.person },
    { label: 'Businesses', value: DEFAULT_WORKSTREAM_TAG_PREFIXES.entity },
    { label: 'Any contact', value: DEFAULT_WORKSTREAM_CONTACT_TAGS.contact },
    { label: 'New contact', value: DEFAULT_WORKSTREAM_CONTACT_TAGS.newContact },
  ]
  return (
    <MockCard krId="mock-workstream-tags" note="Type these at the start of a word in the WorkStream editor to tag a record. The real card keeps its Save Changes button." title="WorkStream tags">
      <div className={LAYOUT_STYLES.body}>
        {/* Six short fields on one row */}
        <div className={LAYOUT_STYLES.choicesRow} data-kr-element="mock-workstream-tags-row">
          {fields.map((field) => (
            <label className={LAYOUT_STYLES.choice} key={field.label}>
              <span className={STYLES.tagLabel}>{field.label}</span>
              <input aria-label={`Tag symbols for ${field.label}`} className={STYLES.tagField} defaultValue={field.value} maxLength={3} />
            </label>
          ))}
        </div>
        <p className={STYLES.hint}>
          For example {DEFAULT_WORKSTREAM_TAG_PREFIXES.client}Ann tags a client named Ann; {DEFAULT_WORKSTREAM_TAG_PREFIXES.matter}306.2 tags matter 306.2.
        </p>
      </div>
    </MockCard>
  )
}

/** Tasks → Task Settings: today's one choice (assign new tasks to me, `assignCreatorByDefault`). */
function TaskSettingsSectionMock() {
  const [assign, setAssign] = useState(true)
  return (
    <MockCard krId="mock-task-settings" note="How new tasks you make are assigned." title="Task Settings">
      <div className={LAYOUT_STYLES.body}>
        <label className={`${LAYOUT_STYLES.choice} ${STYLES.choice}`} data-kr-element="mock-task-assign-creator-row">
          <input checked={assign} type="checkbox" onChange={(event) => setAssign(event.target.checked)} />
          Assign new tasks to me by default
        </label>
        <p className={STYLES.hint}>{assign ? 'A new task is assigned to you unless you choose other people.' : 'A new task is left unassigned unless you choose people.'}</p>
      </div>
    </MockCard>
  )
}

/** AI → AI model: the person's model or the firm default (sample models). */
function AiModelSectionMock() {
  const [model, setModel] = useState('')
  const models = [
    { code: 'G1', name: 'Sample model A' },
    { code: 'G2', name: 'Sample model B' },
  ]
  const used = models.find((each) => each.code === model) ?? models[0]
  return (
    <MockCard krId="mock-ai-model" note="Which of the firm's AI models your requests use (the billing note, Tidy with AI)." title="AI model">
      <div className={LAYOUT_STYLES.form}>
        {/* Model row */}
        <div className={LAYOUT_STYLES.row} data-kr-element="mock-ai-model-row">
          <label className={STYLES.label} htmlFor="mock-ai-model">
            AI model
          </label>
          <select className={STYLES.select} id="mock-ai-model" onChange={(event) => setModel(event.target.value)} value={model}>
            <option value="">Firm default (G1 Sample model A)</option>
            {models.map((each) => (
              <option key={each.code} value={each.code}>
                {each.code} {each.name}
              </option>
            ))}
          </select>
          <span className={STYLES.help}>
            Used now: <span className={`${LAYOUT_STYLES.codeChip} ${STYLES.codeChip}`}>{used?.code}</span>
            {used?.name}.
          </span>
        </div>
      </div>
    </MockCard>
  )
}

/** Help → Help tours: on or off, and a few sample tours. */
function HelpToursSectionMock() {
  const [on, setOn] = useState(true)
  const tours = [
    { area: 'Feedback', name: 'Sending feedback', state: 'Seen' },
    { area: 'WorkStream', name: 'The WorkStream editor', state: 'Updated since you saw it' },
    { area: 'Contacts', name: 'The contact editor', state: 'Not seen' },
  ]
  return (
    <MockCard krId="mock-help-tours" note="Turn help tours on or off, play one, or set them all back to not seen." title="Help tours">
      <div className={LAYOUT_STYLES.body}>
        <label className={`${LAYOUT_STYLES.choice} ${STYLES.choice}`} data-kr-element="mock-help-tours-on-row">
          <input checked={on} type="checkbox" onChange={(event) => setOn(event.target.checked)} />
          Show help tours
        </label>
        {/* Sample tours table */}
        <table className={`${LAYOUT_STYLES.table} ${STYLES.table}`}>
          <thead>
            <tr>
              <th className={`${LAYOUT_STYLES.cell} ${STYLES.th}`}>Area</th>
              <th className={`${LAYOUT_STYLES.cell} ${STYLES.th}`}>Tour</th>
              <th className={`${LAYOUT_STYLES.cell} ${STYLES.th}`}>State</th>
            </tr>
          </thead>
          <tbody>
            {tours.map((tour) => (
              <tr className={STYLES.row} key={tour.name}>
                <td className={LAYOUT_STYLES.cell}>{tour.area}</td>
                <td className={LAYOUT_STYLES.cell}>
                  <button className={STYLES.play} disabled title="Mockup: tours do not play here" type="button">
                    {tour.name}
                  </button>
                </td>
                <td className={LAYOUT_STYLES.cell}>{tour.state}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </MockCard>
  )
}

/** Dashboard → Dashboard widgets: shown only when Dashboard moves from its top tab into the nav (sample widgets). */
function DashboardWidgetsSectionMock() {
  const [shown, setShown] = useState<string[]>(['Tasks due', 'Recent WorkStream', 'My time card'])
  const widgets = ['Tasks due', 'Recent WorkStream', 'My time card', 'Leads to call back', 'Unbilled time']
  return (
    <MockCard krId="mock-dashboard-widgets" note="Which widgets show on your Dashboard, and in what order (today the Dashboard tab)." title="Dashboard widgets">
      <div className={LAYOUT_STYLES.choicesRow} data-kr-element="mock-dashboard-widgets-row">
        {widgets.map((widget) => (
          <label className={`${LAYOUT_STYLES.choice} ${STYLES.choice}`} key={widget}>
            <input
              checked={shown.includes(widget)}
              type="checkbox"
              onChange={(event) => setShown((current) => widgets.filter((each) => (each === widget ? event.target.checked : current.includes(each))))}
            />
            {widget}
          </label>
        ))}
      </div>
    </MockCard>
  )
}

export interface PreferenceSectionMockProps {
  /** The section to draw. */
  id: PreferenceSectionId
  /** The test page's Light or Dark (the Theme section's first row drives it). */
  theme: 'light' | 'dark'
  onThemeChange: (theme: 'light' | 'dark') => void
}

/**
 * Draws one Preferences section of the mockup by its nav id.
 *
 * @param props - The section id, and the page's Light or Dark with its setter.
 * @returns The section's mock card.
 */
export default function PreferenceSectionMock({ id, theme, onThemeChange }: PreferenceSectionMockProps) {
  switch (id) {
    case 'theme':
      return <ThemeSectionMock onThemeChange={onThemeChange} theme={theme} />
    case 'my-colors':
      return <MyColorsSectionMock />
    case 'start-and-sign-out':
      return <StartAndSignOutSectionMock />
    case 'workstream-view':
      return <WorkstreamViewSectionMock />
    case 'workstream-tags':
      return <WorkstreamTagsSectionMock />
    case 'task-settings':
      return <TaskSettingsSectionMock />
    case 'task-defaults':
      return <TaskDefaultsMock />
    case 'ai-model':
      return <AiModelSectionMock />
    case 'help-tours':
      return <HelpToursSectionMock />
    case 'dashboard-widgets':
      return <DashboardWidgetsSectionMock />
  }
}
