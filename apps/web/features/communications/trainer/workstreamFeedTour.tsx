// file: apps/web/features/communications/trainer/workstreamFeedTour.tsx
/**
 * Help tour 2 of the Workstream section: reading the feed (web patch 650; the requester's plan of Dec 4, 2026). How to
 * write a tour: `components/trainer/Readme-trainer.md`. One entry is lit with `:first`, so a long list stays dark.
 *
 * Web patch 680 (Dec 7, 2026): the filters step names the new **Leads** button and lights it; the version is unchanged
 * (raising it is the requester's choice, web AGENTS "Help tours" rule 2).
 *
 * Web patch 698 (Dec 9, 2026; practice accounts, docs/19; the requester: "Put that in the tour"): a step says that
 * practice accounts' entries show only with More filters, Practice accounts. The version is unchanged (rule 2).
 *
 * Web patch 706 (Dec 13, 2026; the requester: the two WorkStream screens are the same): a client's WorkStream tab offers
 * this tour too, so its words are true on both screens and its steps light that tab's rows as well
 * (`workstream-activity-card`). Steps whose part a screen lacks are left out.
 *
 * Web patch 707 (Dec 13, 2026): version 2, for what patches 680 to 706 changed.
 *
 * Web patch 724 (Dec 24, 2026): the filters step calls the button LeadStream, its name since patch 723, and names the
 * proposal filters. Version 3 (rule 2).
 */

import type { TrainerTour } from '@/components/trainer/trainerTypes'
import { CommentsPicture, EntryPicture, EntryTasksPicture, FilterPicture, PersonCardPicture } from './WorkstreamTourPictures'

export const WORKSTREAM_FEED_TOUR_ID = 'workstream-feed'

export const workstreamFeedTour: TrainerTour = {
  id: WORKSTREAM_FEED_TOUR_ID,
  version: 3,
  changes: [{ version: 2, date: 'Dec 13, 2026', what: 'Now on each client’s WorkStream tab too. New: the Leads filter and practice accounts.' }, { version: 3, date: 'Dec 24, 2026', what: 'More filters can show only proposal notices, or hide clients whose proposal is still open.' }],
  name: 'Reading the Workstream',
  area: 'Workstream',
  section: 'communications',
  next: 'workstream-entry-context',
  steps: [
    {
      id: 'filters',
      target: ['workstream-activity-filter', 'workstream-activity-leads-filter', 'workstream-more-filters'],
      title: 'Show only what you need',
      body: 'Press one or more types to see only those entries. **More filters** finds entries by writer, mentions of you, your tasks, dates and proposals. **LeadStream**, in the Workstream section: only lead entries. **All activity** clears them.',
      art: <FilterPicture />,
      summary: { text: 'Types, More filters; All activity clears them.', place: 'below' },
    },
    {
      id: 'practice',
      target: ['workstream-more-filters'],
      title: 'Practice accounts',
      body: 'Practice accounts, such as Santa Clause, show their entries on their own WorkStream tab. In the Workstream section, open **More filters** and turn on **Practice accounts** to see them.',
      summary: { text: 'Practice entries: More filters, Practice accounts.', place: 'below' },
    },
    {
      id: 'collapsed',
      target: ['workstream-activity-collapsed-view'],
      title: 'One line an entry',
      body: '**Collapsed view** shows each entry on one line, so you can scan more at once. Click a line to open it. Press again to see whole entries.',
      summary: { text: 'One line an entry, to scan.', place: 'below' },
    },
    {
      id: 'entry',
      target: ['communication-entry:first', 'workstream-activity-card:first'],
      title: 'An entry',
      body: 'Click an entry to select it: Entry Context beside the list then shows its client and tags. Double-click to open it here. Its tools reply, open it, edit it, add a task or reassign it.',
      art: <EntryPicture />,
      summary: { text: 'Click selects; double-click opens.', place: { inside: 'entry' } },
    },
    {
      id: 'comments',
      target: ['communication-entry:first', 'workstream-activity-card:first'],
      title: 'Comments and tasks',
      pictures: [
        { id: 'comments', title: 'Reply with a comment', text: 'Reply opens the entry with the comment box. Comments are listed under the note, oldest first.', art: <CommentsPicture /> },
        { id: 'tasks', title: 'Its tasks', text: 'An entry’s tasks hang under it. Tick one to finish it, or add one with + Task.', art: <EntryTasksPicture /> },
      ],
      summary: { text: 'Reply adds a comment; tasks hang under it.', place: 'below' },
    },
    {
      id: 'writer',
      target: ['communication-entry-photo:first', 'workstream-activity-card-person:first'],
      title: 'Who wrote it',
      body: 'Press a person’s picture or name to see their card: their open tasks and recent entries.',
      art: <PersonCardPicture />,
      summary: { text: 'A picture opens the person’s card.', place: 'below' },
    },
    {
      id: 'older',
      target: ['communication-thread-paging'],
      title: 'Older entries',
      body: 'The newest entries come first, 50 at a time. **Load older entries** at the bottom shows the next 50.',
      summary: { text: 'Newest first; load older at the bottom.', place: 'above' },
    },
  ],
}
