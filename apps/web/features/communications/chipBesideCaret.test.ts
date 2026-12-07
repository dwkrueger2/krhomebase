// file: apps/web/features/communications/chipBesideCaret.test.ts
/**
 * Tests for `chipBesideCaret` (web patch 681; the requester, Dec 7, 2026: "hitting backspace on a chip did not delete the
 * chip"): which tag chip, if any, Backspace (before the caret) or Delete (after it) takes in a note editor. The web tests
 * have no browser page, so the note is built from small stand-in nodes with only what the function reads.
 */

import { describe, expect, it } from 'vitest'
import { chipBesideCaret } from './workstreamChipInsert.client'

/** A stand-in node: element (1) or text (3), with the links `chipBesideCaret` follows. */
interface FakeNode {
  nodeType: number
  nodeName: string
  data: string
  parentNode: FakeNode | null
  childNodes: FakeNode[]
  previousSibling: FakeNode | null
  nextSibling: FakeNode | null
  hasAttribute: (name: string) => boolean
}

function text(data: string): FakeNode {
  return { nodeType: 3, nodeName: '#text', data, parentNode: null, childNodes: [], previousSibling: null, nextSibling: null, hasAttribute: () => false }
}

function element(name: string, children: FakeNode[] = [], attributes: string[] = []): FakeNode {
  const node: FakeNode = { nodeType: 1, nodeName: name.toUpperCase(), data: '', parentNode: null, childNodes: children, previousSibling: null, nextSibling: null, hasAttribute: (attribute) => attributes.includes(attribute) }
  children.forEach((child, index) => {
    child.parentNode = node
    child.previousSibling = children[index - 1] ?? null
    child.nextSibling = children[index + 1] ?? null
  })
  return node
}

/** A tag chip as `replaceWithChip` writes it (the words inside it are not editable). */
function chip(label: string): FakeNode {
  return element('span', [text(label)], ['data-ws-tag'])
}

function find(editor: FakeNode, node: FakeNode, offset: number, side: 'before' | 'after'): unknown {
  return chipBesideCaret(editor as unknown as Node, node as unknown as Node, offset, side)
}

describe('chipBesideCaret', () => {
  it('Backspace right after a chip takes the chip', () => {
    const tag = chip('Client 090')
    const after = text('')
    const editor = element('div', [text('Call '), tag, after])
    expect(find(editor, after, 0, 'before')).toBe(tag)
    // The caret given as a place between the editor's children.
    expect(find(editor, editor, 2, 'before')).toBe(tag)
  })

  it('Backspace after the space that follows a chip takes the space first (the browser does it)', () => {
    const tag = chip('Client 090')
    const space = text(' ')
    const editor = element('div', [tag, space])
    expect(find(editor, space, 1, 'before')).toBeNull()
  })

  it('Delete right before a chip takes the chip; Delete inside words does not', () => {
    const tag = chip('Lead L012')
    const words = text('See ')
    const editor = element('div', [words, tag])
    expect(find(editor, words, 4, 'after')).toBe(tag)
    expect(find(editor, words, 2, 'after')).toBeNull()
  })

  it('a chip at the end of bold words is found through the formatting', () => {
    const tag = chip('Matter 090.1')
    const after = text('done')
    const editor = element('div', [element('b', [text('for '), tag]), after])
    expect(find(editor, after, 0, 'before')).toBe(tag)
  })

  it('a caret on the chip itself counts as on it', () => {
    const tag = chip('Ann Example')
    const editor = element('div', [tag])
    expect(find(editor, tag.childNodes[0]!, 3, 'before')).toBe(tag)
  })

  it('never reaches across a line: Backspace at the start of a line joins lines as before', () => {
    const tag = chip('Client 090')
    const second = text('next line')
    const editor = element('div', [element('div', [tag]), element('div', [second])])
    expect(find(editor, second, 0, 'before')).toBeNull()
  })

  it('empty text left by the browser is skipped', () => {
    const tag = chip('Client 090')
    const caret = text('x')
    const editor = element('div', [tag, text(''), text(''), caret])
    expect(find(editor, caret, 0, 'before')).toBe(tag)
  })

  it('nothing before the caret at the note start', () => {
    const first = text('Hello')
    const editor = element('div', [first])
    expect(find(editor, first, 0, 'before')).toBeNull()
  })
})
