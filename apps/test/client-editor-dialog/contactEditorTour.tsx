// file: apps/test/client-editor-dialog/contactEditorTour.tsx
/**
 * Help tour of the contact editor's **Paste & fill** design (web patch 657; the requester, Dec 5, 2026: "Yes make a new
 * help tour"). It opens the first time that design shows, greys only the editor, and leaves out a step whose part is not
 * on screen (the people arrows show only when the text names several; the office only for a client). How to write a
 * tour: `components/trainer/Readme-trainer.md`.
 *
 * Parked (web patch 659): not listed in `app/trainerTours.ts` while the design is worked on in `apps/test`. When the
 * design moves into `apps/web`, this file goes back to `features/contacts/trainer/`, is listed again, is named in the
 * trainer's Impeccable brief, and its words are read again against the finished design.
 */

import type { TrainerTour } from '@/components/trainer/trainerTypes'

export const CONTACT_EDITOR_TOUR_ID = 'contact-editor'

export const contactEditorTour: TrainerTour = {
  id: CONTACT_EDITOR_TOUR_ID,
  version: 1,
  name: 'Editing a contact',
  area: 'Contacts',
  opensFirst: true,
  steps: [
    {
      id: 'design',
      target: ['contact-edit-design-toggle'],
      title: 'Two designs, one contact',
      body: '**Paste & fill** is the new editor. **Legacy** is the editor as it was. Switch at any time: what you typed is kept.',
      summary: { text: 'Paste & fill or Legacy; switching keeps your typing.', place: 'below' },
    },
    {
      id: 'paste',
      target: ['contact-edit-paste-section'],
      title: 'Paste, and the fields change',
      body: 'Paste a signature, an address or a letter. **Blue** fields were empty; **orange** fields replaced a saved value; dashed ones are guesses. **Read with AI** sends the text only when pressed.',
      summary: { text: 'Blue filled, orange replaced, dashed is a guess.', place: 'below' },
    },
    {
      id: 'revert',
      target: ['contact-edit-revert-all'],
      title: 'Put a value back',
      body: 'The small arrow beside a marked field puts that field back. **Revert all** puts every marked field back. Nothing is saved until **Save Changes**.',
      summary: { text: 'Revert one field, or all of them.', place: 'below' },
    },
    {
      id: 'people',
      target: ['new-contact-stepper'],
      title: 'Several people in the text',
      body: 'When the AI finds other people or businesses, step through them with the arrows. **Create and relate** adds one as a related contact. Each starts as a non-client.',
      summary: { text: 'Arrows step through the other people.', place: 'below' },
    },
    {
      id: 'office',
      target: ['contact-edit-default-office'],
      title: 'Default office',
      body: 'For a client: **By address** uses the office in the client’s state, or choose one office. Invoices, statements and receipts carry its letterhead.',
      summary: { text: 'The letterhead on this client’s documents.', place: 'above' },
    },
    {
      id: 'save',
      target: ['contact-edit-actions'],
      title: 'Save Changes',
      body: '**Save Changes** turns orange when something differs from the saved contact. Closing first asks **Leave without saving?**',
      summary: { text: 'Orange means there is something to save.', place: 'above' },
    },
  ],
}
