// file: apps/web/features/communications/workstreamChipInsert.client.ts
/**
 * Puts a tag chip into a WorkStream note (web patch 635; moved from `useWorkstreamTagging`, which uses it too), and finds
 * the place again for a New contact whose box was open for a while. Works on the editor's own page, so a note in a pop-out
 * window is fine.
 *
 * **Several contacts from one paste** (web patch 657; the requester, Dec 5, 2026: "inject all 3 contacts created"): the
 * New contact box may hand back more than one chip; `replaceWithChips` puts the first in the typed `++name`'s place and
 * each later one after it, in order.
 */

import { workstreamTagChipAttributes, type WorkstreamTagCandidate } from './workstreamTags'

/** What New contact was asked for: the name typed after `++`, the whole typed text, and its place in the note. */
export interface NewContactRequest {
  query: string
  typed: string
  range: Range
}

/** Replaces `range` with the chip and a space, and leaves the caret after them. A chip cannot be typed into. */
export function replaceWithChip(editor: HTMLElement, range: Range, candidate: WorkstreamTagCandidate): Range {
  const page = editor.ownerDocument
  const chip = page.createElement('span')
  for (const [name, value] of Object.entries(workstreamTagChipAttributes(candidate))) chip.setAttribute(name, value)
  chip.setAttribute('contenteditable', 'false')
  chip.textContent = candidate.label
  range.deleteContents()
  const space = page.createTextNode(' ')
  range.insertNode(space)
  range.insertNode(chip)
  const selection = page.getSelection()
  const after = page.createRange()
  after.setStart(space, 1)
  after.collapse(true)
  selection?.removeAllRanges()
  selection?.addRange(after)
  return after
}

/** Replaces `range` with every chip in order, each followed by a space; the caret ends after the last. */
export function replaceWithChips(editor: HTMLElement, range: Range, candidates: readonly WorkstreamTagCandidate[]): void {
  let place = range
  for (const candidate of candidates) place = replaceWithChip(editor, place, candidate).cloneRange()
}

/**
 * Where the new chip goes: the kept place while it still holds the typed `++name` (the browser moves a kept place as the
 * note is edited), else the same typed words elsewhere in the note, else the end of the note.
 */
export function chipPlace(editor: HTMLElement, request: NewContactRequest): Range {
  const { range, typed } = request
  if (editor.contains(range.commonAncestorContainer) && range.toString().startsWith(typed)) return range
  const page = editor.ownerDocument
  const found = page.createRange()
  const walker = page.createTreeWalker(editor, NodeFilter.SHOW_TEXT)
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const at = (node as Text).data.indexOf(typed)
    if (at < 0) continue
    found.setStart(node, at)
    found.setEnd(node, at + typed.length)
    return found
  }
  found.selectNodeContents(editor)
  found.collapse(false)
  return found
}
