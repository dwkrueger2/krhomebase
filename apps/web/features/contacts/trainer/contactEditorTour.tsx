// file: apps/web/features/contacts/trainer/contactEditorTour.tsx
/**
 * Help tour of the contact editor's **Paste & fill** design (web patch 657; the requester, Dec 5, 2026: "Yes make a new
 * help tour"). It greys only the editor and leaves out a step whose part is not on screen (the people column shows only
 * when Read with AI finds other people; the client account only for a client). How to write a tour:
 * `components/trainer/Readme-trainer.md`.
 *
 * Web patch 663 (the requester, Dec 6, 2026: "Make a tour for this edit contact"): written again for the design as it is
 * now (the paste square, phone rows with kinds, the client account at the top, the people column with its Ignore buttons
 * and duplicate question), and running in the design: `ContactEditPreview` adds it with the trainer's `registerTour`
 * while the design shows, because `app/trainerTours.ts` (the deployed app) never imports `apps/test`.
 *
 * Web patch 665 (the requester, Dec 6, 2026: "Remove Legacy editor"): the design is the contact editor, so this tour
 * moved here, is listed in `app/trainerTours.ts` (checked by `features/trainer/tours.test.ts`) and is named in the
 * trainer's Impeccable brief.
 */

import type { TrainerTour } from '@/components/trainer/trainerTypes'

export const CONTACT_EDITOR_TOUR_ID = 'contact-editor'

export const contactEditorTour: TrainerTour = {
  id: CONTACT_EDITOR_TOUR_ID,
  version: 2,
  changes: [{ version: 2, date: 'Dec 6, 2026', what: 'The editor was redesigned: paste to fill, phone kinds, and other people found in the text.' }],
  name: 'Editing a contact',
  area: 'Contacts',
  opensFirst: true,
  steps: [
    {
      id: 'paste',
      target: ['contact-edit-paste-section'],
      title: 'Paste, and the fields change',
      body: 'Paste a signature, an address or a letter into the square. **Blue** fields were empty, **orange** replaced a saved value, dashed ones are guesses. **Read with AI** sends the text only when pressed.',
      summary: { text: 'Blue filled, orange replaced, dashed is a guess.', place: 'below' },
    },
    {
      id: 'revert',
      target: ['contact-edit-paste'],
      title: 'Put values back',
      body: 'The arrow beside a marked field puts that field back. **Revert all** puts every one back, and **Re-apply** returns them. **Clear input** empties the paste and puts everything back as saved.',
      summary: { text: 'Revert one, Revert all, or Clear input.', place: 'below' },
    },
    {
      id: 'phones',
      target: ['contact-edit-paste-contact-methods'],
      title: 'Phones by kind',
      body: 'Each number has a kind: Cell, Office, Home, Fax or Other. Labels in the text, such as **c**, **ofc** or **fx**, choose it. The handset with a plus adds a row; the bin removes one.',
      summary: { text: 'Kinds come from labels; + adds a number.', place: 'below' },
    },
    {
      id: 'client',
      target: ['contact-edit-paste-client'],
      title: 'The client account',
      body: '**Is Client** opens a client account with its number. **People** chooses who else is on the account and who receives bills. The **Default office** puts its letterhead on invoices, statements and receipts.',
      summary: { text: 'Client number and the office letterhead.', place: 'below' },
    },
    {
      id: 'people',
      target: ['contact-edit-people-column'],
      title: 'Other people in the text',
      body: 'Read with AI lists other people or businesses here. **Create and relate** adds one to Related contacts, and asks first when it looks like a contact already saved. **Ignore** removes one, or all.',
      summary: { text: 'Create and relate, or Ignore.', place: 'below' },
    },
    {
      id: 'save',
      target: ['contact-edit-actions'],
      title: 'Save Changes',
      body: 'Nothing is saved until **Save Changes**. Closing with changes asks **Leave without saving?**',
      summary: { text: 'Nothing is saved until Save Changes.', place: 'above' },
    },
  ],
}
