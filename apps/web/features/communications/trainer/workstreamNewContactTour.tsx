// file: apps/web/features/communications/trainer/workstreamNewContactTour.tsx
/**
 * Help tour of the New contact box that +++ opens from a WorkStream note (web patch 650; the requester, Dec 4, 2026:
 * "give a special mention to the +++ create client quick entry panel. Show how that works separately"). It opens the
 * first time the box shows. How to write a tour: `components/trainer/Readme-trainer.md`.
 *
 * Web patch 657 (Dec 5, 2026): one more step, the `‹ 2 of 3 ›` arrows for several people in one paste; it shows only
 * when the box has them. Web patch 707: version 2, for that
 * step and the duplicate question (web patch 670).
 */

import type { TrainerTour } from '@/components/trainer/trainerTypes'
import { CheckFieldPicture, CreatedChipPicture, PasteFillPicture } from './WorkstreamTourPictures'

export const WORKSTREAM_NEW_CONTACT_TOUR_ID = 'workstream-new-contact'

export const workstreamNewContactTour: TrainerTour = {
  id: WORKSTREAM_NEW_CONTACT_TOUR_ID,
  version: 2,
  changes: [{ version: 2, date: 'Dec 13, 2026', what: 'It steps through several people in one paste, and shows possible duplicates before it creates.' }],
  name: 'New contact from a note',
  area: 'Workstream',
  opensFirst: true,
  steps: [
    {
      id: 'type',
      target: ['new-contact-type-row'],
      title: 'Contact type',
      body: 'You typed **+++** in a note. Choose **Non-client**, **Lead**, **Business** or **Client**. A new client gets the next client number and its general matter, matter 0.',
      summary: { text: 'Non-client, Lead, Business or Client.', place: 'below' },
    },
    {
      id: 'paste',
      target: ['new-contact-paste', 'new-contact-paste-row'],
      title: 'Paste, and the fields fill in',
      // Web patch 665: the box becomes "Input received - click to view" once text is pasted (web patch 664).
      body: 'Paste an email signature or an address. The fields fill in at once. The box then shows **Input received**: click it to see the text or clear it. The text is not saved.',
      art: <PasteFillPicture />,
      summary: { text: 'Paste a signature; fields fill in.', place: 'below' },
    },
    {
      id: 'ai',
      target: ['new-contact-ai-row'],
      title: 'Read with AI',
      body: '**Read with AI** sends the pasted text to the firm’s AI model, only when you press it. **Stop** ends the wait.',
      summary: { text: 'Only when pressed.', place: 'below' },
    },
    {
      id: 'people',
      target: ['new-contact-stepper'],
      title: 'Several people in the text',
      body: 'When the AI finds other people or businesses, step through them with the arrows. Create each one you want; every one created goes into the note.',
      summary: { text: 'Arrows step through the other people.', place: 'below' },
    },
    {
      id: 'check',
      target: ['new-contact-first-name-row', 'new-contact-business-row', 'new-contact-city-row'],
      title: 'Check the guesses',
      body: 'A field marked **Check** is a guess. Correct it, or press Check to keep it. Notes are saved with the contact.',
      art: <CheckFieldPicture />,
      summary: { text: 'Check marks a guess.', place: { inside: 'check' } },
    },
    {
      id: 'create',
      target: ['new-contact-actions-row'],
      title: 'Create, and it is in your note',
      body: '**Create** saves the contact and puts it into the note as a link. If they may already be in KR Homebase, it lists them first: **Use this one** takes that contact.',
      art: <CreatedChipPicture />,
      summary: { text: 'Create adds it to the note.', place: 'above' },
    },
  ],
}
