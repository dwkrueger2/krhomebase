// file: apps/web/features/billing/trainer/billFromPlanTour.tsx
/**
 * Help tour of the Bill from plan window (web patch 652; the requester, Dec 4, 2026). A window the person opens on
 * purpose, so it goes before the tab's tour (`opensFirst`). It ends with what comes after the draft: lock it, then post
 * the payment (payments go only to locked invoices). How to write a tour: `components/trainer/Readme-trainer.md`.
 * Web patch 654: the first step's words name **Divide** (the plan invoice); the version was not raised (the requester
 * decides when a tour shows again).
 */

import type { TrainerTour } from '@/components/trainer/trainerTypes'

export const BILL_FROM_PLAN_TOUR_ID = 'bill-from-plan'

export const billFromPlanTour: TrainerTour = {
  id: BILL_FROM_PLAN_TOUR_ID,
  version: 1,
  name: 'Bill from plan',
  area: 'Billing',
  opensFirst: true,
  steps: [
    {
      id: 'modes',
      target: ['bill-from-plan-modes'],
      title: 'How much to bill',
      body: '**Percent of plan fee** and **Amount** bill part of the plan; **Divide** says how: **The invoice as a whole** (the usual way), each phase in order, or in proportion. **By line** types each line’s part.',
      summary: { text: 'Percent or Amount fills lines in order.', place: 'below' },
    },
    {
      id: 'inputs',
      target: ['bill-from-plan-inputs'],
      title: 'Amount and invoice date',
      body: 'Type the percent or the amount, and the date the invoice will carry. A plan with nothing billed starts at 50%.',
      summary: { text: 'The amount and the invoice date.', place: 'below' },
    },
    {
      id: 'preview',
      target: ['bill-from-plan-preview'],
      title: 'Check the preview',
      body: 'Each line shows what is left, what this invoice bills and what is left after it. A line is never billed past its fee.',
      summary: { text: 'What this invoice bills of each line.', place: 'below' },
    },
    {
      id: 'create',
      target: ['bill-from-plan-footer'],
      title: 'Create draft invoice',
      body: 'This makes a **draft** and opens it. Add a discount as its Write Off, then **Lock** it. A payment can be posted only to a locked invoice.',
      summary: { text: 'Then lock the draft and post the payment.', place: 'above' },
    },
  ],
}
