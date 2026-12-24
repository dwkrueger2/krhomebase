// file: apps/web/features/billing/trainer/timeEntryTour.tsx
/**
 * Help tour of the time and fee entry dialog, Add and Edit (web patch 711; the requester, Dec 22, 2026: "Lets build a
 * tour for this page and develop a script for the audio file to read the tour"). A window the person opens on purpose,
 * so it goes first (`opensFirst`). The Assigned FFS step shows only for Flat Fee Work (a step whose part is not drawn
 * is left out). Version 2 (web patch 712): the teal FFW banner, the info box and the lock. The spoken script of the same steps is `billing-time-entry` in
 * `packages/contracts/src/narrations/billing.ts`, played by the card's Listen (`narration`, web patch 721); change the two
 * together. How to write a tour:
 * `components/trainer/Readme-trainer.md`.
 */

import { BILLING_TIME_ENTRY_NARRATION } from '@krhomebase/contracts'
import type { TrainerTour } from '@/components/trainer/trainerTypes'

export const TIME_ENTRY_TOUR_ID = 'billing-time-entry'

export const timeEntryTour: TrainerTour = {
  id: TIME_ENTRY_TOUR_ID,
  version: 5,
  changes: [{ version: 2, date: 'Dec 22, 2026', what: 'Flat Fee Work has a teal banner and FFW title; a lock shows an entry on an invoice.' },
    { version: 3, date: 'Dec 22, 2026', what: 'Expense Recovery is a new type; Flat Fee Work stays free when its fee is invoiced.' },
    { version: 4, date: 'Dec 23, 2026', what: 'An expense may be covered by a flat fee (Covered by FFS).' },
    { version: 5, date: 'Dec 23, 2026', what: 'No Charge and Pro Bono are new types: the hours are kept and bill $0.00.' },
  ],
  name: 'Entering time and fees',
  area: 'Billing',
  opensFirst: true,
  narration: BILLING_TIME_ENTRY_NARRATION,
  steps: [
    {
      id: 'matter',
      target: ['edit-time-fee-header'],
      title: 'The matter comes first',
      body: 'The list at the right of **Matter-based billing** is the matter this entry is billed to. Check it first: an invoice bills one matter.',
      summary: { text: 'Check the matter first.', place: 'below' },
    },
    {
      id: 'type',
      target: ['edit-time-fee-entry-type'],
      title: 'What kind of entry',
      body: '**Time** bills by the hour; **No Charge** and **Pro Bono** keep hours at $0.00. **Flat Fee Service** is one price. **Flat Fee Work** is hours under a fee. **Expense Recovery** bills a cost, unless a fee covers it.',
      summary: { text: 'Time, no charge, a flat fee, its work, or an expense.', place: 'below' },
    },
    {
      id: 'fee',
      target: ['edit-time-fee-included-in', 'edit-time-fee-no-fee'],
      title: 'Assigned FFS',
      body: 'Flat Fee Work must be attached to a Flat Fee Service of this matter. Choose it here. Press the **i** beside the label to read how it works.',
      summary: { text: 'Work is attached to its flat fee.', place: 'below' },
    },
    {
      id: 'details',
      target: ['edit-time-fee-details-row'],
      title: 'Date, person and category',
      body: 'Enter the day the work was done, who did it, and an **Activity category**. Save waits for a category; choose **Type your own** when none fits.',
      summary: { text: 'Save waits for a category.', place: 'below' },
    },
    {
      id: 'amount',
      target: ['edit-time-fee-amount-row'],
      title: 'Hours and rate',
      body: 'Type the hours in tenths. The rate starts at your default class. Flat Fee Work, No Charge and Pro Bono still need the hours; their value is shown, never billed.',
      summary: { text: 'Hours are always required.', place: 'below' },
    },
    {
      id: 'description',
      target: ['edit-time-fee-description-row'],
      title: 'What the client reads',
      body: 'The **Billing description** prints on the invoice. Say it with the microphone, or press **Tidy** to have the AI suggest the words, hours and category.',
      summary: { text: 'The description prints on the invoice.', place: 'above' },
    },
    {
      id: 'save',
      target: ['edit-time-fee-footer'],
      title: 'Save Changes',
      body: '**Save Changes** shows while there are changes. A **lock** beside the id means the entry is on an invoice: Move and Delete are off. Flat Fee Work under an invoiced fee stays free (open padlock).',
      summary: { text: 'Save Changes shows while there are changes.', place: 'above' },
    },
  ],
}
