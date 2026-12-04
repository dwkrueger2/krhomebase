// file: apps/web/components/trainer/trainerTargets.ts
/**
 * Finding and measuring the part a help tour step lights up. A part is named by its `data-kr-element` value, the same
 * marker Dev View and the Feedback tool use, and is looked for only inside the window or panel being taught. The
 * trainer's own elements never count. Nothing here changes the page.
 */

import type { TrainerBox } from './trainerTypes'

/** What parts are looked for in. Named here because the Cloudflare types have a different `ParentNode`. */
export type PartRoot = Element | Document

/** `data-kr-id` of the trainer's root. */
export const TRAINER_ROOT_ID = 'KRTrainer'

/** A name ending in this takes only the first visible element with the marker: one row of a list (web patch 650). */
export const FIRST_ONLY = ':first'

/** The marker a step's name stands for, without `:first`. */
export const markerOfName = (name: string): string => (name.endsWith(FIRST_ONLY) ? name.slice(0, -FIRST_ONLY.length) : name)

/** The visible elements a step names, in the order of the page. `name:first` takes only the first of its marker. */
export function findParts(root: PartRoot, names: readonly string[]): Element[] {
  return names.flatMap((name) => {
    const marker = markerOfName(name)
    const found = Array.from(root.querySelectorAll(`[data-kr-element="${marker.replace(/["\\]/g, '\\$&')}"]`)).filter(
      (element) => !element.closest(`[data-kr-id="${TRAINER_ROOT_ID}"]`) && element.getClientRects().length > 0,
    )
    return marker === name ? found : found.slice(0, 1)
  })
}

/** The box around several boxes, or null for none. */
export function unionBox(boxes: readonly TrainerBox[]): TrainerBox | null {
  if (!boxes.length) return null
  const left = Math.min(...boxes.map((box) => box.left))
  const top = Math.min(...boxes.map((box) => box.top))
  const width = Math.max(...boxes.map((box) => box.left + box.width)) - left
  const height = Math.max(...boxes.map((box) => box.top + box.height)) - top
  return { left, top, width, height }
}

/** A box grown by `by` on every side, cut off at the edges of `host`. */
export function growBox(box: TrainerBox, by: number, host: TrainerBox): TrainerBox {
  const left = Math.max(host.left, box.left - by)
  const top = Math.max(host.top, box.top - by)
  return {
    left,
    top,
    width: Math.max(0, Math.min(host.left + host.width, box.left + box.width + by) - left),
    height: Math.max(0, Math.min(host.top + host.height, box.top + box.height + by) - top),
  }
}

/** An element's box in window pixels. */
export function boxOf(element: Element): TrainerBox {
  const { left, top, width, height } = element.getBoundingClientRect()
  return { left, top, width, height }
}

/** The box around a step's part, or null when it is not on the screen. */
export function measurePart(root: PartRoot, names: readonly string[]): TrainerBox | null {
  return unionBox(findParts(root, names).map(boxOf))
}

/** The longest line of a text box may be this share of its width for its right side to count as empty. */
const FREE_SHARE = 0.45
/** A rough width of one letter, in pixels. */
const LETTER_PX = 7

/** Whether the right side of a step's part is empty: every text box in it holds only short lines. */
export function rightSideFree(root: PartRoot, names: readonly string[]): boolean {
  return findParts(root, names)
    .flatMap((element) => (element.tagName === 'TEXTAREA' ? [element] : Array.from(element.querySelectorAll('textarea'))))
    .every((box) => {
      const longest = Math.max(0, ...(box as HTMLTextAreaElement).value.split('\n').map((line) => line.length))
      return longest * LETTER_PX <= box.getBoundingClientRect().width * FREE_SHARE
    })
}
