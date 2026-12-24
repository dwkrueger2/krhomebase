// file: apps/web/features/billing/trainer/timeFeesTour.tsx
/**
 * Help tour of the Time & Fees tab (web patch 722; the requester, Dec 24, 2026: "Build the tour"). It teaches the list
 * in the order a person works: what is shown, adding, selecting and opening, the totals, then what a flat fee adds
 * (+ Work and Reclassify Selected). A part that is not drawn is left out: a billing reader sees no buttons, and a client
 * without a flat fee has neither of the last two. The Reclassify Selected window has its own tour (`reclassifyTour.tsx`).
 * How to write a tour: `components/trainer/Readme-trainer.md`.
 */

import type { TrainerTour } from '@/components/trainer/trainerTypes'

export const TIME_FEES_TOUR_ID = 'billing-time-fees'

export const timeFeesTour: TrainerTour = {
  id: TIME_FEES_TOUR_ID,
  version: 1,
  name: 'Time & Fees',
  area: 'Billing',
  steps: [
    {
      id: 'filters',
      target: ['billing-status-filters'],
      title: 'Choose what the list shows',
      body: 'Press one status or several to see only those entries; **All** shows everything. The **Matter** list above narrows it to one matter.',
      summary: { text: 'Filter by status, or by matter above.', place: 'below' },
    },
    {
      id: 'add',
      target: ['time-fee-add-entry'],
      title: 'Add an entry',
      body: '**Add billing entry** opens the form for time, flat fees and expenses. The Help tab explains each type.',
      summary: { text: 'Add time, a flat fee or an expense.', place: 'above' },
    },
    {
      id: 'rows',
      // Every row without its + Work column, which is the next step's part: two lit parts must not overlap in the summary.
      target: ['time-fee-row-cells'],
      title: 'Select and open entries',
      body: '**Click** selects an entry. **Ctrl+click** adds one, **Shift+click** takes the range, and dragging takes every row you cross. **Double-click**, or press Enter, to open an entry.',
      summary: { text: 'Click selects. Double-click opens.', place: 'below' },
    },
    {
      id: 'add-work',
      target: ['time-fee-add-work:first'],
      title: 'Add work under a flat fee',
      body: '**+ Work** at the end of a flat fee’s row records hours under that fee. The hours are kept and the client is not billed for them.',
      summary: { text: '+ Work records hours under that fee.', place: 'above' },
    },
    {
      id: 'totals',
      target: ['time-fee-footer'],
      title: 'Read the totals',
      body: 'The left side adds up the entries you selected: how many, their hours and their amount. The right side is the amount of every entry shown.',
      summary: { text: 'Selected at the left, all shown at the right.', place: 'below' },
    },
    {
      id: 'reclassify',
      target: ['time-fee-reclassify'],
      title: 'Reclassify Selected',
      body: 'Puts the selected time into a flat fee, or takes it out of one. It stays grey until you select an entry it can change.',
      summary: { text: 'Move selected time in or out of a fee.', place: 'above' },
    },
  ],
}
