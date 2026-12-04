// file: apps/web/features/billing/trainer/billingPlansTour.tsx
/**
 * Help tour of the Billing Plans tab (web patch 652; the requester, Dec 4, 2026: "Build the tours"). It teaches the
 * whole process first (the four steps at the top of the tab), then one plan: its next step, its totals, its lines and
 * its buttons. With no plan yet it teaches the steps, New plan and the empty list. The plan form and Bill from plan have
 * tours of their own (`billingPlanFormTour.tsx`, `billFromPlanTour.tsx`). How to write a tour:
 * `components/trainer/Readme-trainer.md`.
 */

import type { TrainerTour } from '@/components/trainer/trainerTypes'

export const BILLING_PLANS_TOUR_ID = 'billing-plans'

export const billingPlansTour: TrainerTour = {
  id: BILLING_PLANS_TOUR_ID,
  version: 1,
  name: 'Billing Plans',
  area: 'Billing',
  steps: [
    {
      id: 'process',
      target: ['billing-plans-guide'],
      title: 'Billing a flat fee in parts',
      body: 'A billing plan bills a flat-fee engagement in parts: a deposit first, then the rest as each piece of work is done. These four steps are the whole process.',
      summary: { text: 'The whole process, in four steps.', place: 'below' },
    },
    {
      id: 'new-plan',
      target: ['billing-plan-new'],
      title: 'Start with New plan',
      body: 'First enter each piece of work whole in **Time & Fees** as a Flat Fee Service. Then **New plan** lists those entries as the plan’s lines.',
      summary: { text: 'Enter the work, then New plan.', place: 'below' },
    },
    {
      id: 'empty',
      target: ['billing-plans-empty'],
      title: 'Your plans show here',
      body: 'Each plan of this client shows here as a card, with what is billed, what is paid and what to do next.',
      summary: { text: 'Each plan shows here as a card.', place: 'below' },
    },
    {
      id: 'next-step',
      target: ['billing-plan-next:first'],
      title: 'What to do next',
      body: 'Each plan says what to do next, and its button does it: open the draft invoice, **Bill from plan**, or go to **Payments**.',
      summary: { text: 'The next step and its button.', place: 'below' },
    },
    {
      id: 'totals',
      target: ['billing-plan-totals:first'],
      title: 'The plan’s totals',
      body: '**Fee** is the whole engagement; **Billed** and **Not yet billed** divide it. **Paid** and **Owed** are those of the invoices that bill this plan.',
      summary: { text: 'Fee, billed, not yet billed, paid, owed.', place: 'below' },
    },
    {
      id: 'lines',
      target: ['billing-plan-line-table:first'],
      title: 'Lines and their invoices',
      body: 'Each line is one flat-fee entry: its fee, what is billed and what is left. Press an invoice number to open it. A **draft** must be locked before a payment.',
      summary: { text: 'Press an invoice number to open it.', place: 'below' },
    },
    {
      id: 'actions',
      target: ['billing-plan-actions:first'],
      title: 'Bill, change or remove',
      body: '**Bill from plan** makes a draft invoice for part of the plan. **Edit** changes the title, notes, labels and order. Once a part is billed, its entries are locked.',
      summary: { text: 'Bill from plan makes the draft invoice.', place: 'below' },
    },
  ],
}
