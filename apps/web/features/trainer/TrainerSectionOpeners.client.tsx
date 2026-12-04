'use client'
// file: apps/web/features/trainer/TrainerSectionOpeners.client.tsx
/**
 * Opens the screen of a help tour that names its menu section (`TrainerTour.section`), so a tour can be played from
 * Preferences, or offered by another tour's **Next tour**, while another screen is showing (web patch 650). Drawn once by
 * `app/page.tsx` over the frame (`overlays`), where the shell's navigation is known. It draws nothing.
 */

import { useEffect } from 'react'
import { useShellNavigation } from '@/components/shell/shellNavigation'
import { useTrainer } from '@/components/trainer/trainerContext'

/** Registers an opener for each tour with a section. */
export default function TrainerSectionOpeners() {
  const { tours, registerOpener } = useTrainer()
  const { openSection } = useShellNavigation()
  useEffect(() => {
    const removals = tours.flatMap((tour) => {
      const section = tour.section
      return section ? [registerOpener(tour.id, () => openSection(section))] : []
    })
    return () => removals.forEach((remove) => remove())
  }, [openSection, registerOpener, tours])
  return null
}
