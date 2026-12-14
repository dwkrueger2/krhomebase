'use client'
// file: apps/web/features/overview/MainOverviewTour.client.tsx
/**
 * The main overview's help tour (web patch 650; `trainer/overviewTour.tsx`): its tour flag, beside the application's name
 * in the top bar (`topBarTour` of `ApplicationShell`, placed by `app/page.tsx`), and the open tour, which greys the whole
 * window. Its host is the application frame (`data-kr-id="krhomebase-application-shell"`), found once drawn.
 *
 * Developer access (Report on the cards) follows Dev View's grant (`useDevViewAccess`).
 */

import { useEffect, useState } from 'react'
import { useDevViewAccess } from '@/components/dev-view/devViewAccess'
import { useShellNavigation } from '@/components/shell/shellNavigation'
import TrainerHelpButton from '@/components/trainer/TrainerHelpButton.client'
import { useTrainerTour } from '@/components/trainer/useTrainerTour.client'
import { MAIN_OVERVIEW_TOUR_ID } from './trainer/overviewTour'

/** Renders the flag and, while open, the tour. */
export default function MainOverviewTour() {
  const [host, setHost] = useState<HTMLElement | null>(null)
  const { openSection } = useShellNavigation()
  useEffect(() => {
    setHost(document.querySelector<HTMLElement>('[data-kr-id="krhomebase-application-shell"]'))
  }, [])
  const tour = useTrainerTour({
    tourId: MAIN_OVERVIEW_TOUR_ID,
    host,
    cover: 'window',
    isDeveloper: useDevViewAccess(),
    loaded: host !== null,
    ready: true,
    onOpenSettings: () => openSection('user-settings', 'user-settings'),
  })
  return (
    <>
      {tour.available ? <TrainerHelpButton changes={tour.changes} name={tour.name} onStart={tour.start} /> : null}
      {tour.overlay}
    </>
  )
}
