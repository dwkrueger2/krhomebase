// file: packages/contracts/src/aiEntryLinks.ts
/**
 * Links and code chips in the WorkStream entries an AI makes (API patch 137, web patch 703, migration 161; plan
 * `docs/25_AI_Entry_Chips_And_Links_Plan.md`; the requester, Dec 11, 2026: "Let's just allow URLs to be linked to
 * there, but let's just do a little bit of a soft secure check").
 *
 * **Links.** The AI sends them apart from the note (`AiEntryBody.links`), at most 5. The API checks and rebuilds each
 * address with `checkAiLinkAddress`. The checks are soft: no outside service is asked, and KR Homebase never opens the
 * page.
 *   - `https://` only, with no name before the host (`@`), no port and no IP address;
 *   - no link shortener or redirector, because the page it leads to cannot be seen;
 *   - the host as a browser reads it, so a look-alike written in another alphabet shows as `xn--...`;
 *   - tracking parts of the query (`utm_*`, `fbclid`, `gclid` and the like) taken out;
 *   - at most 300 characters after that.
 * The kind (Drive, Docs, Gmail or a web page) and the host shown come from the address, never from the AI's words. A
 * refused link refuses the whole entry (`AI_LINK_NOT_ALLOWED`), and the AI asks the person. A link opens in a new window
 * cut off from KR Homebase (`noopener noreferrer`).
 *
 * **Codes.** `Client 107` and `Matter 107.2` in the note become chips when that client (and its matter) exists
 * (`findAiNoteCodes`, `aiNoteHtml`). `WS #SHZ7GWE`, `Task #T4K9QWS` and `Lead L012` are drawn as links in every note
 * already (apps/web, `codeLinks.ts`), so nothing is stored for them.
 */

import { z } from 'zod'

/** The address reader every runtime here has (Workers, browsers, Node); this package has no library that types it. */
interface ReadAddress {
  readonly href: string
  readonly protocol: string
  readonly username: string
  readonly password: string
  readonly port: string
  readonly pathname: string
  hostname: string
  search: string
}
declare const URL: { new (address: string): ReadAddress }

/** Links one entry may carry. */
export const AI_ENTRY_LINKS_MAX = 5
/** The longest label of a link. */
export const AI_LINK_LABEL_MAX = 80
/** The longest address kept, after the tracking parts are taken out. */
export const AI_LINK_ADDRESS_MAX = 300
/** The most client and matter codes looked up for one note. */
export const AI_NOTE_CODES_MAX = 10

export const AI_LINK_KINDS = ['drive', 'doc', 'gmail', 'web'] as const
export const AiLinkKind = z.enum(AI_LINK_KINDS)
export type AiLinkKind = z.infer<typeof AiLinkKind>

/** One link as the AI sends it. */
export const AiEntryLinkInput = z.object({
  address: z.string().trim().min(1).max(2000).describe('The whole https address. Not a short link (bit.ly and the like), and never one you made up.'),
  label: z.string().trim().max(AI_LINK_LABEL_MAX).optional().describe('A few words saying what it is, for example "Signed deed". Left out: the site\'s name.'),
})
export type AiEntryLinkInput = z.infer<typeof AiEntryLinkInput>

/** One link as it is saved and shown. */
export const WorkstreamEntryLink = z.object({
  kind: AiLinkKind.describe('drive, doc (Docs, Sheets or Slides), gmail, or web; read from the address.'),
  address: z.string().describe('The checked https address.'),
  host: z.string().describe('The site, as a browser reads it.'),
  label: z.string().describe('What the link is.'),
})
export type WorkstreamEntryLink = z.infer<typeof WorkstreamEntryLink>

/** What `checkAiLinkAddress` answers: the link rebuilt, or why it is refused in one sentence. */
export type AiLinkCheck = { ok: true; kind: AiLinkKind; address: string; host: string } | { ok: false; reason: string }

/** Link shorteners: the address they lead to cannot be seen. */
const SHORTENERS: ReadonlySet<string> = new Set([
  'adf.ly', 'bit.do', 'bit.ly', 'bl.ink', 'buff.ly', 'cutt.ly', 'fb.me', 'goo.gl', 'is.gd', 'lnkd.in', 'ow.ly',
  'rb.gy', 'rebrand.ly', 's.id', 'shorturl.at', 't.co', 't.ly', 'tiny.cc', 'tiny.one', 'tinyurl.com', 'v.gd', 'x.gd',
  'zpr.io',
])

