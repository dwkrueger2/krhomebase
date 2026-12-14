// file: apps/web/features/trainer/trainerProgress.ts
/**
 * Whether a help tour should open by itself, and what is saved about it. Pure functions over the preference `trainer`
 * (`TrainerPreference` in the contracts).
 *
 * Web patch 707 (Dec 13, 2026, the requester: "I would rather have a 'read dot' ... to indicate that the UI has changed and
 * invite the user to click and rewatch the tour"): a tour seen at a lower version no longer opens by itself. Its flag
 * shows a red dot instead, until the person plays the tour again (`changesSince`).
 *
 * Until a person chooses (`enabled: null`) tours are on for everyone but a Super Admin (the requester, Dec 2, 2026).
 */

import type { TrainerPreference, TrainerTourProgress } from '@krhomebase/contracts'
import type { TrainerTour, TrainerTourChange } from '@/components/trainer/trainerTypes'

/** Whether help tours open by themselves for this person. */
export function trainerEnabled(preference: TrainerPreference, isSuperAdmin: boolean): boolean {
  return preference.enabled ?? !isSuperAdmin
}

/** Whether this tour should open by itself: tours on, and never seen. */
export function shouldOffer(tour: Pick<TrainerTour, 'id' | 'version'>, preference: TrainerPreference, isSuperAdmin: boolean): boolean {
  if (!trainerEnabled(preference, isSuperAdmin)) return false
  return !preference.tours[tour.id]
}

/**
 * What changed in a tour since the person saw it; empty when there is nothing new, the tour was never seen, or the
 * person switched it off. Whether tours open by themselves does not matter: a dot opens nothing.
 */
export function changesSince(tour: Pick<TrainerTour, 'id' | 'version' | 'changes'>, preference: TrainerPreference): readonly TrainerTourChange[] {
  const seen = preference.tours[tour.id]
  if (!seen || seen.state === 'off') return []
  return (tour.changes ?? []).filter((change) => change.version > seen.version && change.version <= tour.version)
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
