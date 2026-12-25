// file: apps/web/app/page.tsx
/**
 * Home route: the KR Homebase application frame.
 *
 * This file only places screens. It first asks the API who is signed in; with no live session it sends the
 * visitor to `/login`. It then builds one panel for each menu section and hands them to `SignedInShell`
 * (the application frame with log-out wired), which shows the open one in the KRH-Workspace and in the
 * pop-out window.
 * Each panel is its own file under `features/<area>/components/`; most are placeholders today.
 * It also reads the outside tools this person may use (`features/tools/tools.server.ts`) for the menu, and,
 * for a super admin only, places the "Outside tools" screen as the Outside Tools page of Application Settings. The
 * API refuses that screen's calls from anyone else, so hiding it here is a convenience, not the protection.
 * For a super admin it also places Other Configuration's cards (the themes feature's `FirmThemeEditor`, given the firm
 * themes read here, and the publishing feature's `ArticlePromptCard`; stage 4a) and the teams feature's `TeamsCard` as
 * the Teams and Scope page (stage 4b), the role-sets feature's `RoleSetsCard` as Role Sets (stage 4c) and the feedback feature's `SiteFeedbackPage` as Web Site Feedback (stage 4e).
 * For everyone it places the firm feature's `FirmProfileCard` and `EmployeePoliciesCard` as Firm Settings' Firm Profile
 * and Employee Policies pages, the employee-documents feature's `EmployeeDocumentsCard` (whose documents each person
 * sees is the API's scoped grant) (stage 5; only a super admin may change them, which the API enforces), and for a super
 * admin the payment-providers feature's `StripePaymentConfigurationPage` (stage 6), the gpt feature's
 * `GptModelGatewayPage` (stage 7), its `GptPerformancePage` (GPT Performance Reports, web patch 700) and the data-import
 * feature's `DataImportPage` (stage 8).
 * Users moved to Firm Settings (Nov 12, 2026, D7): for a super admin, the users feature's `UsersAndInvitesPage` is the
 * Users page and `UserEditPage` the Edit Employee / Edit User tab, given the contacts feature's `PersonSummaryCard`
 * and an `EmployeeDocumentsCard` in employee mode as elements (they read whose records from the page's context).
 * User Settings → Employee File is the person's own `PersonSummaryCard` (by the session's sign-in email), with the Time Card strip
 * (`TimeCardStrip`) at its foot since web patch 688, above `EmployeeDocumentsCard` in mine mode.
 * It reads the person's preferences (`features/preferences/preferences.server.ts`) and places `PreferencesProvider`
 * around the frame, so the first draw already has their theme, auto logout time and starting section, and passes the
 * Preferences page to User Settings.
 * The Settings panels are told whether the person is a super admin (the landing page's IT cards, the Firm Settings IT
 * pages and Application Settings are for super admins); this too only hides what the API would refuse.
 * It also names the screen for each kind of open item (`openItemPanels`: an open contact under Clients & Contacts
 * is drawn by `ContactDetailPanel`, an open client under Billing by `BillingClientPanel`), and passes the user id so
 * the frame saves the open items per person.
 * For everyone it places the homebase-feedback feature's `HomebaseFeedbackButton` in the top bar (`topBarFeedback`;
 * plan 12, stage F2), which opens the Feedback pop-out; the API decides who is an Internal Developer.
 * Over the frame it places the code-link host (`overlays`, web patch 571, "Following a code": a followed WSID, task,
 * client, matter, lead or contact code opens its target; `features/code-links/CodeLinkHost.client.tsx`).
 * Beside it, `TaskPrefetch` reads the open tasks once the page is idle (web patch 631), and `ChangeFeedHost` keeps
 * open Contacts, Leads and Billing current when other people save, behind the scenes (web patch 676).
 * Above the top bar it places the maintenance feature's `MaintenanceBanner` (`topNotice`; repository patch 34): the
 * countdown before a deploy and the sign-out at its end, or the "updated" notice after a hot deploy.
 * Around the frame it places the help tours (`TrainerProvider`, given `trainerTours.ts` and whether the person is a super
 * admin, for whom tours start off; `docs/15_Trainer_Help_Tours_Plan.md`). Web patch 650: the main overview's tour flag
 * (`topBarTour`, `MainOverviewTour`) and `TrainerSectionOpeners` (over the frame), which opens a tour's screen when it is
 * played from Preferences or offered as Next tour.
 * Keeping the list here, and not inside `components/shell`, is what lets the shell stay free of any
 * feature import (dependency rule in apps/web/AGENTS.md).
 */

