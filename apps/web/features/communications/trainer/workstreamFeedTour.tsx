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
 */

import type { TrainerTour } from '@/components/trainer/trainerTypes'
import { CommentsPicture, EntryPicture, EntryTasksPicture, FilterPicture, PersonCardPicture } from './WorkstreamTourPictures'

export const WORKSTREAM_FEED_TOUR_ID = 'workstream-feed'

export const workstreamFeedTour: TrainerTour = {
  id: WORKSTREAM_FEED_TOUR_ID,
  version: 1,
  name: 'Reading the Workstream',
  area: 'Workstream',
  section: 'communications',
  next: 'workstream-entry-context',
  steps: [
    {
      id: 'filters',
      target: ['workstream-activity-filter', 'workstream-activity-leads-filter', 'workstream-more-filters'],
      title: 'Show only what you need',
      body: 'Press one or more types to see only those entries. **More filters** finds entries by who wrote them, mentions of you, tasks assigned to you, open tasks and dates. **Leads**: only lead entries. **All activity** clears every filter.',
      art: <FilterPicture />,
      summary: { text: 'Types, More filters; All activity clears them.', place: 'below' },
    },
    {
      id: 'practice',
      target: ['workstream-more-filters'],
      title: 'Practice accounts',
      body: 'Entries of practice accounts, such as Santa Clause, are hidden. Open **More filters** and turn on **Practice accounts** to see them. They carry the striped Practice pill.',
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
      target: ['communication-entry:first'],
      title: 'An entry',
      body: 'Click an entry to select it: Entry Context beside the list then shows its client and tags. Double-click the note to edit it. Its tools show it whole, edit it or reply.',
      art: <EntryPicture />,
      summary: { text: 'Click selects; double-click edits.', place: { inside: 'entry' } },
    },
    {
      id: 'comments',
      target: ['communication-entry:first'],
      title: 'Comments and tasks',
      pictures: [
        { id: 'comments', title: 'Reply with a comment', text: 'Reply opens the entry with the comment box. Comments are listed under the note, oldest first.', art: <CommentsPicture /> },
        { id: 'tasks', title: 'Its tasks', text: 'An entry’s tasks hang under it. Tick one to finish it, or add one with + Task.', art: <EntryTasksPicture /> },
      ],
      summary: { text: 'Reply adds a comment; tasks hang under it.', place: 'below' },
    },
    {
      id: 'writer',
      target: ['communication-entry-photo:first'],
      title: 'Who wrote it',
      body: 'Press a writer’s picture or name to see their card: their open tasks and recent entries.',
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
