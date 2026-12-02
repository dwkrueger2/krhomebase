'use client'
// file: apps/web/features/trainer/TrainerProvider.client.tsx
/**
 * Holds the help tours and who has seen what (`docs/15_Trainer_Help_Tours_Plan.md`). Placed by `app/page.tsx` inside
 * `PreferencesProvider`, with the list of tours and whether the person is a Super Admin (tours start off for them).
 *
 * Progress is the preference `trainer`, saved through `usePreferences().save`. Each change starts from the newest
 * value, so two changes close together both stay. A save that fails is logged and nothing else: the tour has closed,
 * and it may open again the next time KR Homebase is opened.
 */

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { TrainerPreference } from '@krhomebase/contracts'
import { TrainerContext, type TrainerState } from '@/components/trainer/trainerContext'
import type { TrainerTour } from '@/components/trainer/trainerTypes'
import { usePreferences } from '@/features/preferences/PreferencesProvider.client'
import { L } from '@/lib/KRUtilities'
import { afterTour, shouldOffer, trainerEnabled, withoutTour, withTourState } from './trainerProgress'

export interface TrainerProviderProps {
  tours: readonly TrainerTour[]
  isSuperAdmin: boolean
  children: ReactNode
}

export default function TrainerProvider({ tours, isSuperAdmin, children }: TrainerProviderProps) {
  const { data, save } = usePreferences()
  const preference = data.preferences.trainer
  const [requested, setRequested] = useState<string | null>(null)
  const openers = useRef(new Map<string, () => void>())
  // The newest value, the saves still on their way included.
  const latest = useRef(preference)
  const saving = useRef(0)
  const saved = useRef(preference)
  useEffect(() => {
    saved.current = preference
    if (saving.current === 0) latest.current = preference
  }, [preference])

  const change = useCallback(
    async (make: (now: TrainerPreference) => TrainerPreference): Promise<void> => {
      const next = make(latest.current)
      if (JSON.stringify(next) === JSON.stringify(latest.current)) return
      latest.current = next
      saving.current += 1
      try {
        await save({ trainer: next })
      } catch (caught) {
        L(`[TRAINER_PROVIDER:53] save failed error=${caught instanceof Error ? caught.message.slice(0, 120) : 'unknown'}`)
        if (saving.current === 1) latest.current = saved.current
      } finally {
        saving.current -= 1
      }
    },
    [save],
  )

  const value = useMemo<TrainerState>(() => {
    const find = (id: string) => tours.find((tour) => tour.id === id)
    return {
      tours,
      enabled: trainerEnabled(preference, isSuperAdmin),
      preference,
      shouldOffer: (id) => {
        const tour = find(id)
        return Boolean(tour && shouldOffer(tour, latest.current, isSuperAdmin))
      },
      endTour: (id, end) => {
        const tour = find(id)
        if (tour) void change((now) => afterTour(now, tour, end))
      },
      markNoticeSeen: () => void change((now) => ({ ...now, skipHintSeen: true })),
      setEnabled: (enabled) => void change((now) => ({ ...now, enabled })),
      setTourOff: (id, off) => {
        const tour = find(id)
        if (tour) void change((now) => (off ? withTourState(now, tour, 'off') : withoutTour(now, id)))
      },
      showAllAgain: () => void change((now) => ({ ...now, tours: {} })),
      play: (id) => {
        if (!find(id)) return
        setRequested(id)
        openers.current.get(id)?.()
      },
      requested,
      clearRequest: () => setRequested(null),
      registerOpener: (id, open) => {
        openers.current.set(id, open)
        return () => {
          if (openers.current.get(id) === open) openers.current.delete(id)
        }
      },
    }
  }, [change, isSuperAdmin, preference, requested, tours])

  return <TrainerContext.Provider value={value}>{children}</TrainerContext.Provider>
}
