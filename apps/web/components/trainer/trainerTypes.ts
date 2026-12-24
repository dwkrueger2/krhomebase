// file: apps/web/components/trainer/trainerTypes.ts
/**
 * The shape of a help tour (`docs/15_Trainer_Help_Tours_Plan.md`). A tour is data, kept in the feature it teaches
 * (`features/<area>/trainer/`), so a person or an AI can write one and a test can check it. How to write one:
 * `Readme-trainer.md` in this folder.
 */

import type { NarrationScript } from '@krhomebase/contracts'
import type { ReactNode } from 'react'

/** Who sees a step or a picture. `developer`: holds developer access. `staff`: everyone else. Left out: everyone. */
export type TrainerAudience = 'developer' | 'staff'

/** One drawn picture of a cascade. Never a real screenshot, so no client data can appear. */
export interface TrainerPicture {
  id: string
  audience?: TrainerAudience
  title: string
  text: string
  art: ReactNode
}

/** Where a step's note goes in the summary: over its part, under it, or on an empty area inside another step's part. */
export type TrainerSummaryPlace = 'above' | 'below' | { inside: string }

export interface TrainerStep {
  /** Unique in its tour; part of the card's marker, `trainer-step-<tour>-<step>`. */
  id: string
  audience?: TrainerAudience
  /**
   * `data-kr-element` values of the part to light up. Several are joined into one bright area. `marker:first` takes only
   * the first one on the page, for one row of a list (web patch 650).
   */
  target: readonly string[]
  title: string
  /** Plain words; `**bold**` is drawn bold. Left out when the pictures carry the words. */
  body?: string
  /** A drawing under the words. */
  art?: ReactNode
  /** Overlapping pictures, one in front at a time; Next and Back move through them. */
  pictures?: readonly TrainerPicture[]
  /** The short note for the summary. */
  summary: { text: string; place: TrainerSummaryPlace }
}

/** What one version of a tour says is new (web patch 707). */
export interface TrainerTourChange {
  /** The version that brought it: 2 or more. */
  version: number
  /** The day it changed, such as "Dec 13, 2026". */
  date: string
  /** What changed on the screen, for the flag's tip: one plain sentence, 20 words at most. */
  what: string
}

export interface TrainerTour {
  /** Lowercase letters, digits and hyphens; the key its progress is saved under. */
  id: string
  /**
   * Starts at 1. Raise it, with a line in `changes`, when what the tour teaches changed on the screen. People who saw an
   * earlier version get a red dot on the tour flag; the tour never opens again by itself (web patch 707).
   */
  version: number
  /** One line for each version after the first, oldest first (`tours.test.ts` checks that none is missing). */
  changes?: readonly TrainerTourChange[]
  name: string
  /** Heading it is listed under in Preferences. */
  area: string
  steps: readonly TrainerStep[]
  /**
   * The tour the summary offers next ("Next tour"), usually the next part of the same screen (the requester, Dec 4,
   * 2026). Offered only while that tour can start: its screen is showing, or it can open itself.
   */
  next?: string
  /**
   * The menu section whose screen holds the tour (`components/shell/navigation.ts` ids), so Preferences and Next tour
   * can open that screen first (`features/trainer/TrainerSectionOpeners`). Left out: the screen opens itself
   * (`registerOpener`) or is always showing.
   */
  section?: string
  /**
   * A part the person opens on purpose (a window, a box): its tour goes before the tours of the screen behind it, which
   * would otherwise go first in list order (web patch 650).
   */
  opensFirst?: boolean
  /**
   * The spoken script (stage 8, web patch 721): its steps have this tour's step ids, in the same order. The card then has
   * **Listen**, and the tour moves on as each step is read. Nothing is read until the person presses it.
   */
  narration?: NarrationScript
}

/** A box in window pixels. */
export interface TrainerBox {
  left: number
  top: number
  width: number
  height: number
}
