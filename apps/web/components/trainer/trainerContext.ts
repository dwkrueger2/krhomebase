// file: apps/web/components/trainer/trainerContext.ts
/**
 * How screens and Preferences reach the help tours. `features/trainer/TrainerProvider` fills this from the person's
 * saved preference; outside it (tests, a screen on its own) there are no tours and nothing is saved. The components
 * here import no feature, as with `ShellPreferencesContext`.
 */

import { createContext, useContext } from 'react'
import { DEFAULT_TRAINER_PREFERENCE, type TrainerPreference } from '@krhomebase/contracts'
import type { TrainerTour, TrainerTourChange } from './trainerTypes'

export interface TrainerState {
  /** Every known tour, for the list in Preferences. */
  tours: readonly TrainerTour[]
  /** Whether tours open by themselves for this person. */
  enabled: boolean
  preference: TrainerPreference
  /** Whether this tour should open by itself now. */
  shouldOffer: (tourId: string) => boolean
  /** What changed in this tour since the person saw it; empty for nothing new (web patch 707). */
  changesSince: (tourId: string) => readonly TrainerTourChange[]
  /** Records that a tour was seen to the end or skipped. */
  endTour: (tourId: string, end: 'done' | 'skipped') => void
  /** Records that the one-time message after Skip was shown. */
  markNoticeSeen: () => void
  /** How the last change made in Preferences went. */
  settingsSave: 'idle' | 'saving' | 'failed'
  /** Turns every tour on or off. */
  setEnabled: (enabled: boolean) => void
  /** Switches one tour off, or back on (not seen). */
  setTourOff: (tourId: string, off: boolean) => void
  /** Sets every tour back to not seen. */
  showAllAgain: () => void
  /** Opens a tour's screen and starts it. Call it inside a click, so a pop-out window is not blocked. */
  play: (tourId: string) => void
  /** The tour `play` asked for, until its screen starts it. */
  requested: string | null
  clearRequest: () => void
  /** Opens Feedback with a marker in its text (Internal Developers; a tour's Report). Call it inside a click. */
  report: (marker: string) => void
  /** Feedback says how to take a reported marker; returns the removal. */
  registerReporter: (take: (marker: string) => void) => () => void
  /** A screen says how to open itself; returns the removal. */
  registerOpener: (tourId: string, open: () => void) => () => void
  /**
   * Web patch 650 (several tours on one screen). A screen whose tour can start now says so; returns the removal. Of
   * the tours showing that have not been seen, the one first in the list opens by itself first.
   */
  registerPresent: (tourId: string) => () => void
  /** The tours whose screens are showing now, in the order they were registered. */
  present: readonly string[]
  /** The tour open now, anywhere; null for none. Another does not open by itself while one is open. */
  openTour: string | null
  setOpenTour: (tourId: string, open: boolean) => void
  /** Whether a tour can start now: its screen is showing, or the screen can open itself (`registerOpener`). */
  canPlay: (tourId: string) => boolean
  /**
   * Web patch 663: a screen adds a tour of its own while it is showing, when the list in `app/trainerTours.ts` cannot
   * name it (a design in `apps/test`, which the deployed app never imports). Returns the removal. A tour already in
   * the list is not added twice.
   */
  registerTour: (tour: TrainerTour) => () => void
}

const nothing = () => undefined

export const TrainerContext = createContext<TrainerState>({
  tours: [],
  enabled: false,
  preference: DEFAULT_TRAINER_PREFERENCE,
  shouldOffer: () => false,
  changesSince: () => [],
  endTour: nothing,
  markNoticeSeen: nothing,
  settingsSave: 'idle',
  setEnabled: nothing,
  setTourOff: nothing,
  showAllAgain: nothing,
  play: nothing,
  requested: null,
  clearRequest: nothing,
  report: nothing,
  registerReporter: () => nothing,
  registerOpener: () => nothing,
  registerPresent: () => nothing,
  present: [],
  openTour: null,
  setOpenTour: nothing,
  canPlay: () => false,
  registerTour: () => nothing,
})

export const useTrainer = (): TrainerState => useContext(TrainerContext)