/** Redirectors: pages that send the browser on to another address. */
const REDIRECTOR_HOSTS: ReadonlySet<string> = new Set([
  'away.vk.com', 'href.li', 'l.facebook.com', 'l.instagram.com', 'lm.facebook.com', 'out.reddit.com', 't.umblr.com',
  'urldefense.com', 'urldefense.proofpoint.com',
])

/** Query parts that only track who opened the link. */
const TRACKING_PARTS = /^(?:utm_.+|fbclid|gclid|dclid|gbraid|wbraid|msclkid|yclid|igshid|mc_cid|mc_eid|mkt_tok|oly_anon_id|oly_enc_id|vero_id|_hsenc|_hsmi|_ga|_gl)$/i

/** Whether a host, and for a few sites its path, only sends the browser on. */
function isRedirector(host: string, pathname: string): boolean {
  if (REDIRECTOR_HOSTS.has(host) || host.endsWith('.safelinks.protection.outlook.com')) return true
  const bare = host.replace(/^www\./, '')
  if (/^google\.[a-z]{2,3}(?:\.[a-z]{2})?$/.test(bare) && pathname === '/url') return true
  return (bare === 'youtube.com' && pathname === '/redirect') || (bare === 'linkedin.com' && pathname.startsWith('/redir'))
}

/** The query without its tracking parts, every other part kept exactly as written. */
function withoutTracking(search: string): string {
  const parts = search.replace(/^\?/, '').split('&').filter((part) => {
    if (!part) return false
    const name = part.split('=')[0] ?? ''
    let decoded = name
    try {
      decoded = decodeURIComponent(name.replace(/\+/g, ' '))
    } catch {
      // A name that cannot be decoded is compared as written.
    }
    return !TRACKING_PARTS.test(decoded)
  })
  return parts.length ? `?${parts.join('&')}` : ''
}

/** The kind of a checked address. */
function kindOf(host: string): AiLinkKind {
  if (host === 'drive.google.com') return 'drive'
  if (host === 'docs.google.com') return 'doc'
  if (host === 'mail.google.com') return 'gmail'
  return 'web'
}

