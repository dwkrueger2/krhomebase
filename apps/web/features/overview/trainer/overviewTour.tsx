// file: apps/web/features/overview/trainer/overviewTour.tsx
/**
 * Help tour 4: the main overview of KR Homebase's frame, the menu on the left and the tools in the top bar (web patch
 * 650; the requester, Dec 4, 2026: "the menu items on the left, what those do, the different sections, the user
 * settings, the feedback tool"). Its tour flag sits beside the application's name (`MainOverviewTour`). It names no
 * next tour: the summary offers the tour of the screen showing, when one is not yet seen. How to write a tour:
 * `components/trainer/Readme-trainer.md`.
 *
 * Web patch 724 (Dec 24, 2026): the menu step says LeadStream and its teal. Version 2 (web AGENTS "Help tours" rule 2).
 */

import type { TrainerTour } from '@/components/trainer/trainerTypes'

export const MAIN_OVERVIEW_TOUR_ID = 'main-overview'

export const mainOverviewTour: TrainerTour = {
  id: MAIN_OVERVIEW_TOUR_ID,
  version: 2,
  changes: [{ version: 2, date: 'Dec 24, 2026', what: 'Leads is now LeadStream, in teal, and works like the Workstream.' }],
  name: 'Finding your way around',
  area: 'KR Homebase',
  steps: [
    {
      id: 'menu',
      target: ['left-nav-item'],
      title: 'The menu: one row for each area',
      body: 'Dashboard, Clients & Contacts, LeadStream, Workstream, Tasks, Attendance, Billing, Front End Publishing, Reports and Settings. Press a row to open it. LeadStream is in teal; Workstream and Tasks are in orange.',
      summary: { text: 'One row for each area.', place: { inside: 'menu' } },
    },
    {
      id: 'open-items',
      target: ['left-nav-open-group'],
      title: 'Open records',
      body: 'A client or billing record you open is listed under its row, five at most. Press it to go back to it; its X closes it.',
      summary: { text: 'Open records, five at most.', place: 'below' },
    },
    {
      id: 'search',
      target: ['application-search'],
      title: 'Find anyone',
      body: 'Type at least 3 letters of a name, or a client number. The best 5 contacts show; press one to open it. A task or entry ID opens that record.',
      summary: { text: 'Three letters or a number.', place: 'below' },
    },
    {
      id: 'tools',
      target: ['top-bar-timer', 'top-bar-create-new'],
      title: 'Timers and Create new',
      body: 'Press ▶ to time your work and ▾ to write its note, then make it a time entry or a Workstream entry. **Create new** adds a client or contact, a matter, a lead or a Workstream note from any screen.',
      summary: { text: 'Timers, time entries, Create new.', place: 'below' },
    },
    {
      id: 'feedback',
      target: ['homebase-feedback-button'],
      title: 'Tell us what to fix',
      body: 'Found a problem, or have an idea? **Feedback** sends a request to the people who build KR Homebase, with screenshots. Its window has its own tour.',
      summary: { text: 'Send a problem or an idea.', place: 'below' },
    },
    {
      id: 'status',
      target: ['data-sync-indicator', 'homebase-recent-menu'],
      title: 'Up to date, and recently opened',
      body: 'The light shows whether your copy of the contact list is current; right-click it for **Refresh Data**. The clock lists the last five records you opened.',
      summary: { text: 'Is the list current? What did I open?', place: 'below' },
    },
    {
      id: 'you',
      target: ['logged-in-user-block'],
      title: 'You, and your settings',
      body: 'Your name, and Log out. Your own choices, such as theme, starting screen, Workstream tags and help tours, are in **Settings, User Settings, Preferences**.',
      summary: { text: 'Log out; your settings are in Preferences.', place: 'above' },
    },
  ],
}