import { redirect } from 'next/navigation'
import type { ReactNode } from 'react'
import packageJson from '../package.json'
import type { BuiltInSectionId } from '@/components/shell/navigation'
import SignedInShell from '@/features/auth/components/SignedInShell.client'
import { fetchSession } from '@/features/auth/session.server'
import BillingClientPanel from '@/features/billing/components/BillingClientPanel.client'
import BillingPanel from '@/features/billing/components/BillingPanel.client'
import CommunicationsPanel from '@/features/communications/components/CommunicationsPanel.client'
import ApplicationSearch from '@/features/contacts/components/ApplicationSearch.client'
import ContactDetailPanel from '@/features/contacts/components/ContactDetailPanel.client'
import ContactsPanel from '@/features/contacts/components/ContactsPanel.client'
import DataSyncIndicator from '@/features/contacts/components/DataSyncIndicator.client'
import { DataStoreProvider } from '@/features/contacts/DataStoreProvider.client'
import DashboardPanel from '@/features/dashboard/components/DashboardPanel.client'
import ItOverviewPage from '@/features/it/components/ItOverviewPage.client'
import { readWebBuild } from '@/features/it/webBuild.server'
import LeadsPanel from '@/features/leads/components/LeadsPanel.client'
import MaintenanceBanner from '@/features/maintenance/components/MaintenanceBanner.client'
import CreateNewMenu from '@/features/timers/components/CreateNewMenu.client'
import TopBarTimers from '@/features/timers/components/TopBarTimers.client'
import CodeLinkHost from '@/features/code-links/CodeLinkHost.client'
import TaskPrefetch from '@/features/tasks/components/TaskPrefetch.client'
import ChangeFeedHost from '@/features/changes/ChangeFeedHost.client'
import DashboardPreferencesPage from '@/features/preferences/components/DashboardPreferencesPage.client'
import PreferencesPage from '@/features/preferences/components/PreferencesPage.client'
import { PreferencesProvider } from '@/features/preferences/PreferencesProvider.client'
import { fetchUserPreferences } from '@/features/preferences/preferences.server'
import FirmThemeEditor from '@/features/themes/components/FirmThemeEditor.client'
import { fetchFirmThemes } from '@/features/themes/themes.server'
import ArticlePromptCard from '@/features/publishing/components/ArticlePromptCard.client'
import TeamsCard from '@/features/teams/components/TeamsCard.client'
import RoleSetsCard from '@/features/role-sets/components/RoleSetsCard.client'
import UsersAndInvitesPage from '@/features/users/components/UsersAndInvitesPage.client'
import UserEditPage from '@/features/users/components/UserEditPage.client'
import PersonSummaryCard from '@/features/contacts/components/PersonSummaryCard.client'
import TimeCardStrip from '@/features/timekeeping/components/TimeCardStrip.client'
import SiteFeedbackPage from '@/features/feedback/components/SiteFeedbackPage.client'
import FrontEndPublishingPanel from '@/features/publishing/components/FrontEndPublishingPanel.client'
import HomebaseFeedbackButton from '@/features/homebase-feedback/components/HomebaseFeedbackButton.client'
import ReportsPanel from '@/features/reports/components/ReportsPanel.client'
import ApplicationSettingsPanel from '@/features/settings/components/ApplicationSettingsPanel.client'
import FirmSettingsPanel from '@/features/settings/components/FirmSettingsPanel.client'
import EmployeePoliciesCard from '@/features/firm/components/EmployeePoliciesCard.client'
import BillingRatesCard from '@/features/firm/components/BillingRatesCard.client'
import BillingNoteAiCard from '@/features/billing-note/components/BillingNoteAiCard.client'
import ContactReadingCard from '@/features/contact-reading/components/ContactReadingCard.client'
import NoteCleanupCard from '@/features/note-cleanup/components/NoteCleanupCard.client'
import FirmProfileCard from '@/features/firm/components/FirmProfileCard.client'
import EmployeeDocumentsCard from '@/features/employee-documents/components/EmployeeDocumentsCard.client'
import { StripePaymentConfigurationPage } from '@/features/payment-providers/components/StripePaymentConfigurationPage.client'
import { GptModelGatewayPage } from '@/features/gpt/components/GptModelGatewayPage.client'
import GptPerformancePage from '@/features/gpt/components/GptPerformancePage.client'
import SpokenGuidesPage from '@/features/narrations/components/SpokenGuidesPage.client'
import { DataImportPage } from '@/features/data-import/components/DataImportPage.client'
import SettingsPanel from '@/features/settings/components/SettingsPanel.client'
import UserSettingsPanel from '@/features/settings/components/UserSettingsPanel.client'
import TasksPanel from '@/features/tasks/components/TasksPanel.client'
import { employeeClockInWidget } from '@/features/timekeeping/clockInWidget'
import { teamStatusWidget } from '@/features/timekeeping/teamStatusWidget'
import AttendancePanel from '@/features/timekeeping/components/AttendancePanel.client'
import EmployeeClockInWidget from '@/features/timekeeping/components/EmployeeClockInWidget.client'
import TeamStatusWidget from '@/features/timekeeping/components/TeamStatusWidget.client'
import OutsideToolsAdmin from '@/features/tools/components/OutsideToolsAdmin.client'
import { fetchToolMenu } from '@/features/tools/tools.server'
import TrainerProvider from '@/features/trainer/TrainerProvider.client'
import TrainerSectionOpeners from '@/features/trainer/TrainerSectionOpeners.client'
import MainOverviewTour from '@/features/overview/MainOverviewTour.client'
import { TRAINER_TOURS } from './trainerTours'

