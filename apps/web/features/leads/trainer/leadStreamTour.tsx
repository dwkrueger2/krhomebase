// file: apps/web/features/leads/trainer/leadStreamTour.tsx
/**
 * Help tour of the LeadStream section (web patch 724; the requester, Dec 24, 2026: tours for the new screens). It teaches
 * what differs from the Workstream, whose own tours teach the composer and the entries. How to write a tour:
 * `components/trainer/Readme-trainer.md`. Steps whose part is not on screen (no new leads) are left out.
 */

import type { TrainerTour } from '@/components/trainer/trainerTypes'

export const LEADSTREAM_TOUR_ID = 'leadstream'

export const leadStreamTour: TrainerTour = {
  id: LEADSTREAM_TOUR_ID,
  version: 1,
  name: 'LeadStream',
  area: 'LeadStream',
  section: 'leads',
  next: 'workstream-feed',
  steps: [
    {
      id: 'tabs',
      target: ['menu-style1-strip'],
      title: 'Recent activity and Show all',
      body: '**Recent activity** is what has been done for leads and open proposals. **Show all** is the full list, in two boxes: **Leads**, and **Proposals Sent** with the days each has been out.',
      summary: { text: 'What happened, or the full list.', place: 'below' },
    },
    {
      id: 'filters',
      target: ['workstream-activity-filter'],
      title: 'Filter by type',
      body: 'The same buttons as the Workstream: press one or more to see only those entries. **All activity** clears them.',
      summary: { text: 'Show only some types.', place: 'below' },
    },
    {
      id: 'choose',
      target: ['workstream-context-selector', 'communications-composer-status'],
      title: 'Choose the lead first',
      body: 'An entry here needs a lead. Press **Lead** and search, or type !! and a name in the note. For a person with an open proposal, press **Client**. The send button waits until you choose.',
      summary: { text: 'Choose a lead, or a client with a proposal.', place: 'below' },
    },
    {
      id: 'new-leads',
      target: ['leadstream-new-leads'],
      title: 'New leads',
      body: 'A lead from the last 30 days with no entry yet shows here on one line. Press it to open the lead. Once someone adds an entry, the entry takes its place.',
      summary: { text: 'New leads nobody has written about.', place: 'below' },
    },
    {
      id: 'entries',
      target: ['communication-entry:first'],
      title: 'Leads and open proposals',
      body: 'A person with an open proposal shows here and in the Workstream until they answer. A notice says when a proposal is sent, accepted or declined. Double-click an entry to open it.',
      summary: { text: 'Leads’ entries, and proposal notices.', place: { inside: 'entries' } },
    },
  ],
}
