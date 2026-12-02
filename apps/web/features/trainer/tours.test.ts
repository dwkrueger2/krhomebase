// file: apps/web/features/trainer/tours.test.ts
/**
 * Checks every help tour in the list: ids, length, words, and that each part it lights up is a marker in the code, so
 * a renamed marker fails here and not in front of a person.
 * Run: pnpm --dir apps/web exec vitest run features/trainer
 */

import { readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { TRAINER_TOURS } from '@/app/trainerTours'
import { stepsFor } from '@/components/trainer/trainerSteps'

/** Every `data-kr-element="..."` written in the screens. */
const MARKERS = new Set(
  ['components', 'features'].flatMap((folder) => {
    const root = fileURLToPath(new URL(`../../${folder}/`, import.meta.url))
    return readdirSync(root, { recursive: true })
      .map(String)
      .filter((name) => name.endsWith('.tsx') && !name.endsWith('.test.tsx') && !/[\\/]?trainer[\\/]/.test(name))
      .flatMap((name) => [...readFileSync(root + name, 'utf8').matchAll(/data-kr-element="([^"]+)"/g)].map((match) => match[1]!))
  }),
)
const words = (text: string): number => text.replaceAll('**', '').split(/\s+/).filter(Boolean).length
const twice = (ids: readonly string[]): string[] => ids.filter((id, index) => ids.indexOf(id) !== index)

describe('help tours', () => {
  it('have ids of their own, in the form the saved progress allows', () => {
    expect(twice(TRAINER_TOURS.map((tour) => tour.id))).toEqual([])
    for (const tour of TRAINER_TOURS) {
      expect(tour.id).toMatch(/^[a-z][a-z0-9-]{1,47}$/)
      expect(tour.version).toBeGreaterThanOrEqual(1)
    }
  })

  it.each(TRAINER_TOURS.map((tour) => [tour.id, tour] as const))('%s: 3 to 7 steps for each person, short words, real markers', (_id, tour) => {
    for (const isDeveloper of [true, false]) {
      const steps = stepsFor(tour, isDeveloper, () => true)
      expect(steps.length).toBeGreaterThanOrEqual(3)
      expect(steps.length).toBeLessThanOrEqual(7)
      // A step with pictures keeps at least two for each person, and a note inside a part names a step they see.
      for (const step of steps) {
        if (step.pictures) expect(step.pictures.length).toBeGreaterThanOrEqual(2)
        const { place } = step.summary
        if (typeof place === 'object') expect(steps.map((other) => other.id)).toContain(place.inside)
      }
    }
    expect(twice(tour.steps.map((step) => step.id))).toEqual([])
    for (const step of tour.steps) {
      expect(step.target.filter((marker) => !MARKERS.has(marker))).toEqual([])
      expect(Boolean(step.body || step.pictures?.length)).toBe(true)
      expect(words(step.title)).toBeLessThanOrEqual(8)
      expect(words(step.body ?? '')).toBeLessThanOrEqual(40)
      expect(words(step.summary.text)).toBeLessThanOrEqual(12)
      for (const picture of step.pictures ?? []) expect(words(picture.text)).toBeLessThanOrEqual(20)
      // Each ** opens and closes.
      expect((step.body ?? '').split('**').length % 2).toBe(1)
    }
  })

  it('teach staff nothing about markers or Pick in the Feedback tour', () => {
    const tour = TRAINER_TOURS.find((item) => item.id === 'homebase-feedback')!
    const staff = stepsFor(tour, false, () => true)
    expect(staff.map((step) => step.id)).toEqual(['kind', 'title', 'details'])
    const text = JSON.stringify(staff.map((step) => [step.title, step.body, step.summary.text, step.pictures?.map((picture) => [picture.title, picture.text])]))
    expect(text).not.toMatch(/marker|pick from page/i)
  })
})
