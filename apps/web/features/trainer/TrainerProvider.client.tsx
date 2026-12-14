'use client'
// file: apps/web/features/trainer/TrainerProvider.client.tsx
/**
 * Holds the help tours and who has seen what (`docs/15_Trainer_Help_Tours_Plan.md`). Placed by `app/page.tsx` inside
 * `PreferencesProvider`, with the list of tours and whether the person is a Super Admin (tours start off for them).
 *
 * Several tours on one screen (web patch 650): each screen whose tour can start registers it (`registerPresent`); of
 * those not seen, the one first in the list opens by itself, and none opens while another is open (`openTour`).
 *
 * A tour that changed since the person saw it does not open again: its flag shows a red dot (`changesSince`, web patch
 * 707).
 *
 * Progress is the preference `trainer`, saved through `usePreferences().save`. Each change starts from the newest
 * value, so two changes close together both stay. A save that fails is logged and nothing else: the tour has closed,
 * and it may open again the next time KR Homebase is opened. A change made in Preferences says so (`settingsSave`).
 * Tours a screen adds itself (web patch 663): `registerTour` puts a tour the list cannot name (a design in `apps/test`)
 * after the listed ones while that screen shows.
 */

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { TrainerPreference } from '@krhomebase/contracts'
import { TrainerContext, type TrainerState } from '@/components/trainer/trainerContext'
import type { TrainerTour } from '@/components/trainer/trainerTypes'
import { usePreferences } from '@/features/preferences/PreferencesProvider.client'
import { L } from '@/lib/KRUtilities'
import { afterTour, changesSince, shouldOffer, trainerEnabled, withoutTour, withTourState } from './trainerProgress'

export interface TrainerProviderProps {
  tours: readonly TrainerTour[]
  isSuperAdmin: boolean
  children: ReactNode
}

export default function TrainerProvider({ tours: listed, isSuperAdmin, children }: TrainerProviderProps) {
  const { data, save } = usePreferences()
  // Tours a showing screen added itself (web patch 663, `registerTour`), after the listed ones.
  const [added, setAdded] = useState<readonly TrainerTour[]>([])
  const tours = useMemo(() => [...listed, ...added.filter((tour) => !listed.some((each) => each.id === tour.id))], [added, listed])
  const registerTour = useCallback((tour: TrainerTour) => {
    setAdded((now) => (now.some((each) => each.id === tour.id) ? now : [...now, tour]))
    return () => setAdded((now) => now.filter((each) => each !== tour))
  }, [])
  const preference = data.preferences.trainer
  const [requested, setRequested] = useState<string | null>(null)
  const [settingsSave, setSettingsSave] = useState<TrainerState['settingsSave']>('idle')
  const [present, setPresent] = useState<readonly string[]>([])
  const [openTour, setOpenTourState] = useState<string | null>(null)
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
    async (make: (now: TrainerPreference) => TrainerPreference): Promise<boolean> => {
      const next = make(latest.current)
      if (JSON.stringify(next) === JSON.stringify(latest.current)) return true
      latest.current = next
      saving.current += 1
      try {
        await save({ trainer: next })
        return true
      } catch (caught) {
        L(`[TRAINER_PROVIDER:53] save failed error=${caught instanceof Error ? caught.message.slice(0, 120) : 'unknown'}`)
        if (saving.current === 1) latest.current = saved.current
        return false
      } finally {
        saving.current -= 1
      }
    },
    [save],
  )

  const registerOpener = useCallback((id: string, open: () => void) => {
    openers.current.set(id, open)
    return () => {
      if (openers.current.get(id) === open) openers.current.delete(id)
    }
  }, [])

  const registerPresent = useCallback((id: string) => {
    setPresent((now) => (now.includes(id) ? now : [...now, id]))
    return () => setPresent((now) => now.filter((item) => item !== id))
  }, [])

  const setOpenTour = useCallback((id: string, open: boolean) => {
    setOpenTourState((now) => (open ? id : now === id ? null : now))
  }, [])

  const reporter = useRef<((marker: string) => void) | null>(null)
  const registerReporter = useCallback((take: (marker: string) => void) => {
    reporter.current = take
    return () => {
      if (reporter.current === take) reporter.current = null
    }
  }, [])

  /** A change made in Preferences: shown as saving, then done or failed. */
  const changeSetting = useCallback(
    async (make: (now: TrainerPreference) => TrainerPreference): Promise<void> => {
      setSettingsSave('saving')
      setSettingsSave((await change(make)) ? 'idle' : 'failed')
    },
    [change],
  )

  const value = useMemo<TrainerState>(() => {
    const find = (id: string) => tours.find((tour) => tour.id === id)
    return {
      tours,
      enabled: trainerEnabled(preference, isSuperAdmin),
      preference,
      shouldOffer: (id) => {
        const tour = find(id)
        const offered = (item: TrainerTour) => shouldOffer(item, latest.current, isSuperAdmin)
        if (!tour || !offered(tour)) return false
        // A tour on a screen showing now and not seen goes first when it opens first, or else is earlier in the list.
        const rank = (item: TrainerTour) => (item.opensFirst ? 0 : 1) * tours.length + tours.indexOf(item)
        return !tours.some((other) => other !== tour && rank(other) < rank(tour) && present.includes(other.id) && offered(other))
      },
      changesSince: (id) => {
        const tour = find(id)
        return tour ? changesSince(tour, preference) : []
      },
      endTour: (id, end) => {
        const tour = find(id)
        if (tour) void change((now) => afterTour(now, tour, end))
      },
      markNoticeSeen: () => void change((now) => ({ ...now, skipHintSeen: true })),
      settingsSave,
      setEnabled: (enabled) => void changeSetting((now) => ({ ...now, enabled })),
      setTourOff: (id, off) => {
        const tour = find(id)
        if (tour) void changeSetting((now) => (off ? withTourState(now, tour, 'off') : withoutTour(now, id)))
      },
      showAllAgain: () => void changeSetting((now) => ({ ...now, tours: {} })),
      play: (id) => {
        if (!find(id)) return
        setRequested(id)
        openers.current.get(id)?.()
      },
      requested,
      clearRequest: () => setRequested(null),
      report: (marker) => reporter.current?.(marker),
      registerReporter,
      registerOpener,
      registerPresent,
      present,
      openTour,
      setOpenTour,
      canPlay: (id) => Boolean(find(id)) && (present.includes(id) || openers.current.has(id)),
      registerTour,
    }
  }, [change, changeSetting, isSuperAdmin, openTour, preference, present, registerOpener, registerPresent, registerReporter, registerTour, requested, setOpenTour, settingsSave, tours])

  return <TrainerContext.Provider value={value}>{children}</TrainerContext.Provider>
}