/**
 * The Dashboard widgets (Settings plan, stage 3): each feature defines its widget (`defineWidget`) and draws its body;
 * this list hands them to the Dashboard and to User Settings → Dashboard, so neither imports another feature.
 */
const DASHBOARD_WIDGETS = [
  { definition: employeeClockInWidget, element: <EmployeeClockInWidget /> },
  { definition: teamStatusWidget, element: <TeamStatusWidget /> },
]

/** One panel for each built-in menu section, keyed by the menu id. A missing key fails the typecheck. */
const PANELS: Record<BuiltInSectionId, ReactNode> = {
  dashboard: <DashboardPanel widgets={DASHBOARD_WIDGETS} />,
  contacts: <ContactsPanel />,
  leads: <LeadsPanel />,
  communications: <CommunicationsPanel />,
  tasks: <TasksPanel />,
  timekeeping: <AttendancePanel />,
  billing: <BillingPanel />,
  'front-end-publishing': <FrontEndPublishingPanel />,
  reports: <ReportsPanel />,
  settings: <SettingsPanel />,
  'user-settings': <UserSettingsPanel />,
  'application-settings': <ApplicationSettingsPanel />,
  'firm-settings': <FirmSettingsPanel />,
}

const LAYOUT_STYLES = {
  /** User Settings → Employee File: the person's own card above their documents. */
  employeeFile: 'gap-[8px] grid',
} as const

/** Version text under the product name, read from apps/web/package.json (for example `v1.1.5 p501`). */
const VERSION_LABEL = `v${packageJson.version} p${packageJson.patchNum}`

export const dynamic = 'force-dynamic'

/**
 * Renders the application frame for the signed-in person.
 *
 * @returns The frame with the panels, the outside tools and the person from the session, or a redirect to `/login`.
 */
