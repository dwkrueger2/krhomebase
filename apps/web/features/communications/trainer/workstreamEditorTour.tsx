// file: apps/web/features/communications/trainer/workstreamEditorTour.tsx
/**
 * Help tour 1 of the Workstream section: writing an entry in the composer (web patch 650; the requester's plan of
 * Dec 4, 2026, with these notes: point to the type filter above the list, say that every client has a matter 0, and
 * show +++ but leave its box to the New contact tour). How to write a tour: `components/trainer/Readme-trainer.md`.
 *
 * Web patch 681 (Leads stage D): a client's WorkStream tab offers this tour for its composer too, so the "Where the entry
 * is saved" step says the client is already chosen there. Its version was not raised.
 *
 * Web patch 683 (voice notes stage V1): the note step's "Or say it" picture shows the microphone (a picture, not a step:
 * a tour has seven steps at most). Its version was not raised.
 *
 * Web patch 707 (Dec 13, 2026): version 2. The "Where the entry is saved" step names Lead, and the note step has a Tidy
 * with AI picture.
 *
 * The tags shown are the usual ones; each person may change theirs (Preferences, WorkStream tags), so the words say so.
 */

import type { TrainerTour } from '@/components/trainer/trainerTypes'
import { ClientTagPicture, DictatePicture, NewContactTagPicture, NoteWritePicture, TagListPicture, TidyPicture } from './WorkstreamTourPictures'

export const WORKSTREAM_EDITOR_TOUR_ID = 'workstream-editor'

export const workstreamEditorTour: TrainerTour = {
  id: WORKSTREAM_EDITOR_TOUR_ID,
  version: 2,
  changes: [{ version: 2, date: 'Dec 13, 2026', what: 'It now covers dictation, Tidy with AI, entries for leads, and the composer on a client’s WorkStream tab.' }],
  name: 'Writing a Workstream entry',
  area: 'Workstream',
  section: 'communications',
  next: 'workstream-feed',
  steps: [
    {
      id: 'types',
      target: ['workstream-activity-type'],
      title: 'Entry types',
      body: 'Choose one or more: Phone Call, Email Note, Note, Task, Received files, Sent files or WIP (it shows the billing entries made instead). Choosing **Task** also makes a real task on the Tasks screen.',
      summary: { text: 'One or more types. Task makes a task.', place: 'below' },
    },
    {
      id: 'filter',
      target: ['workstream-activity-filter'],
      title: 'The same buttons filter the list',
      body: 'The row at the top filters the Workstream. Press one or more types to see only those entries. **All activity** shows everything again.',
      summary: { text: 'Filter the list by type.', place: 'below' },
    },
    {
      id: 'client',
      target: ['workstream-context-selector'],
      title: 'Where the entry is saved',
      body: '**Client** or **Lead** opens a search; **Internal** is the firm’s file. **Matter** picks one of the client’s matters; with none chosen, the entry goes to **matter 0** (090.0). On a client’s tab the client is set.',
      summary: { text: 'Client and matter, lead or Internal. No matter: matter 0.', place: 'below' },
    },
    {
      id: 'note',
      target: ['workstream-rte'],
      title: 'Write the note, and tag records',
      pictures: [
        { id: 'write', title: 'Write what happened', text: 'Bold, italic, underline and links are on the row above the note.', art: <NoteWritePicture /> },
        { id: 'tag', title: 'Tag a client', text: 'Type @@ and a name, then pick. The note links to the client, and the entry takes it.', art: <ClientTagPicture /> },
        { id: 'tags', title: 'The usual tags', text: 'Yours may differ: User Settings, Preferences, WorkStream tags.', art: <TagListPicture /> },
        { id: 'new-contact', title: 'Someone new? Type +++', text: 'It opens the New contact box. That box has its own tour.', art: <NewContactTagPicture /> },
        { id: 'dictate', title: 'Or say it', text: 'Press the microphone and speak; again or Escape stops. Ums are left out. It stays on this computer.', art: <DictatePicture /> },
        { id: 'tidy', title: 'Tidy it with AI', text: 'The wand sends the note to the firm’s AI model for cleaner wording. Accept the result, or keep yours.', art: <TidyPicture /> },
      ],
      summary: { text: 'Write it; tag clients, matters and people.', place: { inside: 'note' } },
    },
    {
      id: 'when',
      target: ['workstream-work-date'],
      title: 'When the work happened',
      body: 'The date of the work, not of the save. Press it to choose a day and time, or type one, such as **11/24 3pm**. The info button lists the keys.',
      summary: { text: 'The date of the work.', place: 'above' },
    },
    {
      id: 'tasks',
      target: ['workstream-task-strip'],
      title: 'Who does the task, and when',
      body: 'While Task is chosen, each row here is a task: what to do, who does it and when it is due. **+ Task** adds another.',
      summary: { text: 'Each row is a task.', place: 'below' },
    },
    {
      id: 'send',
      target: ['communications-composer-send-button'],
      title: 'Send it',
      body: 'Send saves the entry, or press **Ctrl+Enter**. Until then the entry is kept as a draft on this computer, even if you leave the screen.',
      summary: { text: 'Ctrl+Enter sends. Drafts are kept.', place: 'below' },
    },
  ],
}
