// file: apps/web/features/communications/workstreamChipInsert.client.ts
/**
 * Puts a tag chip into a WorkStream note (web patch 635; moved from `useWorkstreamTagging`, which uses it too), and finds
 * the place again for a New contact whose box was open for a while. Works on the editor's own page, so a note in a pop-out
 * window is fine.
 *
 * **Several contacts from one paste** (web patch 657; the requester, Dec 5, 2026: "inject all 3 contacts created"): the
 * New contact box may hand back more than one chip; `replaceWithChips` puts the first in the typed `++name`'s place and
 * each later one after it, in order.
 *
 * **One undoable edit** (web patch 687; voice notes stage V3b, the requester, Dec 8, 2026: Undo after a pick brings the
 * prefix and the words back): while the person is in the note, the chip goes in through the browser's own
 * `execCommand('insertHTML')`, which Ctrl+Z takes back (checked in Chrome: the chip keeps its attributes and gains no
 * style). A space is added only when the next character is not one already (the tag rematch leaves the words' own space),
 * and the caret goes past it. When the note does not have the focus (the New contact box's Create) or the browser
 * refuses, the chip goes in as before, as nodes, which Undo does not take back.
 */

import { workstreamTagChipAttributes, type WorkstreamTagCandidate } from './workstreamTags'

/** What New contact was asked for: the name typed after `++`, the whole typed text, and its place in the note. */
export interface NewContactRequest {
  query: string
  typed: string
  range: Range
}

/** The character right after `range` in its text, or '' (a chip, a line or the note's end). */
function characterAfter(range: Range): string {
  const node = range.endContainer
  if (node.nodeType === Node.TEXT_NODE) return (node as Text).data[range.endOffset] ?? ''
  // A range that ends between elements (a whole yellow name chosen with selectNode): the next node's first character.
  const next = node.childNodes[range.endOffset]
  return next?.nodeType === Node.TEXT_NODE ? ((next as Text).data[0] ?? '') : ''
}

/**
 * Puts the chip in through the browser's own editing, so Ctrl+Z takes it back (web patch 687).
 *
 * @returns The caret after the chip and its space, or null when the browser did not do it (nothing was changed).
 */
function insertChipUndoably(editor: HTMLElement, range: Range, chip: HTMLElement): Range | null {
  const page = editor.ownerDocument
  const focused = page.activeElement
  if (!focused || !(focused === editor || editor.contains(focused))) return null
  const selection = page.getSelection()
  if (!selection) return null
  const spaceFollows = /^\s$/.test(characterAfter(range))
  selection.removeAllRanges()
  selection.addRange(range)
  if (!page.execCommand('insertHTML', false, chip.outerHTML + (spaceFollows ? '' : '\xa0'))) return null
  const caret = selection.rangeCount ? selection.getRangeAt(0).cloneRange() : page.createRange()
  // The words' own space stays; the caret goes past it, so a second chip or the next word is not stuck to this one.
  if (spaceFollows && caret.startContainer.nodeType === Node.TEXT_NODE && /^\s$/.test((caret.startContainer as Text).data[caret.startOffset] ?? '')) {
    caret.setStart(caret.startContainer, caret.startOffset + 1)
    caret.collapse(true)
    selection.removeAllRanges()
    selection.addRange(caret)
  }
  return caret
}

/** Replaces `range` with the chip and a space, and leaves the caret after them. A chip cannot be typed into. */
export function replaceWithChip(editor: HTMLElement, range: Range, candidate: WorkstreamTagCandidate): Range {
  const page = editor.ownerDocument
  const chip = page.createElement('span')
  for (const [name, value] of Object.entries(workstreamTagChipAttributes(candidate))) chip.setAttribute(name, value)
  chip.setAttribute('contenteditable', 'false')
  chip.textContent = candidate.label
  const undoable = insertChipUndoably(editor, range, chip)
  if (undoable) return undoable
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

/** True for a tag chip in the note (`data-ws-tag`). */
function isChip(node: Node | null): node is HTMLElement {
  return Boolean(node && node.nodeType === 1 && (node as Element).hasAttribute('data-ws-tag'))
}

/** True for a text node with nothing in it (the browser leaves them behind after edits). */
function isEmptyText(node: Node): boolean {
  return node.nodeType === 3 && !(node as Text).data
}

/** The chip a node sits in, up to the editor. */
function chipAround(editor: Node, node: Node | null): HTMLElement | null {
  for (let current = node; current && current !== editor; current = current.parentNode) if (isChip(current)) return current
  return null
}

/** The innermost node at the edge of an element (its last child going back, its first going forward), skipping empty text. */
function edgeOf(node: Node, side: 'before' | 'after'): Node {
  let current = node
  while (!isChip(current) && current.nodeType === 1 && current.childNodes.length) {
    const children = Array.from(current.childNodes).filter((child) => !isEmptyText(child))
    const next = side === 'before' ? children[children.length - 1] : children[0]
    if (!next) break
    current = next
  }
  return current
}

/** Lines are blocks: Backspace at a line's start joins lines, which the browser does itself. */
const BLOCKS = new Set(['DIV', 'P', 'LI', 'UL', 'OL', 'BLOCKQUOTE'])

/**
 * The chip right before a collapsed caret (Backspace) or right after it (Delete), or null when the key should do what the
 * browser does (web patch 681; the requester, Dec 7, 2026: "hitting backspace on a chip did not delete the chip"). A
 * caret inside a chip counts as on it. Only the editor's own nodes are read, so it works in any window.
 */
export function chipBesideCaret(editor: Node, node: Node, offset: number, side: 'before' | 'after'): HTMLElement | null {
  const inside = chipAround(editor, node)
  if (inside) return inside
  let start: Node | null
  if (node.nodeType === 3) {
    const text = (node as Text).data
    if (side === 'before' ? offset > 0 : offset < text.length) return null
    start = node
  } else {
    const child = side === 'before' ? node.childNodes[offset - 1] : node.childNodes[offset]
    if (child) {
      if (isEmptyText(child)) start = child
      else {
        const edge = edgeOf(child, side)
        return isChip(edge) ? edge : null
      }
    } else start = node === editor ? null : node
  }
  for (let current = start; current && current !== editor; ) {
    let sibling = side === 'before' ? current.previousSibling : current.nextSibling
    while (sibling && isEmptyText(sibling)) sibling = side === 'before' ? sibling.previousSibling : sibling.nextSibling
    if (sibling) {
      const edge = edgeOf(sibling, side)
      return isChip(edge) ? edge : null
    }
    const parent: Node | null = current.parentNode
    if (!parent || parent === editor || BLOCKS.has((parent as Element).nodeName)) return null
    current = parent
  }
  return null
}

/** Takes a chip out of the note and leaves the caret where it was. */
export function removeChip(chip: HTMLElement): void {
  const page = chip.ownerDocument
  const parent = chip.parentNode
  if (!parent) return
  const selection = page.getSelection()
  // The chip selected and deleted as an edit, so Ctrl+Z brings it back; a browser that refuses gets a direct removal.
  const whole = page.createRange()
  whole.selectNode(chip)
  selection?.removeAllRanges()
  selection?.addRange(whole)
  if (page.execCommand('delete') && !chip.isConnected) return
  const place = page.createRange()
  place.setStartBefore(chip)
  place.collapse(true)
  parent.removeChild(chip)
  selection?.removeAllRanges()
  selection?.addRange(place)
}
