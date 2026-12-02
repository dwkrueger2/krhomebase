// file: apps/web/components/trainer/trainerSummaryLayout.ts
/**
 * Where the summary's notes go (the plan, section 4a). Pure arithmetic in window pixels.
 *
 * Every note shows at once. A note never covers another note, the footer, or a bright part; the one exception is a
 * note its author placed inside an empty area of a large part (`{ inside: stepId }`), on the right side, and only when
 * that side is free. Each note first tries the place its author chose, then the other side of its part. If any note
 * has no room, the summary becomes one numbered list, so nothing is hidden.
 */

import { between, TRAINER_EDGE, type TrainerPoint } from './trainerPlacement'
import type { TrainerBox, TrainerSummaryPlace } from './trainerTypes'

/** Space between a part and its note, where the joining line shows. */
export const SUMMARY_GAP = 12
/** Least space between two notes. */
const NOTE_GAP = 6

export interface SummaryItem {
  id: string
  part: TrainerBox
  note: { width: number; height: number }
  place: TrainerSummaryPlace
}

export interface SummaryNote {
  box: TrainerBox
  /** The line from the part to its note; empty for a note inside another part (the numbers join them). */
  line: readonly TrainerPoint[]
}

export type SummaryLayout = { mode: 'notes'; notes: Record<string, SummaryNote> } | { mode: 'list' }

/** True when two boxes overlap, or come closer than `gap`. */
export function boxesMeet(a: TrainerBox, b: TrainerBox, gap = 0): boolean {
  return a.left < b.left + b.width + gap && b.left < a.left + a.width + gap && a.top < b.top + b.height + gap && b.top < a.top + a.height + gap
}

/**
 * Lays out the summary.
 *
 * @param items - The parts and their notes, in step order.
 * @param host - The window (or panel) being taught.
 * @param footer - The box of the summary's last line and buttons.
 * @param insideFree - Whether the right side of a step's part is empty, for notes placed inside it.
 * @returns A place for every note, or `list` when they do not all fit.
 */
export function layoutSummary(items: readonly SummaryItem[], host: TrainerBox, footer: TrainerBox, insideFree: (id: string) => boolean): SummaryLayout {
  const notes: Record<string, SummaryNote> = {}
  const taken: TrainerBox[] = []

  /** A note at this place is free when it is inside the host and meets nothing but, when allowed, `within`. */
  const free = (box: TrainerBox, within?: string): boolean =>
    box.left >= host.left + TRAINER_EDGE &&
    box.top >= host.top + 2 &&
    box.left + box.width <= host.left + host.width - TRAINER_EDGE &&
    box.top + box.height <= host.top + host.height - 2 &&
    !boxesMeet(box, footer, NOTE_GAP) &&
    !taken.some((other) => boxesMeet(box, other, NOTE_GAP)) &&
    !items.some((item) => item.id !== within && boxesMeet(box, item.part, 2))

  const beside = (item: SummaryItem, side: 'above' | 'below'): SummaryNote | null => {
    const { part, note } = item
    const top = side === 'above' ? part.top - SUMMARY_GAP - note.height : part.top + part.height + SUMMARY_GAP
    const low = host.left + TRAINER_EDGE
    const high = host.left + host.width - TRAINER_EDGE - note.width
    for (const wanted of [part.left, part.left + part.width - note.width, part.left + (part.width - note.width) / 2]) {
      const box = { left: between(wanted, low, high), top, width: note.width, height: note.height }
      if (!free(box)) continue
      // The line goes straight up or down where the part and the note face each other.
      const from = Math.max(part.left, box.left)
      const to = Math.min(part.left + part.width, box.left + box.width)
      const x = to > from ? (from + to) / 2 : box.left + box.width / 2
      return { box, line: side === 'above' ? [[x, part.top], [x, top + note.height]] : [[x, part.top + part.height], [x, top]] }
    }
    return null
  }

  const inside = (item: SummaryItem, within: string): SummaryNote | null => {
    const around = items.find((other) => other.id === within)?.part
    if (!around || !insideFree(within) || item.note.width > around.width / 2) return null
    const left = around.left + around.width - item.note.width - TRAINER_EDGE
    for (let top = around.top + TRAINER_EDGE; top + item.note.height <= around.top + around.height - TRAINER_EDGE; top += 4) {
      const box = { left, top, width: item.note.width, height: item.note.height }
      if (free(box, within)) return { box, line: [] }
    }
    return null
  }

  for (const item of items) {
    const { place } = item
    const found =
      typeof place === 'object'
        ? (inside(item, place.inside) ?? beside(item, 'below') ?? beside(item, 'above'))
        : (beside(item, place) ?? beside(item, place === 'above' ? 'below' : 'above'))
    if (!found) return { mode: 'list' }
    notes[item.id] = found
    taken.push(found.box)
  }
  return { mode: 'notes', notes }
}
