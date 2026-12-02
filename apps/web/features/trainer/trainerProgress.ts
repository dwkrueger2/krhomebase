// file: apps/web/features/trainer/trainerProgress.ts
/**
 * Whether a help tour should open by itself, and what is saved about it. Pure functions over the preference `trainer`
 * (`TrainerPreference` in the contracts).
 *
 * Until a person chooses (`enabled: null`) tours are on for everyone but a Super Admin (the requester, Dec 2, 2026).
 */

import type { TrainerPreference, TrainerTourProgress } from '@krhomebase/contracts'
import type { TrainerTour } from '@/components/trainer/trainerTypes'

/** Whether help tours open by themselves for this person. */
export function trainerEnabled(preference: TrainerPreference, isSuperAdmin: boolean): boolean {
  return preference.enabled ?? !isSuperAdmin
}

/** Whether this tour should open by itself: tours on, and not seen, or seen at a lower version. */
export function shouldOffer(tour: Pick<TrainerTour, 'id' | 'version'>, preference: TrainerPreference, isSuperAdmin: boolean): boolean {
  if (!trainerEnabled(preference, isSuperAdmin)) return false
  const seen = preference.tours[tour.id]
  return !seen || (seen.state !== 'off' && seen.version < tour.version)
}

/** The preference with one tour's state recorded at its present version. */
export function withTourState(preference: TrainerPreference, tour: Pick<TrainerTour, 'id' | 'version'>, state: TrainerTourProgress['state']): TrainerPreference {
  return { ...preference, tours: { ...preference.tours, [tour.id]: { state, version: tour.version } } }
}

/**
 * The preference after a tour ended. A tour the person switched off and then played by hand stays off.
 *
 * @param end - `done` or `skipped`.
 */
export function afterTour(preference: TrainerPreference, tour: Pick<TrainerTour, 'id' | 'version'>, end: 'done' | 'skipped'): TrainerPreference {
  return preference.tours[tour.id]?.state === 'off' ? preference : withTourState(preference, tour, end)
}

/** The preference with one tour not seen. */
export function withoutTour(preference: TrainerPreference, tourId: string): TrainerPreference {
  const tours = { ...preference.tours }
  delete tours[tourId]
  return { ...preference, tours }
}
