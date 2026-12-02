// file: apps/web/components/trainer/trainerPlacement.ts
/**
 * Where a help tour's card goes beside the bright part, and the line that joins them. Pure arithmetic in window pixels.
 *
 * The card goes under the part, or over it, or to its right or left, whichever has room first. With no room anywhere
 * it sits at the bottom or top of the window, on the side away from the part, with no line.
 */

import type { TrainerBox } from './trainerTypes'

/** Space between the part and the card, where the line turns. */
export const TRAINER_GAP = 30
/** Least space between the card and the edge of the taught window. */
export const TRAINER_EDGE = 8
/** Where along the card's edge the line meets it (the middle of the folder tab). */
const TAB_ANCHOR = 34

export type TrainerPoint = readonly [x: number, y: number]

export interface TrainerCardPlace {
  left: number
  top: number
  side: 'below' | 'above' | 'right' | 'left' | 'docked'
  /** The line from the part to the card; empty when docked. */
  line: readonly TrainerPoint[]
}

const right = (box: TrainerBox) => box.left + box.width
const bottom = (box: TrainerBox) => box.top + box.height
/** Keeps a value between two ends (the low end wins when they cross). */
export const between = (value: number, low: number, high: number): number => Math.max(low, Math.min(value, high))

/**
 * Places the card.
 *
 * @param part - The bright part.
 * @param card - The card's size, its tab included.
 * @param host - The window (or panel) being taught.
 * @returns The card's place and its line.
 */
export function placeCard(part: TrainerBox, card: { width: number; height: number }, host: TrainerBox): TrainerCardPlace {
  const low = host.left + TRAINER_EDGE
  const high = right(host) - TRAINER_EDGE - card.width
  const anchorX = part.left + Math.min(part.width / 2, 40)
  const left = between(anchorX + 36, low, high)
  const fitsAcross = high >= low

  const below = bottom(part) + TRAINER_GAP
  if (fitsAcross && below + card.height <= bottom(host) - TRAINER_EDGE) {
    const turn = bottom(part) + TRAINER_GAP / 2
    return { left, top: below, side: 'below', line: [[anchorX, bottom(part)], [anchorX, turn], [left + TAB_ANCHOR, turn], [left + TAB_ANCHOR, below]] }
  }
  const above = part.top - TRAINER_GAP - card.height
  if (fitsAcross && above >= host.top + TRAINER_EDGE) {
    const turn = part.top - TRAINER_GAP / 2
    return { left, top: above, side: 'above', line: [[anchorX, part.top], [anchorX, turn], [left + TAB_ANCHOR, turn], [left + TAB_ANCHOR, above + card.height]] }
  }
  const fitsDown = card.height <= host.height - 2 * TRAINER_EDGE
  const top = between(part.top, host.top + TRAINER_EDGE, bottom(host) - TRAINER_EDGE - card.height)
  const lineY = between(part.top + part.height / 2, top + TAB_ANCHOR, top + card.height - TRAINER_EDGE)
  if (fitsDown && right(part) + TRAINER_GAP + card.width <= right(host) - TRAINER_EDGE) {
    const x = right(part) + TRAINER_GAP
    return { left: x, top, side: 'right', line: [[right(part), lineY], [x, lineY]] }
  }
  if (fitsDown && part.left - TRAINER_GAP - card.width >= low) {
    const x = part.left - TRAINER_GAP - card.width
    return { left: x, top, side: 'left', line: [[part.left, lineY], [x + card.width, lineY]] }
  }
  const partIsHigh = part.top + part.height / 2 < host.top + host.height / 2
  return {
    left: Math.max(low, host.left + (host.width - card.width) / 2),
    top: partIsHigh ? Math.max(host.top + TRAINER_EDGE, bottom(host) - TRAINER_EDGE - card.height) : host.top + TRAINER_EDGE,
    side: 'docked',
    line: [],
  }
}