/** Checks and rebuilds one address (see the file comment). */
export function checkAiLinkAddress(raw: string): AiLinkCheck {
  const refuse = (reason: string): AiLinkCheck => ({ ok: false, reason })
  const text = raw.trim()
  if (!text) return refuse('it is empty.')
  if (/[\s\u0000-\u001f\u007f<>"`\\]/.test(text)) return refuse('it holds spaces or characters an address cannot hold.')
  if (!/^https:\/\//i.test(text)) return refuse('only https:// addresses are taken.')
  let url: ReadAddress
  try {
    url = new URL(text)
  } catch {
    return refuse('it is not an address.')
  }
  if (url.protocol !== 'https:') return refuse('only https:// addresses are taken.')
  if (url.username || url.password) return refuse('an address with a name before the site (@) is not taken.')
  if (url.port) return refuse('an address with a port number is not taken.')
  const host = url.hostname.toLowerCase().replace(/\.$/, '')
  // The browser's own reading turns 0x7f.1 or 2130706433 into 127.0.0.1, so one pattern covers every form.
  if (host.startsWith('[') || /^\d{1,3}(?:\.\d{1,3}){3}$/.test(host)) return refuse('an address made of numbers (an IP address) is not taken.')
  if (!host.includes('.') || !/^[a-z0-9.-]+$/.test(host)) return refuse('its site name is not a public one.')
  if (SHORTENERS.has(host.replace(/^www\./, ''))) return refuse('short links are not taken, because the page they lead to cannot be seen. Use the page\'s own address.')
  if (isRedirector(host, url.pathname)) return refuse('it only sends the browser on to another page. Use the page\'s own address.')
  url.hostname = host
  url.search = withoutTracking(url.search)
  const address = url.href
  if (address.length > AI_LINK_ADDRESS_MAX) return refuse(`it is longer than ${AI_LINK_ADDRESS_MAX} characters.`)
  return { ok: true, kind: kindOf(host), address, host }
}

/** A link's label on one line, without angle brackets; the site's name when there is none. */
export function aiLinkLabel(label: string | undefined, host: string): string {
  const clean = (label ?? '').replace(/[\u0000-\u001f\u007f<>]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, AI_LINK_LABEL_MAX).trim()
  return clean || host
}

/** Every link of an entry checked: the links to save (an address sent twice once), or the first refusal. */
export function checkAiEntryLinks(inputs: readonly AiEntryLinkInput[]): { links: WorkstreamEntryLink[] } | { refused: { number: number; reason: string } } {
  const links: WorkstreamEntryLink[] = []
  for (const [index, input] of inputs.entries()) {
    const check = checkAiLinkAddress(input.address)
    if (!check.ok) return { refused: { number: index + 1, reason: check.reason } }
    if (links.some((link) => link.address === check.address)) continue
    links.push({ kind: check.kind, address: check.address, host: check.host, label: aiLinkLabel(input.label, check.host) })
  }
  return { links }
}

/**
 * The links saved with an entry (`ai_connector_entry.links_json`), checked again as they are read, so a row changed by
 * hand can never draw an address the checks refuse.
 */
export function readAiEntryLinks(json: string | null | undefined): WorkstreamEntryLink[] {
  if (!json) return []
  let saved: unknown
  try {
    saved = JSON.parse(json)
  } catch {
    return []
  }
  if (!Array.isArray(saved)) return []
  const links: WorkstreamEntryLink[] = []
  for (const item of saved.slice(0, AI_ENTRY_LINKS_MAX)) {
    const row = item as { address?: unknown; label?: unknown } | null
    if (typeof row?.address !== 'string') continue
    const check = checkAiLinkAddress(row.address)
    if (check.ok) links.push({ kind: check.kind, address: check.address, host: check.host, label: aiLinkLabel(typeof row.label === 'string' ? row.label : undefined, check.host) })
  }
  return links
}

// ---------------------------------------------------------------------------------------------------------------------
// Codes in the note
// ---------------------------------------------------------------------------------------------------------------------

/** `Client 107` or `Matter 107.2` (capital first letter), with or without `#`. */
const NOTE_CODE = /\b(?:(Client) #?(\d{1,6})(?![\d]|\.\d)|(Matter) #?(\d{1,6}\.\d{1,3}))\b/g

/** A client or matter number named in a note. */
export interface AiNoteCode {
  kind: 'client' | 'matter'
  /** `107`, or `107.2` for a matter. */
  number: string
}

/** The key of a code in the chips `aiNoteHtml` is given: `client:107`, `matter:107.2`. */
export function aiNoteCodeKey(code: AiNoteCode): string {
  return `${code.kind}:${code.number}`
}

/** The client and matter numbers a note names, each once, at most `AI_NOTE_CODES_MAX`. */
export function findAiNoteCodes(note: string): AiNoteCode[] {
  const found = new Map<string, AiNoteCode>()
  for (const match of note.matchAll(NOTE_CODE)) {
    const code: AiNoteCode = match[1] ? { kind: 'client', number: match[2]! } : { kind: 'matter', number: match[4]! }
    found.set(aiNoteCodeKey(code), code)
    if (found.size >= AI_NOTE_CODES_MAX) break
  }
  return [...found.values()]
}

/** What a code opens: the chip's code, and a matter's client. */
export interface AiNoteChip {
  code: string
  clientId?: string
  title: string
}

const escapeHtml = (text: string): string => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')

/** One paragraph's words, escaped, with the known codes as chips (the note editor's chip markup). */
function chippedWords(words: string, chips: ReadonlyMap<string, AiNoteChip>): string {
  let html = ''
  let from = 0
  for (const match of words.matchAll(NOTE_CODE)) {
    const kind = match[1] ? 'client' : 'matter'
    const chip = chips.get(aiNoteCodeKey({ kind, number: match[2] ?? match[4] ?? '' }))
    if (!chip) continue
    const client = chip.clientId ? ` data-ws-client="${escapeHtml(chip.clientId)}"` : ''
    html += escapeHtml(words.slice(from, match.index))
    html += `<span data-ws-tag="${kind}" data-ws-code="${escapeHtml(chip.code)}"${client} role="link" tabindex="0" title="${escapeHtml(chip.title)}">${escapeHtml(match[0])}</span>`
    from = match.index + match[0].length
  }
  return html + escapeHtml(words.slice(from))
}

/**
 * The note as HTML with its codes as chips: a blank line starts a paragraph, a line break stays. Only words the API
 * found a record for become chips. The WorkStream cleans it again as it saves (`cleanNoteHtml`).
 */
export function aiNoteHtml(note: string, chips: ReadonlyMap<string, AiNoteChip>): string {
  return note
    .replace(/\r\n?/g, '\n')
    .trim()
    .split(/\n{2,}/)
    .map((paragraph) => `<p>${chippedWords(paragraph, chips).replace(/\n/g, '<br>')}</p>`)
    .join('')
}
