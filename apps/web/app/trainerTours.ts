// file: apps/web/app/trainerTours.ts
/**
 * Every help tour, in the order Preferences lists them (`docs/15_Trainer_Help_Tours_Plan.md`). Each feature owns its
 * tour; this list hands them to `TrainerProvider`, so no feature imports another for it. A new tour is one line here.
 */

import type { TrainerTour } from '@/components/trainer/trainerTypes'
import { feedbackTour } from '@/features/homebase-feedback/trainer/feedbackTour'

export const TRAINER_TOURS: readonly TrainerTour[] = [feedbackTour]
