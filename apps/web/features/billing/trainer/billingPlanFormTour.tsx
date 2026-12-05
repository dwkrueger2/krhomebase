// file: apps/web/features/billing/trainer/billingPlanFormTour.tsx
/**
 * Help tour of the billing plan form, New plan and Edit (web patch 652; the requester, Dec 4, 2026). A window the
 * person opens on purpose, so it goes before the tab's tour (`opensFirst`). For a new plan with no lines yet, the
 * labels step is left out. How to write a tour: `components/trainer/Readme-trainer.md`.
 */

import type { TrainerTour } from '@/components/trainer/trainerTypes'

export const BILLING_PLAN_FORM_TOUR_ID = 'billing-plan-form'

export const billingPlanFormTour: TrainerTour = {
  id: BILLING_PLAN_FORM_TOUR_ID,
  version: 1,
  name: 'Making a billing plan',
  area: 'Billing',
  opensFirst: true,
  steps: [
    {
      id: 'fields',
      target: ['billing-plan-fields'],
      title: 'Matter, title and notes',
      body: 'Choose the matter the work is entered on. The **title** names the engagement. **Notes** are for staff only and never print.',
      summary: { text: 'Notes are for staff; they never print.', place: 'below' },
    },
    {
      id: 'entries',
      target: ['billing-plan-entry-choices', 'billing-plan-no-choices'],
      title: 'Add the flat-fee entries',
      body: 'Each flat-fee entry on this matter that is not billed yet is listed. Press **Add** to make it a line. None listed? Enter the work in **Time & Fees** first.',
      summary: { text: 'Add makes an entry a line.', place: 'above' },
    },
    {
      id: 'lines',
      target: ['billing-plan-lines'],
      title: 'Labels and order',
      body: 'Give each line a label, such as **Phase I - Exhibit A**; it prints on the invoice. The arrows set their order, which is the order a deposit fills them when the plan divides each phase in order.',
      summary: { text: 'Labels print; the order decides the deposit.', place: 'below' },
    },
    {
      id: 'save',
      target: ['billing-plan-dialog-footer'],
      title: 'Save Changes',
      body: '**Save Changes** shows while the plan has changes. Once part of the plan is billed, its matter and entries can no longer change.',
      summary: { text: 'Save Changes shows while there are changes.', place: 'above' },
    },
  ],
}
