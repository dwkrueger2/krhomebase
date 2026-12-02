// file: apps/web/components/trainer/trainerTypes.ts
/**
 * The shape of a help tour (`docs/15_Trainer_Help_Tours_Plan.md`). A tour is data, kept in the feature it teaches
 * (`features/<area>/trainer/`), so a person or an AI can write one and a test can check it. How to write one:
 * `Readme-trainer.md` in this folder.
 */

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
  /** `data-kr-element` values of the part to light up. Several are joined into one bright area. */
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

export interface TrainerTour {
  /** Lowercase letters, digits and hyphens; the key its progress is saved under. */
  id: string
  /** Raise it only when the tour should open again for people who have seen it. */
  version: number
  name: string
  /** Heading it is listed under in Preferences. */
  area: string
  steps: readonly TrainerStep[]
}

/** A box in window pixels. */
export interface TrainerBox {
  left: number
  top: number
  width: number
  height: number
}