export default async function HomePage() {
  const state = await fetchSession()
  if (!state.signedIn) redirect(`/login?auth_error=${encodeURIComponent(state.reason)}`)
  const { session } = state
  const user = { displayName: session.displayName, firmName: session.firmName, avatarInitials: session.avatarInitials }
  const [outsideTools, preferences, firmThemes] = await Promise.all([fetchToolMenu(), fetchUserPreferences(), fetchFirmThemes()])
  const isSuperAdmin = session.role === 'super_admin'
  // The signed-in person for the Workstream, Leads, Tasks and Front End Publishing screens and an open client's WorkStream tab.
  const viewer = { userId: session.userId, displayName: session.displayName, email: session.email, role: session.role }
  const panels: Record<BuiltInSectionId, ReactNode> = {
    ...PANELS,
    contacts: <ContactsPanel viewer={viewer} />,
    leads: <LeadsPanel viewer={viewer} />,
    communications: <CommunicationsPanel viewer={viewer} />,
    tasks: <TasksPanel viewer={viewer} />,
    'front-end-publishing': <FrontEndPublishingPanel viewer={viewer} />,
    settings:<SettingsPanel isSuperAdmin={isSuperAdmin} />,
    'application-settings': (
      <ApplicationSettingsPanel
        isSuperAdmin={isSuperAdmin}
        outsideTools={isSuperAdmin ? <OutsideToolsAdmin /> : undefined}
        teams={isSuperAdmin ? <TeamsCard /> : undefined}
        roleSets={isSuperAdmin ? <RoleSetsCard /> : undefined}
        siteFeedback={isSuperAdmin ? <SiteFeedbackPage /> : undefined}
        otherConfiguration={
          isSuperAdmin ? (
            <>
              <FirmThemeEditor initialThemes={firmThemes} />
              <ArticlePromptCard />
            </>
          ) : undefined
        }
      />
    ),
    'firm-settings': (
      <FirmSettingsPanel
        employeePolicies={<EmployeePoliciesCard />}
        billingRates={
          <div className="gap-[8px] grid" data-kr-element="billing-rates-page">
            <BillingRatesCard />
            {/* The AI billing note's settings and GPT instructions (web patch 609) */}
            <BillingNoteAiCard />
            {/* Read with AI's settings (web patch 636) */}
            <ContactReadingCard />
            {/* Tidy with AI's settings (web patch 685) */}
            <NoteCleanupCard />
          </div>
        }
        isSuperAdmin={isSuperAdmin}
        profile={<FirmProfileCard />}
        employeeDocuments={<EmployeeDocumentsCard />}
        users={isSuperAdmin ? <UsersAndInvitesPage /> : undefined}
        userEdit={isSuperAdmin ? <UserEditPage employeeDocuments={<EmployeeDocumentsCard mode="employee" />} personSummary={<PersonSummaryCard />} /> : undefined}
        stripePaymentConfiguration={isSuperAdmin ? <StripePaymentConfigurationPage /> : undefined}
        gptModelGateway={isSuperAdmin ? <GptModelGatewayPage /> : undefined}
        gptPerformance={isSuperAdmin ? <GptPerformancePage /> : undefined}
        spokenGuides={isSuperAdmin ? <SpokenGuidesPage /> : undefined}
        dataManagement={isSuperAdmin ? <DataImportPage /> : undefined}
        itOverview={isSuperAdmin ? <ItOverviewPage web={readWebBuild()} /> : undefined}
      />
    ),
    'user-settings': (
      <UserSettingsPanel
        preferencesPage={<PreferencesPage />}
        dashboardPage={<DashboardPreferencesPage widgets={DASHBOARD_WIDGETS.map((widget) => widget.definition)} />}
        employeeFilePage={
          <div className={LAYOUT_STYLES.employeeFile} data-kr-element="employee-file-page">
            <PersonSummaryCard footer={<TimeCardStrip />} loginEmail={session.email} />
            <EmployeeDocumentsCard mode="mine" />
          </div>
        }
      />
    ),
  }
  // The data store (contacts and the billing client list, cached encrypted in the browser) wraps the frame, so the
  // top-bar search, the sync light and every screen, pop-outs included, share one copy.
  return (
    <DataStoreProvider userId={session.userId}>
      <PreferencesProvider initial={preferences} firmThemes={firmThemes}>
      <TrainerProvider isSuperAdmin={isSuperAdmin} tours={TRAINER_TOURS}>
      <SignedInShell
        user={user}
        panels={panels}
        outsideTools={outsideTools}
        versionLabel={VERSION_LABEL}
        topBarSearch={<ApplicationSearch />}
        narrowSearch={<ApplicationSearch placement="row" />}
        topBarStatus={<DataSyncIndicator />}
        topBarTimers={<TopBarTimers userId={session.userId} />}
        topBarCreateNew={<CreateNewMenu />}
        topBarFeedback={<HomebaseFeedbackButton submitterName={session.displayName} />}
        topBarTour={<MainOverviewTour />}
        topNotice={<MaintenanceBanner />}
        overlays={
          <>
            <CodeLinkHost viewer={viewer} />
            <TrainerSectionOpeners />
            {session.role === 'client' || session.role === 'external_cpa' ? null : <TaskPrefetch />}
            {session.role === 'client' || session.role === 'external_cpa' ? null : <ChangeFeedHost />}
          </>
        }
        openItemPanels={{ contacts: <ContactDetailPanel viewer={viewer} />, billing: <BillingClientPanel /> }}
        storageScope={session.userId}
      />
      </TrainerProvider>
      </PreferencesProvider>
    </DataStoreProvider>
  )
}
