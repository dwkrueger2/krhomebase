'use client'
// file: apps/web/features/billing/useBillingTour.client.tsx
/**
 * One help tour of the billing screens (web patch 652; the requester, Dec 4, 2026: tours for Billing Plans). The
 * screen gives the element that holds it; the tour greys only that element (`cover="host"`) and its tour flag is drawn
 * at the top right of the part it teaches. Used by the Billing Plans tab, the plan form and the Bill from plan window.
 *
 * Developer access (Report on the cards) follows Dev View's grant (`useDevViewAccess`), as the Workstream tours do.
 * Since web patch 724 the work is done by `useScreenTour` (`components/trainer/`), which other screens use too.
 */

import { useScreenTour, type ScreenTour } from '@/components/trainer/useScreenTour.client'

export type BillingTour = ScreenTour

/**
 * @param tourId - The tour's id (`features/billing/trainer/`).
 * @param host - The element the tour teaches; null until drawn.
 * @param loaded - The screen's parts are drawn.
 * @param ready - Nothing unsaved: the tour may open by itself.
 * @returns The tour flag and the open tour.
 */
export function useBillingTour(tourId: string, host: HTMLElement | null, loaded = true, ready = true): BillingTour {
  return useScreenTour(tourId, host, loaded, ready)
}
