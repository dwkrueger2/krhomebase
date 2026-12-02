// file: apps/web/components/trainer/trainerPlacement.test.ts
/**
 * Where a help tour's card and the summary's notes go.
 * Run: pnpm --dir apps/web exec vitest run components/trainer/trainerPlacement.test.ts
 */

import { describe, expect, it } from 'vitest'
import { placeCard, TRAINER_EDGE } from './trainerPlacement'
import { boxesMeet, layoutSummary, type SummaryItem } from './trainerSummaryLayout'
import { growBox, unionBox } from './trainerTargets'
import type { TrainerBox } from './trainerTypes'

const box = (left: number, top: number, width: number, height: number): TrainerBox => ({ left, top, width, height })
const HOST = box(0, 0, 640, 820)

describe('placeCard', () => {
  const card = { width: 340, height: 160 }

  it('goes under a part near the top, with a line that starts at the part and ends at the card', () => {
    const place = placeCard(box(180, 80, 450, 30), card, HOST)
    expect(place.side).toBe('below')
    expect(place.line[0]![1]).toBe(110)
    expect(place.line.at(-1)![1]).toBe(place.top)
    expect(place.left + card.width).toBeLessThanOrEqual(640 - TRAINER_EDGE)
  })

  it('goes over a part near the bottom', () => {
    const place = placeCard(box(20, 760, 300, 30), card, HOST)
    expect(place.side).toBe('above')
    expect(place.top + card.height).toBeLessThan(760)
  })

  it('goes beside a tall part when there is no room over or under it', () => {
    expect(placeCard(box(0, 0, 240, 800), card, box(0, 0, 1280, 800)).side).toBe('right')
    expect(placeCard(box(1000, 0, 280, 800), card, box(0, 0, 1280, 800)).side).toBe('left')
  })

  it('sits at the far end, inside the window, when there is no room anywhere', () => {
    const place = placeCard(box(0, 0, 360, 300), { width: 340, height: 380 }, box(0, 0, 360, 500))
    expect(place).toMatchObject({ side: 'docked', line: [] })
    expect(place.top).toBeGreaterThanOrEqual(TRAINER_EDGE)
    expect(place.top + 380).toBeLessThanOrEqual(500)
  })
})

describe('layoutSummary', () => {
  // The Feedback form's parts, as measured on the real form (640 by 820).
  const note = { width: 290, height: 48 }
  const items: SummaryItem[] = [
    { id: 'kind', part: box(4, 84, 160, 30), note, place: 'above' },
    { id: 'title', part: box(166, 84, 470, 30), note, place: 'above' },
    { id: 'markers', part: box(4, 118, 632, 24), note, place: { inside: 'details' } },
    { id: 'pick', part: box(4, 146, 632, 28), note, place: { inside: 'details' } },
    { id: 'details', part: box(4, 178, 632, 250), note: { width: 620, height: 180 }, place: 'below' },
  ]
  const footer = box(8, 758, 624, 54)

  it('gives every note a place that meets no other note, no footer and no other part', () => {
    const layout = layoutSummary(items, HOST, footer, () => true)
    expect(layout.mode).toBe('notes')
    if (layout.mode !== 'notes') return
    const boxes = items.map((item) => layout.notes[item.id]!.box)
    boxes.forEach((a, i) => {
      expect(boxesMeet(a, footer)).toBe(false)
      boxes.slice(i + 1).forEach((b) => expect(boxesMeet(a, b)).toBe(false))
      items.forEach((item) => {
        const own = items[i]!
        const allowed = typeof own.place === 'object' && own.place.inside === item.id
        if (!allowed) expect(boxesMeet(a, item.part)).toBe(false)
      })
    })
    // Notes inside the large part keep to its right half.
    expect(layout.notes.pick!.box.left).toBeGreaterThan(320)
  })

  it('becomes a list when the inside of the part holds words, or the window is too short', () => {
    expect(layoutSummary(items, HOST, footer, () => false).mode).toBe('list')
    expect(layoutSummary(items, box(0, 0, 640, 480), box(8, 420, 624, 54), () => true).mode).toBe('list')
  })

  it('tries the other side of a part when the chosen side has no room', () => {
    const layout = layoutSummary([{ id: 'a', part: box(20, 10, 300, 30), note, place: 'above' }], HOST, footer, () => true)
    expect(layout.mode === 'notes' && layout.notes.a!.box.top).toBeGreaterThan(40)
  })
})

describe('boxes', () => {
  it('joins boxes and grows one only as far as the window', () => {
    expect(unionBox([])).toBeNull()
    expect(unionBox([box(10, 10, 20, 20), box(50, 5, 10, 10)])).toEqual(box(10, 5, 50, 25))
    expect(growBox(box(2, 2, 636, 20), 4, HOST)).toEqual(box(0, 0, 640, 26))
  })
})
