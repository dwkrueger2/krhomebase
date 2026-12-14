// file: apps/web/features/trainer/trainerProgress.test.ts
/**
 * Whether a help tour opens by itself, and what is saved about it.
 * Run: pnpm --dir apps/web exec vitest run features/trainer
 */

import { DEFAULT_TRAINER_PREFERENCE, type TrainerPreference } from '@krhomebase/contracts'
import { describe, expect, it } from 'vitest'
import { afterTour, changesSince, shouldOffer, trainerEnabled, withoutTour, withTourState } from './trainerProgress'

const TOUR = { id: 'sample', version: 2 }
const seen = (state: 'done' | 'skipped' | 'off', version: number): TrainerPreference => ({ ...DEFAULT_TRAINER_PREFERENCE, tours: { sample: { state, version } } })

describe('help tour progress', () => {
  it('starts on for everyone but a Super Admin, and a choice always wins', () => {
    expect(trainerEnabled(DEFAULT_TRAINER_PREFERENCE, false)).toBe(true)
    expect(trainerEnabled(DEFAULT_TRAINER_PREFERENCE, true)).toBe(false)
    expect(trainerEnabled({ ...DEFAULT_TRAINER_PREFERENCE, enabled: true }, true)).toBe(true)
    expect(trainerEnabled({ ...DEFAULT_TRAINER_PREFERENCE, enabled: false }, false)).toBe(false)
  })

  it('opens a tour never seen; one seen at a lower version does not open again (web patch 707)', () => {
    expect(shouldOffer(TOUR, DEFAULT_TRAINER_PREFERENCE, false)).toBe(true)
    expect(shouldOffer(TOUR, DEFAULT_TRAINER_PREFERENCE, true)).toBe(false)
    expect(shouldOffer(TOUR, seen('done', 2), false)).toBe(false)
    expect(shouldOffer(TOUR, seen('skipped', 1), false)).toBe(false)
    expect(shouldOffer(TOUR, seen('off', 1), false)).toBe(false)
  })

  it('says what changed since the person saw it, until it is played again', () => {
    const change = (version: number) => ({ version, date: 'Dec 13, 2026', what: `Change ${version}.` })
    const tour = { id: 'sample', version: 3, changes: [change(2), change(3)] }
    expect(changesSince(tour, seen('done', 1)).map((each) => each.version)).toEqual([2, 3])
    expect(changesSince(tour, seen('skipped', 2)).map((each) => each.version)).toEqual([3])
    expect(changesSince(tour, seen('done', 3))).toEqual([])
    expect(changesSince(tour, seen('off', 1))).toEqual([])
    // Never seen: the tour itself is new, and opens by itself when tours are on.
    expect(changesSince(tour, DEFAULT_TRAINER_PREFERENCE)).toEqual([])
    expect(changesSince(tour, afterTour(seen('done', 1), tour, 'skipped'))).toEqual([])
    // With tours switched off, the dot still says so: it opens nothing.
    expect(changesSince(tour, { ...seen('done', 1), enabled: false })).toHaveLength(2)
  })

  it('records how a tour ended, keeps a tour that is off off, and can forget one', () => {
    expect(afterTour(DEFAULT_TRAINER_PREFERENCE, TOUR, 'skipped').tours).toEqual({ sample: { state: 'skipped', version: 2 } })
    expect(afterTour(seen('off', 1), TOUR, 'done')).toEqual(seen('off', 1))
    expect(withTourState(seen('done', 1), TOUR, 'off').tours.sample).toEqual({ state: 'off', version: 2 })
    expect(withoutTour(seen('done', 2), 'sample').tours).toEqual({})
  })
})
