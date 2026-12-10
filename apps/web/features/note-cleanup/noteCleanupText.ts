// file: apps/web/features/note-cleanup/noteCleanupText.ts
/**
 * The note as Tidy with AI sends it, and the tidied note put back together (web patch 685; voice notes stage V3,
 * `docs/20_Voice_Notes_Plan.md`). Pure: it reads only what a page's nodes offer, so the tests use stand-in nodes.
 *
 * - **Sent:** the note's words, one line per line (`<br>`, and each `<div>` or `<p>` the browser wraps a line in). Each
 *   tag chip (`data-ws-tag`), each link (`<a>`), each picture and each number written like a Social Security number
 *   becomes a numbered token (`⟦1⟧`), and the piece it stands for is kept here, never sent. So no client name, web
 *   address or such number leaves the browser, and the model cannot change one.
 * - **Not kept:** bold, italic and underline (`hadFormatting` says the note had some, so the preview can say so).
 * - **Back:** `tidiedNoteHtml` writes the tidied words as HTML and puts each piece back in its token's place. The caller
 *   cleans the result with contracts `cleanNoteHtml` before it is drawn or goes into the note.
 */

import { NOTE_CLEANUP_TOKEN_PATTERN, noteCleanupToken, noteCleanupWordCount } from '@krhomebase/contracts'

/** What this file reads of a page's node (an element is 1, a text node 3). */
export interface NoteNode {
  nodeType: number
  nodeName: string
  /** A text node's words. */
  data?: string
  childNodes: ArrayLike<NoteNode>
  hasAttribute?: (name: string) => boolean
  /** An element's own HTML, kept for a token. */
  outerHTML?: string
}

/** The note made ready to send. */
export interface NoteForCleanup {
  /** The words with tokens, as sent. */
  text: string
  /** The HTML each token stands for: token n is `pieces[n - 1]`. */
  pieces: string[]
  /** The note had bold, italic or underline, which Tidy does not keep. */
  hadFormatting: boolean
  /** Words, a token counting as one. */
  words: number
}

/** A number written like a Social Security number (the API refuses one that is not a token). */
const SSN = /(?<!\d)\d{3}([-. ])\d{2}\1\d{4}(?!\d)/g
const FORMATTING = new Set(['B', 'STRONG', 'I', 'EM', 'U'])
const LINE_BLOCKS = new Set(['DIV', 'P', 'LI'])

/** Text made safe to write as HTML. */
export function escapeNoteText(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

/** Reads the note (the editor's own element) into the text sent and the pieces kept. */
export function noteForCleanup(root: NoteNode): NoteForCleanup {
  const pieces: string[] = []
  let out = ''
  let hadFormatting = false

  const token = (html: string): void => {
    pieces.push(html)
    out += noteCleanupToken(pieces.length)
  }
  const newLine = (): void => {
    if (out && !out.endsWith('\n')) out += '\n'
  }

  const walk = (node: NoteNode): void => {
    if (node.nodeType === 3) {
      const words = (node.data ?? '').replace(/ /g, ' ')
      let last = 0
      for (const match of words.matchAll(SSN)) {
        out += words.slice(last, match.index)
        token(escapeNoteText(match[0]))
        last = (match.index ?? 0) + match[0].length
      }
      out += words.slice(last)
      return
    }
    if (node.nodeType !== 1) return
    const name = node.nodeName.toUpperCase()
    if (node.hasAttribute?.('data-ws-tag') || name === 'A' || name === 'IMG') {
      token(node.outerHTML ?? '')
      return
    }
    if (name === 'BR') {
      out += '\n'
      return
    }
    if (FORMATTING.has(name)) hadFormatting = true
    const block = LINE_BLOCKS.has(name)
    if (block) newLine()
    for (let index = 0; index < node.childNodes.length; index += 1) walk(node.childNodes[index] as NoteNode)
    if (block) newLine()
  }

  for (let index = 0; index < root.childNodes.length; index += 1) walk(root.childNodes[index] as NoteNode)
  const text = out
    .split('\n')
    .map((line) => line.replace(/[ \t]+$/g, ''))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  return { text, pieces, hadFormatting, words: noteCleanupWordCount(text) }
}

/**
 * Plain text from a text box made ready to send (web patch 696; B004, the Feedback text): Social Security-shaped
 * numbers and every match of `keep` (the Feedback form's markers and web addresses) become tokens, so the model can
 * neither change nor drop them, and they never leave the browser. Token n is `pieces[n - 1]`, the text itself.
 */
export function plainTextForCleanup(source: string, keep: readonly RegExp[] = []): NoteForCleanup {
  const pieces: string[] = []
  const patterns = [SSN, ...keep].map((pattern) => new RegExp(pattern.source, pattern.flags.includes('g') ? pattern.flags : `${pattern.flags}g`))
  // Every match of every pattern, earliest first; a match inside an earlier one is skipped.
  const matches = patterns
    .flatMap((pattern) => [...source.matchAll(pattern)].map((match) => ({ at: match.index ?? 0, text: match[0] })))
    .filter((match) => match.text)
    .sort((left, right) => left.at - right.at || right.text.length - left.text.length)
  let out = ''
  let last = 0
  for (const match of matches) {
    if (match.at < last) continue
    out += source.slice(last, match.at)
    pieces.push(match.text)
    out += noteCleanupToken(pieces.length)
    last = match.at + match.text.length
  }
  out += source.slice(last)
  const text = out
    .split('\n')
    .map((line) => line.replace(/[ \t]+$/g, ''))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  return { text, pieces, hadFormatting: false, words: noteCleanupWordCount(text) }
}

/** The tidied words as plain text, each token replaced by the text it stands for (an unknown token is dropped). */
export function tidiedPlainText(tidied: string, pieces: readonly string[]): string {
  return tidied.replace(new RegExp(NOTE_CLEANUP_TOKEN_PATTERN, 'g'), (_token, number: string) => pieces[Number(number) - 1] ?? '')
}

/** The tidied words as HTML, each token replaced by the piece it stands for (an unknown token is dropped). */
export function tidiedNoteHtml(tidied: string, pieces: readonly string[]): string {
  const pattern = new RegExp(NOTE_CLEANUP_TOKEN_PATTERN, 'g')
  let html = ''
  let last = 0
  for (const match of tidied.matchAll(pattern)) {
    html += escapeNoteText(tidied.slice(last, match.index))
    html += pieces[Number(match[1]) - 1] ?? ''
    last = (match.index ?? 0) + match[0].length
  }
  html += escapeNoteText(tidied.slice(last))
  return html.replace(/\n/g, '<br>')
}
