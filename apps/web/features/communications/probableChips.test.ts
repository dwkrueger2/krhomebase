// file: apps/web/features/communications/probableChips.test.ts
/**
 * Tests for probable chips (web patch 687; voice notes stage V3b, `docs/20_Voice_Notes_Plan.md`, decision 4): wrapping the
 * names Tidy with AI noticed, saving them as plain words (answer A), reading them back for Entry Context, and which chip
 * typing inside turns into plain words (answer D).
 */

import { cleanNoteHtml, type NoteCleanupMention } from '@krhomebase/contracts'
import { describe, expect, it } from 'vitest'
import { probableChipToUnwrap, readProbableChips, withoutProbableChips, withProbableChips, type ProbableNode } from './probableChips'

const mention = (text: string, kind: NoteCleanupMention['kind'] = 'person', hint = '', variants: string[] = []): NoteCleanupMention => ({ text, kind, hint, variants })

describe('withProbableChips', () => {
  it('wraps the words of each mention once, with its kind, id, words, hint and spellings', () => {
    const html = withProbableChips('Bob Smith called about the funding.', [mention('Bob Smith', 'person', 'caller about the funding', ['Robert Smith'])])
    expect(html).toContain('<span data-ws-probable="person" data-ws-probable-id="p1" data-ws-probable-text="Bob Smith" data-ws-probable-hint="caller about the funding" data-ws-probable-variants="Robert Smith" title="Probably a person (caller about the funding), not tagged yet. Saved as plain words unless you tag it.">Bob Smith</span> called')
  })

  it('numbers the chips in the mentions’ order', () => {
    const html = withProbableChips('Ann Lee met Acme Trust.', [mention('Ann Lee'), mention('Acme Trust', 'business')])
    expect(readProbableChips(html).map((name) => [name.id, name.kind, name.text])).toEqual([['p1', 'person', 'Ann Lee'], ['p2', 'business', 'Acme Trust']])
  })

  it('takes whole words only', () => {
    expect(withProbableChips('Bobby called Bob.', [mention('Bob')])).toBe('Bobby called <span data-ws-probable="person" data-ws-probable-id="p1" data-ws-probable-text="Bob" data-ws-probable-hint="" data-ws-probable-variants="" title="Probably a person, not tagged yet. Saved as plain words unless you tag it.">Bob</span>.')
  })

  it('never wraps inside a tag chip, a link or another probable chip', () => {
    const chip = '<span data-ws-tag="client" data-ws-code="307" role="link" tabindex="0">Bob Smith</span>'
    const link = '<a href="https://example.com">Bob Smith</a>'
    expect(withProbableChips(`${chip} and ${link}`, [mention('Bob Smith')])).toBe(`${chip} and ${link}`)
    const twice = withProbableChips('Bob Smith and Bob Smith', [mention('Bob Smith'), mention('Bob Smith')])
    expect(readProbableChips(twice).map((name) => name.id)).toEqual(['p1', 'p2'])
    expect(withoutProbableChips(twice)).toBe('Bob Smith and Bob Smith')
  })

  it('finds words written as HTML, and leaves out a mention that is not there', () => {
    const html = withProbableChips('Smith &amp; Jones LLP called.', [mention('Smith & Jones LLP', 'business'), mention('Nobody')])
    expect(readProbableChips(html)).toEqual([{ id: 'p1', kind: 'business', text: 'Smith & Jones LLP', hint: '', variants: [] }])
  })

  it('escapes what the AI wrote in the attributes', () => {
    const html = withProbableChips('Dee called.', [mention('Dee', 'lead', 'said "urgent" <now>', ['D. Lane'])])
    expect(html).toContain('data-ws-probable-hint="said &quot;urgent&quot; &lt;now&gt;"')
    expect(readProbableChips(html)[0]!.hint).toBe('said "urgent" <now>')
  })

  it('across lines: the first line that holds the words', () => {
    const html = withProbableChips('Call back.<br>Bob Smith asked.', [mention('Bob Smith')])
    expect(html).toMatch(/<br><span data-ws-probable="person"[^>]*>Bob Smith<\/span> asked\./)
  })
})

describe('saved as plain words (answer A)', () => {
  it('withoutProbableChips gives back the words, chips and links untouched', () => {
    const note = withProbableChips('Bob Smith called <span data-ws-tag="client" data-ws-code="307">Client 307</span>.', [mention('Bob Smith')])
    expect(withoutProbableChips(note)).toBe('Bob Smith called <span data-ws-tag="client" data-ws-code="307">Client 307</span>.')
  })

  it('a note without probable chips is returned as it is', () => {
    expect(withoutProbableChips('<b>Plain</b> words')).toBe('<b>Plain</b> words')
  })

  it('contracts cleanNoteHtml drops a probable chip to its words as well', () => {
    const note = withProbableChips('Bob Smith called.', [mention('Bob Smith', 'person', 'caller', ['Robert'])])
    const cleaned = cleanNoteHtml(note)
    expect(cleaned).not.toContain('data-ws-probable')
    expect(cleaned).toContain('Bob Smith called.')
  })
})

describe('readProbableChips', () => {
  it('reads nothing from a note without them', () => {
    expect(readProbableChips('Bob Smith called.')).toEqual([])
  })

  it('reads the spellings back as a list', () => {
    const html = withProbableChips('Bob called.', [mention('Bob', 'person', '', ['Robert', 'Bobby'])])
    expect(readProbableChips(html)[0]!.variants).toEqual(['Robert', 'Bobby'])
  })
})

/** A stand-in node with only what `probableChipToUnwrap` reads. */
function node(attributes: Record<string, string> | null, text: string, parent: ProbableNode | null): ProbableNode {
  return {
    nodeType: attributes ? 1 : 3,
    parentNode: parent,
    textContent: text,
    getAttribute: (name) => attributes?.[name] ?? null,
    hasAttribute: (name) => !!attributes && name in attributes,
  }
}

describe('typing inside a probable chip (answer D)', () => {
  const editor = node({}, '', null)

  it('a chip whose words changed is turned into plain words', () => {
    const chip = node({ 'data-ws-probable': 'person', 'data-ws-probable-text': 'Bob Smith' }, 'Bob Smithx', editor)
    const inside = node(null, 'Bob Smithx', chip)
    expect(probableChipToUnwrap(inside, editor)).toBe(chip)
  })

  it('a tag prefix typed inside it changes its words, so it is unwrapped and the tag can rematch', () => {
    const chip = node({ 'data-ws-probable': 'person', 'data-ws-probable-text': 'Bob Smith' }, '@@Bob Smith', editor)
    expect(probableChipToUnwrap(node(null, '@@Bob Smith', chip), editor)).toBe(chip)
  })

  it('a chip with its words unchanged stays', () => {
    const chip = node({ 'data-ws-probable': 'person', 'data-ws-probable-text': 'Bob Smith' }, 'Bob Smith', editor)
    expect(probableChipToUnwrap(node(null, 'Bob Smith', chip), editor)).toBeNull()
  })

  it('the caret outside any probable chip: nothing', () => {
    const tag = node({ 'data-ws-tag': 'client' }, 'Client 307', editor)
    expect(probableChipToUnwrap(node(null, 'called', editor), editor)).toBeNull()
    expect(probableChipToUnwrap(node(null, 'Client 307', tag), editor)).toBeNull()
    expect(probableChipToUnwrap(null, editor)).toBeNull()
  })
})
