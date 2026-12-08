// file: apps/web/features/note-cleanup/noteCleanupText.test.ts
/**
 * Tests for the note as Tidy with AI sends it and gets it back (web patch 685). The web tests have no browser page, so
 * the note is built from small stand-in nodes with only what `noteForCleanup` reads. Made-up words only.
 *
 * Run: pnpm --dir apps/web exec vitest run features/note-cleanup/noteCleanupText.test.ts
 */

import { cleanNoteHtml } from '@krhomebase/contracts'
import { describe, expect, it } from 'vitest'
import { noteForCleanup, tidiedNoteHtml, type NoteNode } from './noteCleanupText'

const text = (data: string): NoteNode => ({ nodeType: 3, nodeName: '#text', data, childNodes: [] })
const element = (name: string, children: NoteNode[] = [], attributes: string[] = [], outerHTML = ''): NoteNode => ({
  nodeType: 1,
  nodeName: name.toUpperCase(),
  childNodes: children,
  hasAttribute: (attribute) => attributes.includes(attribute),
  outerHTML,
})
const CHIP_HTML = '<span data-ws-tag="client" data-ws-code="307" role="link" tabindex="0" contenteditable="false">307 Sam Example</span>'
const chip = () => element('span', [text('307 Sam Example')], ['data-ws-tag'], CHIP_HTML)
const LINK_HTML = '<a href="https://example.com/file">the file</a>'
const link = () => element('a', [text('the file')], [], LINK_HTML)

describe('noteForCleanup', () => {
  it('turns chips and links into tokens and keeps their HTML', () => {
    const note = element('div', [text('um called '), chip(), text(' about '), link(), text(' today')])
    const read = noteForCleanup(note)
    expect(read.text).toBe('um called ⟦1⟧ about ⟦2⟧ today')
    expect(read.pieces).toEqual([CHIP_HTML, LINK_HTML])
    expect(read.words).toBe(6)
    expect(read.hadFormatting).toBe(false)
  })

  it('never sends the words inside a chip', () => {
    const read = noteForCleanup(element('div', [text('called '), chip()]))
    expect(read.text).not.toContain('Sam')
  })

  it('writes one line per line, from breaks and the browser\'s line blocks', () => {
    const note = element('div', [text('first point'), element('br'), element('div', [text('second point')]), element('div', [text('third point')])])
    expect(noteForCleanup(note).text).toBe('first point\nsecond point\nthird point')
  })

  it('covers a number written like a Social Security number', () => {
    const read = noteForCleanup(element('div', [text('her number is 123-45-6789 ok')]))
    expect(read.text).toBe('her number is ⟦1⟧ ok')
    expect(read.pieces).toEqual(['123-45-6789'])
  })

  it('notices bold, italic and underline, and keeps their words', () => {
    const read = noteForCleanup(element('div', [text('call '), element('b', [text('today')])]))
    expect(read.text).toBe('call today')
    expect(read.hadFormatting).toBe(true)
  })
})

describe('tidiedNoteHtml', () => {
  it('puts each piece back in its token\'s place, and lines as breaks', () => {
    const html = tidiedNoteHtml('Called ⟦1⟧ about ⟦2⟧.\nWill follow up.', [CHIP_HTML, LINK_HTML])
    expect(html).toBe(`Called ${CHIP_HTML} about ${LINK_HTML}.<br>Will follow up.`)
  })

  it('writes the words as text, never as markup', () => {
    expect(tidiedNoteHtml('a < b & "c"', [])).toBe('a &lt; b &amp; &quot;c&quot;')
  })

  it('keeps the chip whole through the note cleaner', () => {
    const cleaned = cleanNoteHtml(tidiedNoteHtml('Called ⟦1⟧.', [CHIP_HTML]))
    expect(cleaned).toContain('data-ws-tag="client"')
    expect(cleaned).toContain('contenteditable="false"')
  })
})
