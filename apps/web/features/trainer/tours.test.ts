// file: apps/web/features/trainer/tours.test.ts
/**
 * Checks every help tour in the list: ids, length, words, and that each part it lights up is a marker in the code, so
 * a renamed marker fails here and not in front of a person. Also that each tour's files follow the shared design: they
 * are in the list, named in the trainer's brief, and draw only with the shared picture pieces (web patch 623).
 * Run: pnpm --dir apps/web exec vitest run features/trainer
 */

import { readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { TRAINER_TOURS } from '@/app/trainerTours'
import { stepsFor } from '@/components/trainer/trainerSteps'
import { markerOfName } from '@/components/trainer/trainerTargets'

/**
 * Every `data-kr-element` written in the screens: `data-kr-element="..."`, a marker handed to a shared part
 * (`markerElement="..."`), and each word in quotes inside `data-kr-element={...}` (web patch 650).
 */
const MARKERS = new Set(
  ['components', 'features'].flatMap((folder) => {
    const root = fileURLToPath(new URL(`../../${folder}/`, import.meta.url))
    return readdirSync(root, { recursive: true })
      .map(String)
      .filter((name) => name.endsWith('.tsx') && !name.endsWith('.test.tsx') && !/[\\/]?trainer[\\/]/.test(name))
      .flatMap((name) => {
        const code = readFileSync(root + name, 'utf8')
        const plain = [...code.matchAll(/(?:data-kr-element|markerElement)="([^"]+)"/g)].map((match) => match[1]!)
        const chosen = [...code.matchAll(/data-kr-element=\{([^}]*)\}/g)].flatMap((match) => [...match[1]!.matchAll(/'([a-z0-9-]+)'/g)].map((word) => word[1]!))
        return [...plain, ...chosen]
      })
  }),
)
/** Every tour file: `features/<area>/trainer/`, but not `features/trainer` itself, which keeps the progress. */
const FEATURES = fileURLToPath(new URL('../', import.meta.url))
const TOUR_FILES = readdirSync(FEATURES, { recursive: true })
  .map((name) => String(name).replaceAll('\\', '/'))
  .filter((name) => /^[^/]+\/trainer\/.+\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name))
const read = (path: string): string => readFileSync(fileURLToPath(new URL(path, import.meta.url)), 'utf8')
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

  it('say what changed in each version after the first, in a short line for the flag (web patch 707)', () => {
    for (const tour of TRAINER_TOURS) {
      const changes = tour.changes ?? []
      expect(changes.map((change) => change.version)).toEqual(Array.from({ length: tour.version - 1 }, (_, index) => index + 2))
      for (const change of changes) {
        expect(change.date).toMatch(/^[A-Z][a-z]{2} \d{1,2}, \d{4}$/)
        expect(change.what).toMatch(/\.$/)
        expect(words(change.what)).toBeLessThanOrEqual(20)
      }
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
      expect(step.target.filter((name) => !MARKERS.has(markerOfName(name)))).toEqual([])
      expect(Boolean(step.body || step.pictures?.length)).toBe(true)
      expect(words(step.title)).toBeLessThanOrEqual(8)
      expect(words(step.body ?? '')).toBeLessThanOrEqual(40)
      expect(words(step.summary.text)).toBeLessThanOrEqual(12)
      for (const picture of step.pictures ?? []) expect(words(picture.text)).toBeLessThanOrEqual(20)
      // Each ** opens and closes.
      expect((step.body ?? '').split('**').length % 2).toBe(1)
    }
  })

  // Spoken guidance (stage 8, web patch 721): the reading moves the tour by step id, so the two must stay the same.
  it('with a spoken script say the same steps, in the same order and with the same card words', () => {
    const spoken = TRAINER_TOURS.filter((tour) => tour.narration)
    expect(spoken.map((tour) => tour.id)).toContain('billing-time-entry')
    for (const tour of spoken) {
      expect(tour.narration!.steps.map((step) => step.id)).toEqual(tour.steps.map((step) => step.id))
      for (const [index, step] of tour.steps.entries()) {
        expect(tour.narration!.steps[index]!.title).toBe(step.title)
        expect(tour.narration!.steps[index]!.body).toBe((step.body ?? '').replaceAll('**', ''))
      }
    }
  })

  it('are all in the list (app/trainerTours.ts)', () => {
    expect(TOUR_FILES.length).toBeGreaterThan(0)
    const list = read('../../app/trainerTours.ts')
    const missing = TOUR_FILES.filter((name) => /Tour\.tsx?$/.test(name) && !list.includes(`@/features/${name.replace(/\.tsx?$/, '')}'`))
    expect(missing).toEqual([])
  })

  it('are named in the trainer brief, so Impeccable uses the trainer design for them (Readme-trainer.md, step 4)', () => {
    const brief = read('../../.impeccable/surfaces/components-trainer-traineroverlay-client-tsx.md')
    expect(TOUR_FILES.filter((name) => !brief.includes(`"features/${name}"`))).toEqual([])
  })

  it.each(TOUR_FILES)('%s draws only with the shared picture pieces, in theme colors', (name) => {
    const code = read(`../${name}`)
    // No drawing, image, inline style, fixed color or classes of its own: TrainerPictureParts has them.
    expect(code).not.toMatch(/<(svg|img|path|rect|circle|image|canvas)\b/)
    expect(code).not.toMatch(/style=|className=|#[0-9a-f]{3,8}\b|rgba?\(/i)
  })

  it('teach staff nothing about markers or Pick in the Feedback tour', () => {
    const tour = TRAINER_TOURS.find((item) => item.id === 'homebase-feedback')!
    const staff = stepsFor(tour, false, () => true)
    expect(staff.map((step) => step.id)).toEqual(['kind', 'title', 'details'])
    const text = JSON.stringify(staff.map((step) => [step.title, step.body, step.summary.text, step.pictures?.map((picture) => [picture.title, picture.text])]))
    expect(text).not.toMatch(/marker|pick from page/i)
  })
})
