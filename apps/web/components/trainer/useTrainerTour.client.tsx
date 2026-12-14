'use client'
// file: apps/web/components/trainer/useTrainerTour.client.tsx
/**
 * A screen's help tour: it opens by itself the first time, and again from its tour flag or Preferences.
 *
 * The screen gives the element that holds it (`host`), says when it is `loaded` (its data read, so the parts are there)
 * and `ready` (nothing unsaved, the right page showing), and draws `overlay` anywhere. The tour opens by itself at most once while the screen stays open.
 *
 * Several tours on one screen (web patch 650, the requester, Dec 4, 2026): while loaded, the tour tells the provider it
 * can start (`registerPresent`); the first in the list opens by itself first. A tour does not open by itself while
 * another is open, nor later on the same visit once another was shown: the summary's **Next tour** leads on instead,
 * and the rest open by themselves the next time the screen is opened.
 *
 * Web patch 707: `changes`, what is new in the tour since the person saw it, goes to `TrainerHelpButton` for its dot.
 *
 * `layer: 'dialog'` (web patch 664): the screen is one of the app's dialogs, so the tour is drawn over it.
 */

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { L } from '@/lib/KRUtilities'
import { useTrainer } from './trainerContext'
import TrainerOverlay from './TrainerOverlay.client'
import type { TrainerTourChange } from './trainerTypes'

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
  /** `dialog` when the screen is one of the app's dialogs (layer 1000): the tour is drawn over it (web patch 664). */
  layer?: 'page' | 'dialog'
}

/** @returns Whether the tour exists, its name, what is new in it, how to start it, and the open tour to draw. */
export function useTrainerTour({ tourId, host, cover, isDeveloper, loaded, ready, onOpenSettings, onPick, hold, layer }: TrainerTourOptions): { available: boolean; name: string; changes: readonly TrainerTourChange[]; start: () => void; overlay: ReactNode } {
  const trainer = useTrainer()
  const { clearRequest, openTour, present, registerPresent, requested, setOpenTour, shouldOffer } = trainer
  const tour = trainer.tours.find((item) => item.id === tourId)
  const [open, setOpen] = useState(false)
  const offered = useRef(false)
  const showing = Boolean(tour && host && loaded)

  // This tour can start while its screen is loaded.
  useEffect(() => (showing ? registerPresent(tourId) : undefined), [registerPresent, showing, tourId])
  // The provider knows which tour is open.
  useEffect(() => {
    if (!open) return
    setOpenTour(tourId, true)
    return () => setOpenTour(tourId, false)
  }, [open, setOpenTour, tourId])
  // Another tour shown on this visit: this one waits for the next visit, or for Next tour.
  useEffect(() => {
    if (openTour && openTour !== tourId) offered.current = true
  }, [openTour, tourId])

  useEffect(() => {
    if (!tour || !host || !loaded || open) return
    const asked = requested === tourId
    // Wait for the screen's other tours to register, so the first in the list goes first.
    if (!asked && (!ready || offered.current || openTour !== null || !present.includes(tourId) || !shouldOffer(tourId))) return
    offered.current = true
    if (asked) clearRequest()
    L(`[TRAINER_TOUR:62] open tour=${tourId} asked=${asked}`)
    setOpen(true)
  }, [clearRequest, host, loaded, open, openTour, present, ready, requested, shouldOffer, tour, tourId])

  // The tour the summary offers next, while it can start: the one the tour names, else one showing now that is not yet
  // seen or has changed since.
  const nextId = tour?.next ?? present.find((id) => id !== tourId && (!trainer.preference.tours[id] || trainer.changesSince(id).length > 0))
  const nextTour = nextId ? trainer.tours.find((item) => item.id === nextId) : undefined
  const offerNext = nextTour && trainer.canPlay(nextTour.id) ? nextTour : undefined

  const overlay =
    open && tour && host ? (
      <TrainerOverlay
        cover={cover}
        host={host}
        isDeveloper={isDeveloper}
        noticeSeen={trainer.preference.skipHintSeen}
        onEnd={(end) => {
          L(`[TRAINER_TOUR:79] end tour=${tourId} how=${end}`)
          setOpen(false)
          if (end !== 'closed') trainer.endTour(tourId, end)
        }}
        onNoticeShown={trainer.markNoticeSeen}
        onOpenSettings={onOpenSettings}
        onPick={onPick}
        onReport={trainer.report}
        hold={hold}
        layer={layer}
        next={
          offerNext
            ? {
                name: offerNext.name,
                start: () => {
                  L(`[TRAINER_TOUR:92] next tour=${offerNext.id} after=${tourId}`)
                  trainer.play(offerNext.id)
                },
              }
            : undefined
        }
        tour={tour}
      />
    ) : null

  return { available: Boolean(tour), name: tour?.name ?? '', changes: trainer.changesSince(tourId), start: () => setOpen(true), overlay }
}
