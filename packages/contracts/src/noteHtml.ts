// file: packages/contracts/src/noteHtml.ts
/**
 * Cleans the HTML of a note (API patch 89, web patch 638): WorkStream notes and task descriptions. The API cleans before
 * it saves and before it answers; the screens clean again before they draw. One cleaner, so the two never differ.
 *
 * It keeps a short list of tags and builds each one again with only the attributes it may have, so nothing a browser could
 * run gets through: everything else loses its tag and keeps its words. A WorkStream tag chip keeps its `data-ws-*`
 * attributes. It reads the text once from start to end, however the HTML is written. Pure.
 */

const KEPT_TAGS = new Set(['a', 'b', 'blockquote', 'br', 'div', 'em', 'i', 'li', 'ol', 'p', 's', 'span', 'strong', 'u', 'ul'])
/** Tags whose end is the end of a line in a pasted page. */
const LINE_TAGS = new Set(['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'section', 'article', 'tr', 'pre'])
/** Tags that go together with what is inside them. */
const DROPPED_WITH_CONTENT = new Set(['script', 'style', 'template', 'noscript', 'textarea', 'title', 'iframe', 'object', 'svg', 'math', 'select', 'head'])
/** A whole tag, a comment's start, or a bracket that is only a character. A "<" inside a tag ends it: it never was one. */
const TOKEN = /<!--|<(\/?)([a-z][a-z0-9]*)((?:"[^"<]*"|'[^'<]*'|[^'"<>])*)>|[<>]/gi

const attributeValue = (value: string) => value.replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

function attributesOf(words: string): Map<string, string> {
  const found = new Map<string, string>()
  // The first of two attributes with one name counts, as in a browser.
  for (const match of words.matchAll(/(?:^|[\s"'/])([a-z][a-z0-9-]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/gi)) {
    const name = match[1]!.toLowerCase()
    if (!found.has(name)) found.set(name, match[2] ?? match[3] ?? match[4] ?? '')
  }
  return found
}

/** The opening tag as it is kept, or null when the tag is not. */
function openingTag(tag: string, words: string): string | null {
  if (tag === 'a') {
    const href = attributesOf(words).get('href')?.trim() ?? ''
    return /^(?:https?:\/\/|file:|mailto:)/i.test(href) ? `<a href="${attributeValue(href)}" target="_blank" rel="noopener noreferrer">` : null
  }
  if (tag !== 'span') return `<${tag}>`
  // A span is kept only as a tag chip.
  const attributes = attributesOf(words)
  const kind = attributes.get('data-ws-tag') ?? ''
  const code = attributes.get('data-ws-code') ?? ''
  if (!/^[a-z]{1,20}$/i.test(kind) || !code) return null
  const client = attributes.get('data-ws-client')
  const title = attributes.get('title')
  // A chip in the editor is removed whole, never typed into.
  const whole = attributes.get('contenteditable') === 'false'
  return `<span data-ws-tag="${kind}" data-ws-code="${attributeValue(code)}"${client ? ` data-ws-client="${attributeValue(client)}"` : ''} role="link" tabindex="0"${title ? ` title="${attributeValue(title)}"` : ''}${whole ? ' contenteditable="false"' : ''}>`
}

/** See the file comment. */
export function cleanNoteHtml(html: string): string {
  let cleaned = ''
  let from = 0
  const open: Array<{ tag: string; kept: string | null }> = []
  // How many of each tag are open, and the ends that are not in the rest of the text.
  const count = new Map<string, number>()
  const noEnd = new Set<string>()
  const token = new RegExp(TOKEN)

  /** Where what started at `at` ends, or -1. */
  function endOf(name: string, end: RegExp, at: number): number {
    if (noEnd.has(name)) return -1
    end.lastIndex = at
    if (end.test(html)) return end.lastIndex
    noEnd.add(name)
    return -1
  }

  for (let match = token.exec(html); match; match = token.exec(html)) {
    const piece = match[0]
    cleaned += html.slice(from, match.index)
    from = token.lastIndex
    const name = match[2]?.toLowerCase()
    if (!name) {
      const end = piece === '<!--' ? endOf(piece, /-->/g, from) : -1
      if (end >= 0) from = token.lastIndex = end
      else cleaned += piece === '>' ? '&gt;' : piece.replace('<', '&lt;')
      continue
    }
    const words = match[3] ?? ''
    const saved = LINE_TAGS.has(name) ? 'div' : KEPT_TAGS.has(name) ? name : null
    if (match[1]) {
      if (!saved || !count.get(name)) continue
      for (let entry = open.pop(); entry; entry = open.pop()) {
        count.set(entry.tag, count.get(entry.tag)! - 1)
        if (entry.kept) cleaned += `</${entry.kept}>`
        if (entry.tag === name) break
      }
      continue
    }
    if (DROPPED_WITH_CONTENT.has(name)) {
      const end = endOf(name, new RegExp(`</${name}(?![a-z0-9])[^<>]*>`, 'gi'), from)
      if (end >= 0) from = token.lastIndex = end
      continue
    }
    if (!saved) continue
    if (saved === 'br') {
      cleaned += '<br>'
      continue
    }
    const opening = openingTag(saved, words)
    cleaned += opening ?? ''
    if (/\/\s*$/.test(words)) cleaned += opening ? `</${saved}>` : ''
    else {
      open.push({ tag: name, kept: opening ? saved : null })
      count.set(name, (count.get(name) ?? 0) + 1)
    }
  }
  cleaned += html.slice(from)
  return cleaned + open.reverse().map((entry) => (entry.kept ? `</${entry.kept}>` : '')).join('')
}
