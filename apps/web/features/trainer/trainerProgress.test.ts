// file: apps/web/features/trainer/trainerProgress.test.ts
/**
 * Whether a help tour opens by itself, and what is saved about it.
 * Run: pnpm --dir apps/web exec vitest run features/trainer
 */

import { DEFAULT_TRAINER_PREFERENCE, type TrainerPreference } from '@krhomebase/contracts'
import { describe, expect, it } from 'vitest'
import { afterTour, shouldOffer, trainerEnabled, withoutTour, withTourState } from './trainerProgress'

const TOUR = { id: 'sample', version: 2 }
const seen = (state: 'done' | 'skipped' | 'off', version: number): TrainerPreference => ({ ...DEFAULT_TRAINER_PREFERENCE, tours: { sample: { state, version } } })

describe('help tour progress', () => {
  it('starts on for everyone but a Super Admin, and a choice always wins', () => {
    expect(trainerEnabled(DEFAULT_TRAINER_PREFERENCE, false)).toBe(true)
    expect(trainerEnabled(DEFAULT_TRAINER_PREFERENCE, true)).toBe(false)
    expect(trainerEnabled({ ...DEFAULT_TRAINER_PREFERENCE, enabled: true }, true)).toBe(true)
    expect(trainerEnabled({ ...DEFAULT_TRAINER_PREFERENCE, enabled: false }, false)).toBe(false)
  })

  it('opens a tour not seen, or seen at a lower version, but never one switched off', () => {
    expect(shouldOffer(TOUR, DEFAULT_TRAINER_PREFERENCE, false)).toBe(true)
    expect(shouldOffer(TOUR, DEFAULT_TRAINER_PREFERENCE, true)).toBe(false)
    expect(shouldOffer(TOUR, seen('done', 2), false)).toBe(false)
    expect(shouldOffer(TOUR, seen('skipped', 1), false)).toBe(true)
    expect(shouldOffer(TOUR, seen('off', 1), false)).toBe(false)
  })

  it('records how a tour ended, keeps a tour that is off off, and can forget one', () => {
    expect(afterTour(DEFAULT_TRAINER_PREFERENCE, TOUR, 'skipped').tours).toEqual({ sample: { state: 'skipped', version: 2 } })
    expect(afterTour(seen('off', 1), TOUR, 'done')).toEqual(seen('off', 1))
    expect(withTourState(seen('done', 1), TOUR, 'off').tours.sample).toEqual({ state: 'off', version: 2 })
    expect(withoutTour(seen('done', 2), 'sample').tours).toEqual({})
  })
})
