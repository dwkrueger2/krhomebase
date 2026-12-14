'use client'
// file: apps/web/features/billing/useBillingTour.client.tsx
/**
 * One help tour of the billing screens (web patch 652; the requester, Dec 4, 2026: tours for Billing Plans). The
 * screen gives the element that holds it; the tour greys only that element (`cover="host"`) and its tour flag is drawn
 * at the top right of the part it teaches. Used by the Billing Plans tab, the plan form and the Bill from plan window.
 *
 * Developer access (Report on the cards) follows Dev View's grant (`useDevViewAccess`), as the Workstream tours do.
 */

import type { ReactNode } from 'react'
import { useDevViewAccess } from '@/components/dev-view/devViewAccess'
import { useShellNavigation } from '@/components/shell/shellNavigation'
import TrainerHelpButton from '@/components/trainer/TrainerHelpButton.client'
import { useTrainerTour } from '@/components/trainer/useTrainerTour.client'

export interface BillingTour {
  /** The tour flag, or null while the tour cannot start. */
  button: ReactNode
  /** The open tour, drawn anywhere. */
  overlay: ReactNode
}

/**
 * @param tourId - The tour's id (`features/billing/trainer/`).
 * @param host - The element the tour teaches; null until drawn.
 * @param loaded - The screen's parts are drawn.
 * @param ready - Nothing unsaved: the tour may open by itself.
 * @returns The tour flag and the open tour.
 */
export function useBillingTour(tourId: string, host: HTMLElement | null, loaded = true, ready = true): BillingTour {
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
