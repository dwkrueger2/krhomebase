// file: apps/test/client-editor-dialog/contactEditorTour.test.ts
/**
 * The contact editor design's help tour (web patch 663): the same rules `features/trainer/tours.test.ts` holds the listed
 * tours to (steps, words, real markers), here, because this tour is not in `app/trainerTours.ts` while the design is in
 * `apps/test`. Also that the deployed list does not name it.
 */

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { TRAINER_TOURS } from '@/app/trainerTours'
import { CONTACT_EDITOR_TOUR_ID, contactEditorTour } from './contactEditorTour'

const words = (text: string): number => text.replaceAll('**', '').split(/\s+/).filter(Boolean).length
const CODE = ['ContactEditPasteCard.client.tsx', 'ContactEditPreview.client.tsx'].map((name) => readFileSync(fileURLToPath(new URL(`./${name}`, import.meta.url)), 'utf8')).join('\n')

describe('the contact editor tour', () => {
  it('has 3 to 7 steps with short words', () => {
    expect(contactEditorTour.id).toMatch(/^[a-z][a-z0-9-]{1,47}$/)
    expect(contactEditorTour.steps.length).toBeGreaterThanOrEqual(3)
    expect(contactEditorTour.steps.length).toBeLessThanOrEqual(7)
    for (const step of contactEditorTour.steps) {
      expect(words(step.title)).toBeLessThanOrEqual(8)
      expect(words(step.body ?? '')).toBeLessThanOrEqual(40)
      expect(words(step.summary.text)).toBeLessThanOrEqual(12)
    }
  })

  it('lights up only markers the design draws', () => {
    for (const marker of contactEditorTour.steps.flatMap((step) => step.target)) expect(CODE).toContain(`data-kr-element="${marker}"`)
  })

  it('is not in the deployed list while the design is in apps/test', () => {
    expect(TRAINER_TOURS.some((tour) => tour.id === CONTACT_EDITOR_TOUR_ID)).toBe(false)
  })
})
