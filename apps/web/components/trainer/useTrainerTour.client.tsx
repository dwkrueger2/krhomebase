'use client'
// file: apps/web/components/trainer/useTrainerTour.client.tsx
/**
 * A screen's help tour: it opens by itself the first time, and again from the ? button or Preferences.
 *
 * The screen gives the element that holds it (`host`), says when it is `loaded` (its data read, so the parts are there)
 * and `ready` (nothing unsaved, the right page showing), and draws `overlay` anywhere. The tour opens by itself at most once while the screen stays open.
 */

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { L } from '@/lib/KRUtilities'
import { useTrainer } from './trainerContext'
import TrainerOverlay from './TrainerOverlay.client'

export interface TrainerTourOptions {
  tourId: string
  host: HTMLElement | null
  cover: 'window' | 'host'
  isDeveloper: boolean
  /** False while the screen is loading, or shows another page: no tour opens, not even one asked for. */
  loaded: boolean
  /** False while the screen holds unsaved work: the tour does not open by itself. */
  ready: boolean
  onOpenSettings?: () => void
  /** Internal Developers: starts Pick in this window, where the screen has one. */
  onPick?: () => void
  /** Pick is on in this window. */
  hold?: boolean
}

/** @returns Whether the tour exists, its name, how to start it, and the open tour to draw. */
export function useTrainerTour({ tourId, host, cover, isDeveloper, loaded, ready, onOpenSettings, onPick, hold }: TrainerTourOptions): { available: boolean; name: string; start: () => void; overlay: ReactNode } {
  const trainer = useTrainer()
  const { clearRequest, requested, shouldOffer } = trainer
  const tour = trainer.tours.find((item) => item.id === tourId)
  const [open, setOpen] = useState(false)
  const offered = useRef(false)

  useEffect(() => {
    if (!tour || !host || !loaded || open) return
    const asked = requested === tourId
    if (!asked && (!ready || offered.current || !shouldOffer(tourId))) return
    offered.current = true
    if (asked) clearRequest()
    L(`[TRAINER_TOUR:42] open tour=${tourId} asked=${asked}`)
    setOpen(true)
  }, [clearRequest, host, loaded, open, ready, requested, shouldOffer, tour, tourId])

  const overlay =
    open && tour && host ? (
      <TrainerOverlay
        cover={cover}
        host={host}
        isDeveloper={isDeveloper}
        noticeSeen={trainer.preference.skipHintSeen}
        onEnd={(end) => {
          L(`[TRAINER_TOUR:54] end tour=${tourId} how=${end}`)
          setOpen(false)
          if (end !== 'closed') trainer.endTour(tourId, end)
        }}
        onNoticeShown={trainer.markNoticeSeen}
        onOpenSettings={onOpenSettings}
        onPick={onPick}
        onReport={trainer.report}
        hold={hold}
        tour={tour}
      />
    ) : null

  return { available: Boolean(tour), name: tour?.name ?? '', start: () => setOpen(true), overlay }
}
