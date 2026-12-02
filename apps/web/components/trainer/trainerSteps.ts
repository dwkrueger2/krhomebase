// file: apps/web/components/trainer/trainerSteps.ts
/**
 * Moving through a help tour: which steps a person sees, and what Next, Back and Skip do. Pure functions.
 *
 * Order: each step (and each of its pictures), then the summary, then finished. Skip from a step ends the tour; the
 * one-time notice about turning tours back on (`notice`) comes first when the person has not seen it.
 */

import type { TrainerAudience, TrainerStep, TrainerTour } from './trainerTypes'

export type TrainerPhase = 'step' | 'summary' | 'notice' | 'done' | 'skipped'

export interface TrainerPosition {
  phase: TrainerPhase
  /** The step shown (also the one Back returns to from the summary). */
  step: number
  /** The picture in front, for a step with pictures. */
  picture: number
}

export const TRAINER_START: TrainerPosition = { phase: 'step', step: 0, picture: 0 }

const seenBy = (audience: TrainerAudience | undefined, isDeveloper: boolean): boolean => !audience || audience === (isDeveloper ? 'developer' : 'staff')

/**
 * The steps one person sees.
 *
 * @param tour - The tour.
 * @param isDeveloper - Holds developer access.
 * @param onScreen - Whether a step's part is on the screen now; a step whose part is missing is left out.
 * @returns The steps in order, each with only that person's pictures.
 */
export function stepsFor(tour: TrainerTour, isDeveloper: boolean, onScreen: (step: TrainerStep) => boolean): TrainerStep[] {
  return tour.steps
    .filter((step) => seenBy(step.audience, isDeveloper) && onScreen(step))
    .map((step) => (step.pictures ? { ...step, pictures: step.pictures.filter((picture) => seenBy(picture.audience, isDeveloper)) } : step))
}

const pictureCount = (step: TrainerStep | undefined): number => Math.max(1, step?.pictures?.length ?? 1)

/** Next: the next picture, the next step, the summary, then done. */
export function nextPosition(at: TrainerPosition, steps: readonly TrainerStep[]): TrainerPosition {
  if (at.phase === 'summary') return { ...at, phase: 'done' }
  if (at.phase === 'notice') return { ...at, phase: 'skipped' }
  if (at.phase !== 'step') return at
  if (at.picture + 1 < pictureCount(steps[at.step])) return { ...at, picture: at.picture + 1 }
  if (at.step + 1 < steps.length) return { phase: 'step', step: at.step + 1, picture: 0 }
  return { ...at, phase: 'summary' }
}

/** Back: the picture or step before. The first step stays; the summary returns to the last step's last picture. */
export function backPosition(at: TrainerPosition, steps: readonly TrainerStep[]): TrainerPosition {
  if (at.phase === 'summary') return { phase: 'step', step: steps.length - 1, picture: pictureCount(steps[steps.length - 1]) - 1 }
  if (at.phase !== 'step') return at
  if (at.picture > 0) return { ...at, picture: at.picture - 1 }
  if (at.step > 0) return { phase: 'step', step: at.step - 1, picture: pictureCount(steps[at.step - 1]) - 1 }
  return at
}

/** Skip: the notice once, else skipped. From the summary everything has been seen, so it counts as done. */
export function skipPosition(at: TrainerPosition, noticeSeen: boolean): TrainerPosition {
  if (at.phase === 'summary') return { ...at, phase: 'done' }
  if (at.phase === 'notice' || noticeSeen) return { ...at, phase: 'skipped' }
  return { ...at, phase: 'notice' }
}

/** True when Next leads to the summary, so its button can say so. */
export function nextIsSummary(at: TrainerPosition, steps: readonly TrainerStep[]): boolean {
  return nextPosition(at, steps).phase === 'summary'
}
