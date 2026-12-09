// file: apps/web/features/communications/probableChips.ts
/**
 * Probable chips (web patch 687; voice notes stage V3b, `docs/20_Voice_Notes_Plan.md`, decision 4; the requester, Dec 8,
 * 2026: "the Probable chip items can be 'Yellow' Unchiped that can be clicked on to resolve in the context on the right
 * side ... a left jagged side on the left chip appearance beside the color to tell the user that this entry is probably
 * unchiped"). A name Tidy with AI noticed that is not a tag yet:
 *
 * ```html
 * <span data-ws-probable="person" data-ws-probable-id="p1" data-ws-probable-text="Bob Smith"
 *   data-ws-probable-hint="caller about the funding" data-ws-probable-variants="Robert Smith" title="...">Bob Smith</span>
 * ```
 *
 * - **Drawn** as a yellow flag with its tails on the left and a 1px yellow outline all round (`PROBABLE_CHIP_STYLES`,
 *   web patch 691; a saw-tooth left edge before), the colors the personal settings
 *   `--kr-theme-workstream-tag-probable-line|fill|text`, under WorkStream Colors.
 * - **Never saved** (answer A, "save as plain words"): the editor reports its note through `withoutProbableChips`, so a
 *   save and the browser draft get the plain words; contracts `cleanNoteHtml` drops such a span to its words as well.
 * - **Typing inside one** makes it plain words (answer D): the editor unwraps it when its words no longer match
 *   `data-ws-probable-text` (`probableChipToUnwrap`).
 * - The span carries its mention (kind, words, hint, other spellings), so whatever reads the note (Entry Context, the
 *   matcher) needs nothing else (`readProbableChips`).
 *
 * Pure functions only, on HTML strings and on the few node fields they read.
 */

import type { NoteCleanupMention } from '@krhomebase/contracts'

/** The kinds a mention may name (contracts `NoteCleanupMention['kind']`). */
export type ProbableKind = NoteCleanupMention['kind']

/** A probable chip as read back from the note. */
export interface ProbableName {
  id: string
  kind: ProbableKind
  /** The words in the note. */
  text: string
  hint: string
  variants: string[]
}

/** Separates the other spellings in `data-ws-probable-variants` (no name holds it). */
const VARIANT_SEPARATOR = '|'

/** The words of the kind, for the chip's tip. */
const KIND_WORDS: Record<ProbableKind, string> = { client: 'a client', matter: 'a matter', person: 'a person', lead: 'a lead', business: 'a business' }

/** Text as HTML. */
function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

/** HTML text back to plain text (the few entities `escapeHtml` and the browser write). */
function unescapeHtml(text: string): string {
  return text.replace(/&nbsp;/g, '\xa0').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&')
}

/** The chip's tip: what it probably is, and what to do. */
export function probableChipTitle(kind: ProbableKind, hint: string): string {
  return `Probably ${KIND_WORDS[kind] ?? 'a name'}${hint ? ` (${hint})` : ''}, not tagged yet. Saved as plain words unless you tag it.`
}

/** The opening tag of a probable chip for one mention. */
function probableChipOpening(mention: NoteCleanupMention, id: string): string {
  const variants = mention.variants.filter((variant) => !variant.includes(VARIANT_SEPARATOR)).join(VARIANT_SEPARATOR)
  return `<span data-ws-probable="${escapeHtml(mention.kind)}" data-ws-probable-id="${id}" data-ws-probable-text="${escapeHtml(mention.text)}" data-ws-probable-hint="${escapeHtml(mention.hint)}" data-ws-probable-variants="${escapeHtml(variants)}" title="${escapeHtml(probableChipTitle(mention.kind, mention.hint))}">`
}

/** A letter or digit: a name must not start or end inside a word. */
const WORD_CHARACTER = /[\p{L}\p{N}]/u

/**
 * Wraps each mention's words in the tidied note as a probable chip: the first place the words stand as whole words, in
 * plain text (never inside a tag chip, a link or another probable chip). A mention whose words are not found is left out.
 *
 * @param html - The tidied note, already cleaned (contracts `cleanNoteHtml`).
 * @param mentions - The names the AI noticed (their `text` is the note's own words).
 * @returns The note with the chips; ids `p1`, `p2`, ... in the mentions' order.
 */
