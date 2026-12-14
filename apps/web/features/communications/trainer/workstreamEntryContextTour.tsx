// file: apps/web/features/communications/trainer/workstreamEntryContextTour.tsx
/**
 * Help tour 3 of the Workstream section: the Entry Context panel and what can show in it (web patch 650; the
 * requester, Dec 4, 2026: one tour for the panel shows how its parts work, the billing note and the client cards
 * included; the New contact box has a tour of its own, `workstreamNewContactTour.tsx`). Words rewritten from the
 * requester's review of Dec 4, 2026: an overview first, quick links and contact details together, Copy and Insert as a
 * step of their own, and no "What ..." headings. Web patch 707: version 2; the billing step teaches Create Billing Entry
 * (Suggest billing note left the panel in web patch 697). How to write a tour: `components/trainer/Readme-trainer.md`.
 */

import type { TrainerTour } from '@/components/trainer/trainerTypes'
import {
  BillingNotePicture,
  ContextClientPicture,
  ContextInsertPicture,
  ContextPersonPicture,
  NewContactBoxPicture,
  NewContactTagPicture,
} from './WorkstreamTourPictures'

export const WORKSTREAM_ENTRY_CONTEXT_TOUR_ID = 'workstream-entry-context'

export const workstreamEntryContextTour: TrainerTour = {
  id: WORKSTREAM_ENTRY_CONTEXT_TOUR_ID,
  version: 2,
  changes: [{ version: 2, date: 'Dec 13, 2026', what: 'Create Billing Entry now starts from your note, and a client’s WorkStream tab has Entry Context too.' }],
  name: 'Entry Context',
  area: 'Workstream',
  section: 'communications',
  steps: [
    {
      id: 'overview',
      target: ['entry-context-header'],
      title: 'Entry Context Overview',
      body: 'Entry Context shows the clients, matters, people and other details of the entry you are drafting, or of the Workstream entry you selected. **New entry** goes back to your draft.',
      summary: { text: 'The entry’s clients, matters and people.', place: 'below' },
    },
    {
      id: 'links',
      target: ['entry-context-groups', 'entry-context-empty'],
      title: 'Quick links and contact details',
      body: 'Clients and matters are quick links. Each contact opens when the pointer rests on it, with the details you need most.',
      pictures: [
        { id: 'client', title: 'Client and matter links', text: 'Press a client or matter code to open its Workstream in a new tab.', art: <ContextClientPicture /> },
        { id: 'person', title: 'Contact details', text: 'Rest the pointer on a contact to see phones, email and address. Press the name to keep it open.', art: <ContextPersonPicture /> },
      ],
      summary: { text: 'Codes open a new tab; rest on a contact.', place: 'below' },
    },
    {
      id: 'copy-insert',
      target: ['entry-context-groups', 'entry-context-empty'],
      title: 'Copy and Insert',
      body: 'Copy and Insert save retyping. **Copy** puts the detail on the clipboard, to paste into the draft or another document. While you draft, **Insert** puts it into the note at the cursor.',
      art: <ContextInsertPicture />,
      summary: { text: 'Copy to the clipboard; Insert at the cursor.', place: 'below' },
    },
    {
      id: 'billing',
      target: ['entry-context-billing-note'],
      title: 'A billing entry from your note',
      body: 'With a client chosen, **Create Billing Entry** opens a time entry with your note as its description; a new note is saved first. **Tidy** there asks the firm’s AI model for wording and hours. Check it, then save.',
      art: <BillingNotePicture />,
      summary: { text: 'Your note becomes a time entry.', place: 'below' },
    },
    {
      id: 'new-contact',
      target: ['entry-context-header'],
      title: 'Someone new: +++',
      pictures: [
        { id: 'type', title: 'Type +++ in the note', text: 'The New contact box opens here in Entry Context.', art: <NewContactTagPicture /> },
        { id: 'box', title: 'The New contact box', text: 'Choose the kind, paste a signature or address, check the fields, then Create. The contact goes into your note.', art: <NewContactBoxPicture /> },
      ],
      summary: { text: '+++ opens New contact here.', place: 'below' },
    },
  ],
}
