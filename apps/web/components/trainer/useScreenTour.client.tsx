'use client'
// file: apps/web/components/trainer/useScreenTour.client.tsx
/**
 * One help tour of one screen: its tour flag and its open tour (web patch 724). The screen gives the element that holds
 * it; the tour greys only that element (`cover="host"`). Taken out of `useBillingTour` when LeadStream and Clients &
 * Contacts got their tours, so a screen with one tour needs no hook of its own.
 *
 * Developer access (Report on the cards) follows Dev View's grant (`useDevViewAccess`), as the Workstream tours do.
 */

import type { ReactNode } from 'react'
import { useDevViewAccess } from '@/components/dev-view/devViewAccess'
import { useShellNavigation } from '@/components/shell/shellNavigation'
import TrainerHelpButton from '@/components/trainer/TrainerHelpButton.client'
import { useTrainerTour } from '@/components/trainer/useTrainerTour.client'

export interface ScreenTour {
  /** The tour flag, or null while the tour cannot start. */
  button: ReactNode
  /** The open tour, drawn anywhere. */
  overlay: ReactNode
}

/**
 * @param tourId - The tour's id (`features/<area>/trainer/`).
 * @param host - The element the tour teaches; null until drawn.
 * @param loaded - The screen's parts are drawn.
 * @param ready - Nothing unsaved: the tour may open by itself.
 * @returns The tour flag and the open tour.
 */
export function useScreenTour(tourId: string, host: HTMLElement | null, loaded = true, ready = true): ScreenTour {
  const { openSection } = useShellNavigation()
  const tour = useTrainerTour({
    tourId,
    host,
    cover: 'host',
    isDeveloper: useDevViewAccess(),
    loaded,
    ready,
    onOpenSettings: () => openSection('user-settings', 'user-settings'),
  })
  return {
    button: loaded && tour.available ? <TrainerHelpButton changes={tour.changes} name={tour.name} onStart={tour.start} /> : null,
    overlay: tour.overlay,
  }
}