export function withProbableChips(html: string, mentions: readonly NoteCleanupMention[]): string {
  let out = html
  mentions.forEach((mention, index) => {
    const words = escapeHtml(mention.text)
    if (!mention.text.trim()) return
    // Walk the note's text between tags, skipping what is inside an `a` or a `span` (tag chips and probable chips).
    const parts = out.split(/(<[^>]+>)/)
    let depth = 0
    for (let part = 0; part < parts.length; part += 1) {
      const piece = parts[part]!
      if (piece.startsWith('<')) {
        if (/^<(a|span)\b/i.test(piece)) depth += 1
        else if (/^<\/(a|span)>/i.test(piece)) depth = Math.max(0, depth - 1)
        continue
      }
      if (depth) continue
      let from = 0
      for (;;) {
        const at = piece.indexOf(words, from)
        if (at < 0) break
        const before = piece[at - 1] ?? ''
        const after = piece[at + words.length] ?? ''
        if (!WORD_CHARACTER.test(before) && !WORD_CHARACTER.test(after)) {
          parts[part] = `${piece.slice(0, at)}${probableChipOpening(mention, `p${index + 1}`)}${words}</span>${piece.slice(at + words.length)}`
          out = parts.join('')
          return
        }
        from = at + 1
      }
    }
  })
  return out
}

/** A probable chip's opening tag and its words (a probable chip holds only words). */
const PROBABLE_CHIP = /<span\b[^>]*\bdata-ws-probable="[^"]*"[^>]*>([^<]*(?:<(?!\/span>)[^<]*)*)<\/span>/g

/** The note with every probable chip turned back into its plain words: what is saved and kept in the draft. */
export function withoutProbableChips(html: string): string {
  return html.includes('data-ws-probable') ? html.replace(PROBABLE_CHIP, '$1') : html
}

/** One attribute's value from an opening tag, unescaped. */
function attribute(tag: string, name: string): string {
  const found = new RegExp(`\\b${name}="([^"]*)"`).exec(tag)
  return found ? unescapeHtml(found[1]!) : ''
}

/** The probable chips still in a note, in order (Entry Context's Probable names, the matcher). */
export function readProbableChips(html: string): ProbableName[] {
  if (!html.includes('data-ws-probable')) return []
  const names: ProbableName[] = []
  for (const match of html.matchAll(/<span\b[^>]*\bdata-ws-probable="[^"]*"[^>]*>/g)) {
    const tag = match[0]
    const variants = attribute(tag, 'data-ws-probable-variants')
    names.push({
      id: attribute(tag, 'data-ws-probable-id'),
      kind: attribute(tag, 'data-ws-probable') as ProbableKind,
      text: attribute(tag, 'data-ws-probable-text'),
      hint: attribute(tag, 'data-ws-probable-hint'),
      variants: variants ? variants.split(VARIANT_SEPARATOR) : [],
    })
  }
  return names
}

/** The few node fields `probableChipToUnwrap` reads (a DOM node has them). */
export interface ProbableNode {
  nodeType: number
  parentNode: ProbableNode | null
  textContent: string | null
  getAttribute?: (name: string) => string | null
  hasAttribute?: (name: string) => boolean
}

/**
 * The probable chip the caret is typing inside, when its words no longer match what the AI named: the editor turns it
 * into plain words (answer D). Null when the caret is not in one, or its words are unchanged.
 */
export function probableChipToUnwrap<T extends ProbableNode>(caretNode: T | null, editor: T): T | null {
  for (let node = caretNode; node && node !== editor; node = node.parentNode as T | null) {
    if (node.nodeType !== 1 || !node.hasAttribute?.('data-ws-probable')) continue
    const named = node.getAttribute?.('data-ws-probable-text') ?? ''
    return (node.textContent ?? '') === named ? null : node
  }
  return null
}

/**
 * A probable chip on the dark Communication Colors (web patch 691; the requester, Dec 9, 2026: "I really like those flags
 * better"; designed in `apps/test/note-chips`): the tour flag's pennant with its tails on the left. A V is cut 5px into
 * the left end and the right end is square. One `clip-path` cannot draw a border along the cut, so the chip draws two
 * layers behind its words: the whole shape in the yellow line color (`before:`), then the same shape 1px smaller in the
 * fill (`after:`), which leaves a 1px yellow outline all round, along both tails too. The span itself has no background
 * or border, and the note's HTML is the same `data-ws-probable` span as before.
 *
 * The shape, `polygon(0 0, 100% 0, 100% 100%, 0 100%, 5px 50%)`, is written out in each class, because Tailwind finds
 * only class names written in full.
 */
