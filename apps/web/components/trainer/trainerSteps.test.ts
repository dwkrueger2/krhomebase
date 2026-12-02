// file: apps/web/components/trainer/trainerSteps.test.ts
/**
 * Moving through a help tour: who sees which steps, and Next, Back and Skip.
 * Run: pnpm --dir apps/web exec vitest run components/trainer/trainerSteps.test.ts
 */

import { describe, expect, it } from 'vitest'
import { backPosition, nextIsSummary, nextPosition, skipPosition, stepsFor, TRAINER_START, type TrainerPosition } from './trainerSteps'
import type { TrainerPicture, TrainerStep, TrainerTour } from './trainerTypes'

const picture = (id: string, audience?: TrainerPicture['audience']): TrainerPicture => ({ id, audience, title: id, text: id, art: null })
const step = (id: string, more: Partial<TrainerStep> = {}): TrainerStep => ({ id, target: [id], title: id, summary: { text: id, place: 'below' }, ...more })
const TOUR: TrainerTour = {
  id: 'sample',
  version: 1,
  name: 'Sample',
  area: 'Tests',
  steps: [step('one'), step('dev-only', { audience: 'developer' }), step('staff-only', { audience: 'staff' }), step('last', { pictures: [picture('a'), picture('b', 'developer'), picture('c')] })],
}

describe('stepsFor', () => {
  it('keeps the steps and pictures each person may see, in order', () => {
    expect(stepsFor(TOUR, true, () => true).map((s) => s.id)).toEqual(['one', 'dev-only', 'last'])
    expect(stepsFor(TOUR, false, () => true).map((s) => s.id)).toEqual(['one', 'staff-only', 'last'])
    expect(stepsFor(TOUR, false, () => true)[2]!.pictures!.map((p) => p.id)).toEqual(['a', 'c'])
    expect(stepsFor(TOUR, true, () => true)[2]!.pictures).toHaveLength(3)
  })

  it('leaves out a step whose part is not on the screen', () => {
    expect(stepsFor(TOUR, false, (s) => s.id !== 'one').map((s) => s.id)).toEqual(['staff-only', 'last'])
  })
})

describe('Next, Back and Skip', () => {
  const steps = stepsFor(TOUR, false, () => true)

  it('goes through every step and picture, then the summary, then done, and back the same way', () => {
    const seen: string[] = []
    let at: TrainerPosition = TRAINER_START
    while (at.phase !== 'done') {
      seen.push(`${at.phase}:${at.step}.${at.picture}`)
      at = nextPosition(at, steps)
    }
    expect(seen).toEqual(['step:0.0', 'step:1.0', 'step:2.0', 'step:2.1', 'summary:2.1'])
    let back: TrainerPosition = { phase: 'summary', step: 2, picture: 1 }
    const path: string[] = []
    for (let i = 0; i < 5; i += 1) {
      back = backPosition(back, steps)
      path.push(`${back.step}.${back.picture}`)
    }
    expect(path).toEqual(['2.1', '2.0', '1.0', '0.0', '0.0'])
  })

  it('says when Next opens the summary', () => {
    expect(nextIsSummary({ phase: 'step', step: 2, picture: 0 }, steps)).toBe(false)
    expect(nextIsSummary({ phase: 'step', step: 2, picture: 1 }, steps)).toBe(true)
  })

  it('shows the message after Skip once, and counts Skip in the summary as done', () => {
    expect(skipPosition(TRAINER_START, false).phase).toBe('notice')
    expect(skipPosition(TRAINER_START, true).phase).toBe('skipped')
    expect(nextPosition({ phase: 'notice', step: 0, picture: 0 }, steps).phase).toBe('skipped')
    expect(skipPosition({ phase: 'summary', step: 2, picture: 1 }, false).phase).toBe('done')
  })
})
