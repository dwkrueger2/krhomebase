// file: apps/web/features/contacts/trainer/contactsRecentTour.tsx
/**
 * Help tour of Clients & Contacts, Recent activity (web patch 724; the requester, Dec 24, 2026: tours for the new
 * screens). How to write a tour: `components/trainer/Readme-trainer.md`.
 */

import type { TrainerTour } from '@/components/trainer/trainerTypes'

export const CONTACTS_RECENT_TOUR_ID = 'contacts-recent'

export const contactsRecentTour: TrainerTour = {
  id: CONTACTS_RECENT_TOUR_ID,
  version: 1,
  name: 'Clients & Contacts',
  area: 'Clients & Contacts',
  section: 'contacts',
  steps: [
    {
      id: 'tabs',
      target: ['menu-style1-strip'],
      title: 'Recent activity and Show all',
      body: '**Recent activity** lists the contacts something happened to. **Show all** is every contact, with boxes for Clients, Proposal Sent, People, Entities and Trusts. Press a box to add or remove that group.',
      summary: { text: 'What happened, or everyone.', place: 'below' },
    },
    {
      id: 'choices',
      target: ['contacts-recent-filters-row'],
      title: 'Whose, and how far back',
      body: '**Mine** shows only what you recorded in the Workstream. Contacts added or edited are in **Everyone** only. Choose the last 7, 30 or 90 days.',
      summary: { text: 'Everyone or Mine; 7, 30 or 90 days.', place: 'below' },
    },
    {
      id: 'lines',
      target: ['contacts-recent-list'],
      title: 'One line for each contact',
      body: 'Each contact shows once, with the newest thing that happened: a Workstream entry, or the contact added or edited. Press a line to open the contact. The WSID opens the entry.',
      summary: { text: 'The newest thing for each contact.', place: { inside: 'lines' } },
    },
  ],
}