export const PROBABLE_CHIP_STYLES = [
  '[&_[data-ws-probable]]:relative [&_[data-ws-probable]]:isolate [&_[data-ws-probable]]:pl-[8px] [&_[data-ws-probable]]:pr-[4px] [&_[data-ws-probable]]:py-[1px]',
  '[&_[data-ws-probable]]:font-semibold [&_[data-ws-probable]]:text-(color:--kr-theme-workstream-tag-probable-text) [&_[data-ws-probable]]:whitespace-nowrap [&_[data-ws-probable]]:cursor-pointer',
  "[&_[data-ws-probable]]:before:absolute [&_[data-ws-probable]]:before:inset-0 [&_[data-ws-probable]]:before:-z-10 [&_[data-ws-probable]]:before:content-['']",
  '[&_[data-ws-probable]]:before:bg-(--kr-theme-workstream-tag-probable-line) [&_[data-ws-probable]]:before:[clip-path:polygon(0_0,100%_0,100%_100%,0_100%,5px_50%)]',
  "[&_[data-ws-probable]]:after:absolute [&_[data-ws-probable]]:after:inset-[1px] [&_[data-ws-probable]]:after:-z-10 [&_[data-ws-probable]]:after:content-['']",
  '[&_[data-ws-probable]]:after:bg-(--kr-theme-workstream-tag-probable-fill) [&_[data-ws-probable]]:after:[clip-path:polygon(0_0,100%_0,100%_100%,0_100%,5px_50%)]',
].join(' ')

/** The same flag on a page or a card in the theme's own colors: the fill and words mixed from the line color. */
export const PROBABLE_CHIP_PAGE_STYLES = [
  '[&_[data-ws-probable]]:relative [&_[data-ws-probable]]:isolate [&_[data-ws-probable]]:pl-[8px] [&_[data-ws-probable]]:pr-[4px] [&_[data-ws-probable]]:py-[1px]',
  '[&_[data-ws-probable]]:font-semibold [&_[data-ws-probable]]:text-[color-mix(in_srgb,var(--kr-theme-workstream-tag-probable-line)_35%,var(--kr-theme-text))] [&_[data-ws-probable]]:whitespace-nowrap [&_[data-ws-probable]]:cursor-pointer',
  "[&_[data-ws-probable]]:before:absolute [&_[data-ws-probable]]:before:inset-0 [&_[data-ws-probable]]:before:-z-10 [&_[data-ws-probable]]:before:content-['']",
  '[&_[data-ws-probable]]:before:bg-(--kr-theme-workstream-tag-probable-line) [&_[data-ws-probable]]:before:[clip-path:polygon(0_0,100%_0,100%_100%,0_100%,5px_50%)]',
  "[&_[data-ws-probable]]:after:absolute [&_[data-ws-probable]]:after:inset-[1px] [&_[data-ws-probable]]:after:-z-10 [&_[data-ws-probable]]:after:content-['']",
  '[&_[data-ws-probable]]:after:bg-[color-mix(in_srgb,var(--kr-theme-workstream-tag-probable-line)_28%,var(--kr-theme-card-surface))] [&_[data-ws-probable]]:after:[clip-path:polygon(0_0,100%_0,100%_100%,0_100%,5px_50%)]',
].join(' ')

/**
 * Not a name, as one undoable edit (web patch 687): the yellow name and one plain character beside it are replaced by the
 * same words without the chip. Chrome keeps the look of what it replaces (color, background, bold) when the replaced part
 * starts inside a styled element; starting on a plain character beside it leaves plain words. Null when no plain words
 * touch the chip (the caller then unwraps it directly, not undoable).
 */
export function plainWordsEdit(chip: Element): { range: Range; text: string } | null {
  const words = chip.textContent ?? ''
  const range = chip.ownerDocument.createRange()
  const before = chip.previousSibling
  if (before?.nodeType === Node.TEXT_NODE && (before as Text).data.length) {
    const text = before as Text
    range.setStart(text, text.data.length - 1)
    range.setEndAfter(chip)
    return { range, text: text.data.slice(-1) + words }
  }
  const after = chip.nextSibling
  if (after?.nodeType === Node.TEXT_NODE && (after as Text).data.length) {
    range.setStartBefore(chip)
    range.setEnd(after, 1)
    return { range, text: words + (after as Text).data[0] }
  }
  return null
}

