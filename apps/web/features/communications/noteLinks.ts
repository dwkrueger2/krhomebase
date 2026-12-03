// file: apps/web/features/communications/noteLinks.ts
/**
 * Web addresses in a note (web patch 638, the requester, Dec 2, 2026): which copied or typed words are an address, and
 * the addresses written as plain words. Pure functions only; the editor's half is `useNoteLinks.client.ts`.
 */

/** A copied text that is one web address, as a link's `href`; null for anything else. */
export function webAddress(text: string): string | null {
  const words = text.trim()
  if (!words || /\s/.test(words)) return null
  const address = /^www\.[^.]+\.\S/i.test(words) ? `https://${words}` : words
  if (!/^(?:https?:\/\/|file:\/\/|mailto:)\S/i.test(address)) return null
  try {
    return new URL(address).href
  } catch {
    return null
  }
}

/**
 * What was typed or pasted in the link box, as a link's `href`: a web address (with or without `https://`), an email
 * address, or a folder path. Null when it cannot be a safe link.
 */
export function typedAddress(text: string): string | null {
  // Windows "Copy as path" puts the path in quotes.
  const words = text.trim().replace(/^"(.*)"$/, '$1')
  if (!words) return null
  const whole = webAddress(words.replace(/ /g, '%20'))
  if (whole) return whole
  if (/^[a-z]:[\\/]/i.test(words)) return webAddress(`file:///${encodeURI(words.replace(/\\/g, '/'))}`)
  if (/^\\\\[^\\]/.test(words)) return webAddress(`file:${encodeURI(words.replace(/\\/g, '/'))}`)
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(words)) return webAddress(`mailto:${words}`)
  if (/^[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:[/?#:]\S*)?$/i.test(words)) return webAddress(`https://${words}`)
  return null
}

/** A link whose address may be opened. */
export function safeAddress(href: string | null | undefined): boolean {
  return /^(?:https?|file|mailto):/i.test((href ?? '').trim())
}

/** One piece of a plain text: words, or a web address. */
export interface NoteTextPart {
  text: string
  href: string | null
}

/** A plain text split at its web addresses. A full stop or bracket after an address is not part of it. */
export function noteTextParts(text: string): NoteTextPart[] {
  const parts: NoteTextPart[] = []
  let from = 0
  for (const match of text.matchAll(/\b(?:https?:\/\/|www\.)[^\s<>"]+/gi)) {
    const words = match[0].replace(/[.,;:!?')\]]+$/, '')
    const href = webAddress(words)
    if (!href) continue
    const at = match.index ?? 0
    if (at > from) parts.push({ text: text.slice(from, at), href: null })
    parts.push({ text: words, href })
    from = at + words.length
  }
  if (from < text.length) parts.push({ text: text.slice(from), href: null })
  return parts
}

/** Escapes words for HTML. */
export function htmlText(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

/** The note has something plain text cannot hold (bold, a link, a tag), so its HTML is worth keeping. */
export function noteIsRich(html: string): boolean {
  return /<(?!\/?(?:br|div|p)\b)[a-z]/i.test(html)
}
