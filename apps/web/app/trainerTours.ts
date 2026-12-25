// file: apps/web/app/trainerTours.ts
/**
 * Every help tour, in the order Preferences lists them (`docs/15_Trainer_Help_Tours_Plan.md`). Each feature owns its
 * tour; this list hands them to `TrainerProvider`, so no feature imports another for it. A new tour is one line here.
 *
 * The order also decides which tour opens by itself first when several screens with tours show at once: the earlier
 * one, except that a tour marked `opensFirst` (a window or box the person opened) goes before the rest (web patch 650).
 */

import type { TrainerTour } from '@/components/trainer/trainerTypes'
import { billFromPlanTour } from '@/features/billing/trainer/billFromPlanTour'
import { billingPlanFormTour } from '@/features/billing/trainer/billingPlanFormTour'
import { billingPlansTour } from '@/features/billing/trainer/billingPlansTour'
import { reclassifyTour } from '@/features/billing/trainer/reclassifyTour'
import { timeEntryTour } from '@/features/billing/trainer/timeEntryTour'
import { timeFeesTour } from '@/features/billing/trainer/timeFeesTour'
import { workstreamEditorTour } from '@/features/communications/trainer/workstreamEditorTour'
import { workstreamEntryContextTour } from '@/features/communications/trainer/workstreamEntryContextTour'
import { workstreamFeedTour } from '@/features/communications/trainer/workstreamFeedTour'
import { workstreamNewContactTour } from '@/features/communications/trainer/workstreamNewContactTour'
import { contactEditorTour } from '@/features/contacts/trainer/contactEditorTour'
import { contactsRecentTour } from '@/features/contacts/trainer/contactsRecentTour'
import { feedbackTour } from '@/features/homebase-feedback/trainer/feedbackTour'
import { leadStreamTour } from '@/features/leads/trainer/leadStreamTour'
import { mainOverviewTour } from '@/features/overview/trainer/overviewTour'

export const TRAINER_TOURS: readonly TrainerTour[] = [
  mainOverviewTour,
  workstreamEditorTour,
  workstreamFeedTour,
  workstreamEntryContextTour,
  workstreamNewContactTour,
  // LeadStream, and Clients & Contacts' Recent activity (web patch 724).
  leadStreamTour,
  contactsRecentTour,
  // Billing Plans (web patch 652): the tab, then its two windows.
  billingPlansTour,
  billingPlanFormTour,
  billFromPlanTour,
  // The time and fee entry dialog (web patch 711): opens first when the dialog is opened (`opensFirst`).
  timeEntryTour,
  // The Time & Fees tab and its Reclassify Selected window (web patch 722).
  timeFeesTour,
  reclassifyTour,
  feedbackTour,
  // The contact editor (web patch 665): opens first when the editor is opened (`opensFirst`).
  contactEditorTour,
]
