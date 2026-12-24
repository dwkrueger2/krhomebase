// file: apps/web/features/billing/trainer/reclassifyTour.tsx
/**
 * Help tour of the Reclassify Selected window (web patch 722; the requester, Dec 24, 2026: "Build the tour"). A window
 * the person opens on purpose, so it goes before the tab's tour (`opensFirst`). It names what each choice does to the
 * client's bill, and that nothing changes until the orange button. How to write a tour:
 * `components/trainer/Readme-trainer.md`.
 */

import type { TrainerTour } from '@/components/trainer/trainerTypes'

export const RECLASSIFY_TOUR_ID = 'billing-reclassify'

export const reclassifyTour: TrainerTour = {
  id: RECLASSIFY_TOUR_ID,
  version: 1,
  name: 'Reclassify Selected',
  area: 'Billing',
  opensFirst: true,
  steps: [
    {
      id: 'include',
      target: ['reclassify-include-row'],
      title: 'Put time into a flat fee',
      body: 'Choose the fee that covers this work. The time becomes **Flat Fee Work**: the hours are kept, and the client is not billed for them.',
      summary: { text: 'Hours kept, billed at $0.00.', place: 'above' },
    },
    {
      id: 'remove',
      target: ['reclassify-remove-row'],
      title: 'Take work out of a fee',
      body: 'Choose what it becomes. **Time** is charged at the entry’s rate, so you must choose its billing status. **No Charge** and **Pro Bono** stay at $0.00.',
      summary: { text: 'Only Time can add to the bill.', place: 'above' },
    },
    {
      id: 'effect',
      target: ['reclassify-effect'],
      title: 'See what it does to the bill',
      body: 'This line says what your choice does to the client’s bill, with the amount when work becomes billable.',
      summary: { text: 'What the choice does to the bill.', place: 'below' },
    },
    {
      id: 'entries',
      target: ['reclassify-entries'],
      title: 'Check each entry',
      body: 'The **Change** column shows what each entry becomes. A grey entry does not change, and the column says why.',
      summary: { text: 'Grey entries do not change.', place: 'below' },
    },
    {
      id: 'save',
      target: ['reclassify-footer'],
      title: 'Nothing changes until you save',
      body: 'The orange button says how many entries change and saves them all together. **Cancel** leaves them as they were.',
      summary: { text: 'The orange button saves the change.', place: 'below' },
    },
  ],
}
