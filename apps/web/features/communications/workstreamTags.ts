// file: apps/web/features/communications/workstreamTags.ts
/**
 * WorkStream tags (FB-0027, web patch 590; the requester, Nov 23, 2026): typed at the start of a word in the WorkStream
 * editor, a tag prefix opens a short list of one kind of record, and the pick becomes a chip in the note that opens
 * the record when clicked.
 *
 * | Kind     | Default | Lists                                         | Opens (`openKRCode`)                     |
 * |----------|---------|-----------------------------------------------|------------------------------------------|
 * | `client` | `@@`    | client accounts (the browser's contact list)  | the client (`client`, its number)        |
 * | `matter` | `##`    | matters by number, any client                 | the matter (`matter`, with its client)   |
 * | `person` | `!!`    | leads, and people who are not clients         | the lead (`lead`, LCID) or the contact   |
 * | `entity` | `$$`    | businesses, clients or not                    | the business (`contact`, its ECID)       |
 *
 * The prefixes are the person's own, all six (User Settings → Preferences → WorkStream tags; contracts `workstreamTagsOf`).
 *
 * **`++` lists everyone** (web patch 635; the requester, Dec 2, 2026): clients, leads, people and businesses together,
 * with **New contact** as its last line. Its lines are in `workstreamContactTag.ts`. **A third `+`** (`+++`, or after the name: `++Ann Example+`) opens the
 * New contact box at once, with no list to pick from (web patch 636; the requester, Dec 2, 2026).
 *
 * **Matters by number only** (web patch 591, the requester, Nov 24, 2026): a matter's title mostly repeats its client's
 * name, so the matter tag follows digits and dots only (`##077.1`) and its chip is the number alone. It lists every
 * client's matters from the browser's contact list (each contact's `relatedMatters`; the client is the number before
 * the dot), the chosen client's first, so it works in the firm feed with no client chosen (Internal). `##` and `$$`
 * were swapped in the same patch.
 *
 * **The chip in the saved note** is a `span` with `data-ws-tag` (the code kind), `data-ws-code`, and for a matter
 * `data-ws-client`, plus `role="link"`, `tabindex="0"` and a `title`. The API's note cleanup keeps these attributes
 * (contracts `cleanNoteHtml`, the same one the screens use). The screens that draw a
 * saved note style the chip by its attribute and follow it with `followWorkstreamTag`, which hands the code to
 * `openKRCode` (apps/web/AGENTS.md, "Following a code"). The attributes are `data-ws-*`, not `data-kr-*`, because
 * they are part of the stored note and are styled (AGENTS_05 keeps `data-kr-*` for inspection only).
 *
 * **The tag rematch** (web patch 687; voice notes stage V3b, the requester, Dec 8, 2026: "add a marker (@@) before a word
 * and that should attempt a rematch with the next two words"): a prefix typed straight before words already written
 * (`@@` before "Bob Smith called") searches the next two words after the caret, then the next one
 * (`workstreamTagAhead`); a pick takes the prefix and those words.
 *
 * Pure functions only: the editor's half is `useWorkstreamTagging.client.ts`.
 */

import type { WorkstreamTagPrefixesPreference, WorkstreamTags } from '@krhomebase/contracts'
import { codeLinkTitle, codeTextParts, openKRCode, type KRCodeKind, type KRCodeTarget } from '@/components/ui/codeLinks'
import type { KRContactRecord } from '@/features/contacts/types'
import { noteTextParts } from './noteLinks'
import { contactSearchText } from './workStreamContacts'

/** The four kinds of tag. */
export type WorkstreamTagKind = keyof WorkstreamTagPrefixesPreference

/** What a tag list shows: one of the four kinds, or every contact (`++`, web patch 635). */
export type WorkstreamTagListKind = WorkstreamTagKind | 'contact'

/** A tag being typed: its kind, the prefix, what follows it, and where the prefix starts in the text before the caret. */
export interface WorkstreamTagTrigger {
  /** `newContact` opens a box; it has no list. */
  kind: WorkstreamTagListKind | 'newContact'
  prefix: string
  query: string
  start: number
}

/** A matter the matter tag can offer (the composer's matter list, or a contact's related matters). */
export interface WorkstreamTagMatter {
  id: string
  number: string
  label?: string
  /** The matter's client account, when known. */
  clientId?: string | null
}

/** A lead the person tag can offer (read from the API once, `fetchLeads`). */
export interface WorkstreamTagLead {
  id: string
  lcid: string | null
  individualId: string
  displayName: string
  email: string | null
  phone: string | null
}

/** A staff user the client tag also offers (web patch 609; the WorkStream assignees, read once). */
export interface WorkstreamTagUser {
  id: string
  displayName: string
  staffCode: string | null
}

/** One line in the tag list. */
export interface WorkstreamTagCandidate {
  kind: WorkstreamTagKind
  /** Unique within the list. */
  key: string
  /** The chip's words ("077 Ann Example", "306.2 Deed", "L007 Ann Example", "Acme LLC"). */
  label: string
  /** The grey words after it in the list ("Client", "Lead", "Business · E0012"). */
  meta: string
  /** Where the chip leads. */
  target: KRCodeTarget
  /** The client contact picked, or a tagged matter's client (the first client tag sets where the entry is saved). */
  contact?: KRContactRecord
  /** The matter picked (sets the entry's matter when none is chosen). */
  matter?: WorkstreamTagMatter
  /** The lead picked (web patch 680: becomes the entry's lead when no client or lead is chosen). */
  lead?: Pick<WorkstreamTagLead, 'id' | 'lcid' | 'displayName'>
}

/** The words a tag kind is called by in the list and the prompts. */
export const WORKSTREAM_TAG_KIND_LABELS: Record<WorkstreamTagListKind, string> = {
  client: 'Clients and users',
  entity: 'Businesses',
  person: 'Leads and non-clients',
  matter: 'Matters',
  contact: 'Contacts',
}

/**
 * The composer's prompt (web patch 591, the requester): the person's own tag prefixes, then the slash commands.
 * "Type a note. Tags: @@ client, ## matter no., !! lead, $$ business, ++ any contact, +++ new contact. Commands: /pc /email /n /t /sub: /help"
 */
export function workstreamComposerPrompt(prefixes: WorkstreamTags): string {
  return `Type a note. Tags: ${prefixes.client} client or user, ${prefixes.matter} matter no., ${prefixes.person} lead, ${prefixes.entity} business${prefixes.contact ? `, ${prefixes.contact} any contact` : ''}${prefixes.newContact ? `, ${prefixes.newContact} new contact` : ''}. Commands: /pc /email /n /t /sub: /help`
}

/** The longest query a tag list follows; past it the words are ordinary text again. */
const MAX_QUERY = 40

/** The most words `++` follows: a name, not a sentence. */
const MAX_CONTACT_WORDS = 4

/** At most this many lines in the list. */
const MAX_CANDIDATES = 6

/**
 * Finds the tag being typed just before the caret: a prefix at the start of the text or after a space, followed by
 * at most 40 characters on the same line. The nearest prefix wins; with two prefixes at one place, the longer one.
 *
 * @param textBeforeCaret - The caret's text node up to the caret (a chip is its own node, so it is never searched).
 * @returns The trigger, or null when no tag is being typed.
 */
export function findWorkstreamTagTrigger(textBeforeCaret: string, prefixes: WorkstreamTags): WorkstreamTagTrigger | null {
  const own = (Object.entries(prefixes) as Array<[WorkstreamTagTrigger['kind'], string]>).filter(([, prefix]) => prefix)
  const ordered = own.sort((left, right) => right[1].length - left[1].length)
  const earliest = Math.max(0, textBeforeCaret.length - MAX_QUERY - 3)
  for (let start = textBeforeCaret.length - 1; start >= earliest; start -= 1) {
    if (start > 0 && !/\s/.test(textBeforeCaret[start - 1]!)) continue
    for (const [kind, prefix] of ordered) {
      if (!textBeforeCaret.startsWith(prefix, start)) continue
      const query = textBeforeCaret.slice(start + prefix.length)
      if (query.length > MAX_QUERY || /[\n\r]/.test(query) || /^\s/.test(query)) return null
      // The matter tag follows a number only (`077.1`); anything else is ordinary text again.
      if (kind === 'matter' && !/^[\d.]*$/.test(query)) return null
      if (kind === 'contact' && query.trim().split(/\s+/).length > MAX_CONTACT_WORDS) return null
      // New contact opens as its last symbol is typed; with more after it, it is ordinary text.
      if (kind === 'newContact' && query) return null
      return { kind, prefix, query, start }
    }
  }
  return null
}

/** One reading of the words after the caret: what to search for, and how many characters of the note it takes. */
export interface WorkstreamTagAhead {
  query: string
  length: number
}

/** A word: letters and digits, with an apostrophe or hyphen inside it ("O'Brien", "Mary-Jane"); punctuation ends it. */
const AHEAD_WORD = /^[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/u

/** The space between two words on one line (a note's spaces are often no-break spaces). */
const AHEAD_GAP = /^[ \t\u00a0]+/

/**
 * The tag rematch (web patch 687): the words after the caret that a tag typed straight before them searches for, longest
 * first ("Bob Smith", then "Bob"). Only while nothing is typed after the prefix and the next character is a letter or
 * digit; the words stop at punctuation, the end of the line, or the end of the caret's text (a chip or a link is a node
 * of its own, so nothing after one is taken). The matter tag takes one number (`077.1`). New contact has no list, so
 * none.
 *
 * @param trigger - The tag before the caret (`findWorkstreamTagTrigger`).
 * @param textAfterCaret - The caret's text node from the caret on.
 * @returns The readings to try in order; empty when the tag reads only what is typed after it.
 */
export function workstreamTagAhead(trigger: Pick<WorkstreamTagTrigger, 'kind' | 'query'> | null, textAfterCaret: string): WorkstreamTagAhead[] {
  if (!trigger || trigger.query || trigger.kind === 'newContact') return []
  if (!/^[\p{L}\p{N}]/u.test(textAfterCaret)) return []
  if (trigger.kind === 'matter') {
    const number = /^\d+(?:\.\d+)*/.exec(textAfterCaret)?.[0]
    // A word that only starts with digits ("3pm", "2nd") is not a matter number.
    if (!number || /^[\p{L}\p{N}]/u.test(textAfterCaret.slice(number.length))) return []
    return [{ query: number, length: number.length }]
  }
  const first = AHEAD_WORD.exec(textAfterCaret)?.[0]
  if (!first || first.length > MAX_QUERY) return []
  const one = { query: first, length: first.length }
  const rest = textAfterCaret.slice(first.length)
  const gap = AHEAD_GAP.exec(rest)?.[0]
  const second = gap ? AHEAD_WORD.exec(rest.slice(gap.length))?.[0] : undefined
  if (!gap || !second) return [one]
  const length = first.length + gap.length + second.length
  return length > MAX_QUERY ? [one] : [{ query: `${first} ${second}`, length }, one]
}

/**
 * New contact's shortcut: its tag alone (`+++`), or its extra symbols after a name (`++Ann Example+`; the whole tag when it
 * does not start with Any contact's). A symbol after a space does not count ("Ann & Bob").
 *
 * @returns The name (empty for the tag alone) and how many symbols to take out again, or null.
 */
export function newContactShortcut(trigger: Pick<WorkstreamTagTrigger, 'kind' | 'query'> | null, prefixes: Pick<WorkstreamTags, 'contact' | 'newContact'>): { name: string; extra: number } | null {
  if (trigger?.kind === 'newContact') return { name: '', extra: 0 }
  if (trigger?.kind !== 'contact' || !prefixes.newContact) return null
  const end = prefixes.newContact.startsWith(prefixes.contact) ? prefixes.newContact.slice(prefixes.contact.length) : prefixes.newContact
  const name = trigger.query.endsWith(end) ? trigger.query.slice(0, -end.length) : ''
  return name && !/\s$/.test(name) ? { name, extra: end.length } : null
}

/**
 * Scores a name against the query: the code exactly, the name exactly, the name's start, a word's start, anywhere; then,
 * for a query of several words (web patch 687, the tag rematch reads two), every word starting a word of the name in any
 * order ("goldie yates" finds "Yates, Goldie" and "Goldie Fay Yates"), else every word somewhere in the search text.
 */
export function scoreTagMatch(query: string, label: string, code: string | null, searchText: string): number {
  if (!query) return 1
  if (code && code.toLowerCase() === query) return 1200
  const name = label.toLowerCase()
  if (name === query) return 1000
  if (name.startsWith(query) || (code && code.toLowerCase().startsWith(query))) return 900
  if (name.split(/\s+/).some((word) => word.startsWith(query))) return 800
  if (searchText.includes(query)) return 600
  const words = query.split(/\s+/).filter(Boolean)
  if (words.length < 2) return 0
  const nameWords = name.split(/[^\p{L}\p{N}'’-]+/u).filter(Boolean)
  if (words.every((word) => nameWords.some((nameWord) => nameWord.startsWith(word)))) return 550
  return words.every((word) => searchText.includes(word)) ? 400 : 0
}

/**
 * The leads that fit a search, best first (web patch 680): the `Lead:` cue under the note and the Lead button's search.
 * A blank search lists the first ones in the order given (newest first, as `fetchLeads` reads them).
 *
 * @param query - What was typed (a name, an LCID, an email or a phone).
 * @param leads - The leads read for the tags.
 * @param limit - At most this many (5 for the cue, 8 for the button).
 */
export function rankTagLeads(query: string, leads: readonly WorkstreamTagLead[], limit = 5): WorkstreamTagLead[] {
  const words = query.trim().toLowerCase()
  if (!words) return leads.slice(0, limit)
  return leads
    .map((lead, index) => ({ lead, index, value: scoreTagMatch(words, lead.displayName, lead.lcid, [lead.displayName, lead.lcid, lead.email, lead.phone].filter(Boolean).join(' ').toLowerCase()) }))
    .filter((line) => line.value > 0)
    .sort((left, right) => right.value - left.value || left.index - right.index)
    .slice(0, limit)
    .map((line) => line.lead)
}

/** The best lines for a tag being typed, at most six. */
export function workstreamTagCandidates(
  trigger: { kind: WorkstreamTagKind; query: string },
  sources: { contacts: readonly KRContactRecord[]; matters: readonly WorkstreamTagMatter[]; leads: readonly WorkstreamTagLead[]; users?: readonly WorkstreamTagUser[]; clientId?: string | null },
): WorkstreamTagCandidate[] {
  const query = trigger.query.trim().toLowerCase()
  const scored: Array<{ candidate: WorkstreamTagCandidate; score: number }> = []
  const add = (candidate: WorkstreamTagCandidate, value: number) => { if (value > 0) scored.push({ candidate, score: value }) }

  if (trigger.kind === 'client') {
    // One line per client account (a joint client has two contacts).
    const seen = new Set<string>()
    for (const contact of sources.contacts) {
      if (!contact.isClient || !contact.clientId || seen.has(contact.clientId)) continue
      seen.add(contact.clientId)
      const name = contact.clientDisplayName?.trim() || contact.displayName
      add({
        kind: 'client',
        key: `client:${contact.clientId}`,
        label: [contact.clientNumber, name].filter(Boolean).join(' '),
        meta: 'Client',
        target: { kind: 'client', code: contact.clientNumber ?? contact.clientId },
        contact,
      }, scoreTagMatch(query, name, contact.clientNumber, contactSearchText(contact)))
    }
    // The same tag offers the firm's users (web patch 609, the requester, Dec 1, 2026: users will be tagged often).
    // A user chip opens Tasks; it never sets the entry's client.
    for (const user of sources.users ?? []) {
      add({
        kind: 'client',
        key: `user:${user.id}`,
        label: user.displayName,
        meta: user.staffCode ? `User · ${user.staffCode}` : 'User',
        target: { kind: 'user', code: user.id },
      }, scoreTagMatch(query, user.displayName, user.staffCode, `${user.displayName} ${user.staffCode ?? ''}`.toLowerCase()))
    }
  } else if (trigger.kind === 'entity') {
    for (const contact of sources.contacts) {
      if (contact.kind !== 'entity') continue
      const code = contact.ecid ?? null
      add({
        kind: 'entity',
        key: `entity:${contact.id}`,
        label: contact.displayName,
        meta: ['Business', contact.isClient && contact.clientNumber ? `Client ${contact.clientNumber}` : code].filter(Boolean).join(' · '),
        target: { kind: 'contact', code: code ?? contact.id },
      }, scoreTagMatch(query, contact.displayName, code, `${contactSearchText(contact)} ${code ?? ''}`.toLowerCase()))
    }
  } else if (trigger.kind === 'person') {
    const leadByPerson = new Map(sources.leads.map((lead) => [lead.individualId, lead]))
    const listed = new Set<string>()
    for (const contact of sources.contacts) {
      if (contact.kind !== 'individual' || contact.isClient) continue
      const lead = leadByPerson.get(contact.id)
      if (lead) listed.add(lead.id)
      const code = lead?.lcid ?? contact.icid ?? null
      add({
        kind: 'person',
        key: `person:${contact.id}`,
        label: [lead?.lcid, contact.displayName].filter(Boolean).join(' '),
        meta: lead ? 'Lead' : ['Contact', contact.icid].filter(Boolean).join(' · '),
        target: lead?.lcid ? { kind: 'lead', code: lead.lcid } : { kind: 'contact', code: contact.icid ?? contact.id },
        ...(lead ? { lead: { id: lead.id, lcid: lead.lcid, displayName: contact.displayName } } : {}),
      }, scoreTagMatch(query, contact.displayName, code, `${contactSearchText(contact)} ${code ?? ''}`.toLowerCase()))
    }
    // Leads whose person the browser's contact list does not hold.
    for (const lead of sources.leads) {
      if (listed.has(lead.id)) continue
      add({
        kind: 'person',
        key: `lead:${lead.id}`,
        label: [lead.lcid, lead.displayName].filter(Boolean).join(' '),
        meta: 'Lead',
        target: { kind: 'lead', code: lead.lcid ?? lead.id },
        lead: { id: lead.id, lcid: lead.lcid, displayName: lead.displayName },
      }, scoreTagMatch(query, lead.displayName, lead.lcid, [lead.displayName, lead.lcid, lead.email, lead.phone].filter(Boolean).join(' ').toLowerCase()))
    }
  } else {
    // Every matter the browser knows: the chosen client's list first (it has the titles the screen uses), then each
    // client contact's related matters. The client is the number before the dot.
    const clientsByNumber = new Map<string, KRContactRecord>()
    for (const contact of sources.contacts) {
      if (contact.isClient && contact.clientId && contact.clientNumber && !clientsByNumber.has(contact.clientNumber)) clientsByNumber.set(contact.clientNumber, contact)
    }
    const matters = new Map<string, WorkstreamTagMatter>()
    for (const matter of sources.matters) matters.set(matter.id, { ...matter, clientId: matter.clientId ?? sources.clientId ?? null })
    for (const contact of sources.contacts) {
      for (const related of contact.relatedMatters ?? []) {
        if (matters.has(related.id) || !related.matterNumber) continue
        const client = clientsByNumber.get(related.matterNumber.split('.')[0] ?? '')
        matters.set(related.id, { id: related.id, number: related.matterNumber, label: related.title, clientId: client?.clientId ?? null })
      }
    }
    for (const matter of matters.values()) {
      const number = matter.number.toLowerCase()
      const value = !query ? 1 : number === query ? 1200 : number.startsWith(query) ? 900 : number.includes(query) ? 500 : 0
      const client = clientsByNumber.get(matter.number.split('.')[0] ?? '')
      add({
        kind: 'matter',
        key: `matter:${matter.id}`,
        label: matter.number,
        meta: [matter.label, client ? client.clientDisplayName?.trim() || client.displayName : null].filter(Boolean).join(' · ') || 'Matter',
        target: { kind: 'matter', code: matter.id, clientId: matter.clientId ?? null },
        matter,
        contact: client,
      }, value && matter.clientId && matter.clientId === sources.clientId ? value + 100 : value) // the chosen client's first
    }
  }

  return scored
    .sort((left, right) => right.score - left.score || left.candidate.label.localeCompare(right.candidate.label))
    .slice(0, MAX_CANDIDATES)
    .map((entry) => entry.candidate)
}

/** "Open Client 090 Best In Class": a client's part of a tip, as the context line's client link reads (web patch 597). */
function openClientWords(client: KRContactRecord): string {
  return ['Open Client', client.clientNumber, client.clientDisplayName?.trim() || client.displayName].filter(Boolean).join(' ')
}

/** A matter's tip: its client first, then the matter and its title (web patch 597). */
function matterTitleWords(client: KRContactRecord | undefined, number: string, title: string | undefined): string {
  return [client ? openClientWords(client) : 'Open', `Matter ${number}`, title?.trim()].filter(Boolean).join(' · ')
}

/**
 * The chip's tip: what a click opens, by name (web patches 596 and 597, the requester: the link should read "Open
 * Client 090 Best In Class", as the context line's client link does). A client tag: "Open Client 090 Best In Class". A
 * matter tag: "Open Client 090 Best In Class · Matter 090.0 · Client General Matters". A lead or business keeps
 * "Open contact Acme LLC" (its label carries the name). A lead (web patch 680): "Lead L007 Ann Example: open lead".
 */
export function workstreamTagTitle(candidate: WorkstreamTagCandidate): string {
  if (candidate.kind === 'client' && candidate.contact) return openClientWords(candidate.contact)
  if (candidate.target.kind === 'lead') return `Lead ${candidate.label}: open lead`
  if (candidate.kind === 'matter') return matterTitleWords(candidate.contact, candidate.label, candidate.matter?.label)
  if (candidate.target.kind === 'user') return `Open ${candidate.label}`
  const words: Record<KRCodeKind, string> = { client: 'client', contact: 'contact', lead: 'lead', matter: 'matter', task: 'task', workstream: 'WorkStream entry', user: 'user', any: 'ID' }
  return `Open ${words[candidate.target.kind]} ${candidate.label}`
}

/**
 * The tip for a chip already in a saved note, worked out again from the contact list (web patch 597): a chip saved
 * before patch 596 carries only "Open matter 090.0". Clients and matters are found by their codes (a matter among the
 * client contacts' `relatedMatters`); null when the list does not know the record, and the stored tip stays.
 */
export function workstreamTagTitleFor(target: { kind: string; code: string; clientId?: string | null }, contacts: readonly KRContactRecord[]): string | null {
  if (target.kind === 'client') {
    const client = contacts.find((contact) => contact.isClient && (contact.clientId === target.code || contact.clientNumber === target.code))
    return client ? openClientWords(client) : null
  }
  if (target.kind !== 'matter') return null
  for (const contact of contacts) {
    const matter = contact.relatedMatters?.find((related) => related.id === target.code)
    if (!matter) continue
    const client = contacts.find((candidate) => candidate.isClient && candidate.clientId === (target.clientId || contact.clientId)) ?? (contact.isClient ? contact : undefined)
    return matterTitleWords(client, matter.matterNumber, matter.title)
  }
  return null
}

/** Escapes text for an HTML attribute value. */
function attributeText(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

/**
 * Gives every client and matter chip in a saved note's (cleaned) HTML its descriptive tip (web patch 597), so notes
 * saved before patch 596 read "Open Client 090 Best In Class · Matter 090.0 · ..." too. Only the `title` of a chip's
 * opening tag changes; a chip the contact list does not know keeps its stored tip. A lead chip saved before web patch
 * 680 gets the lead tip's newer wording from its stored tip (the title is already escaped, so it is kept as it is).
 */
export function retitleWorkstreamTagChips(html: string, contacts: readonly KRContactRecord[]): string {
  if (!contacts.length || !html.includes('data-ws-tag')) return html
  return html.replace(/<span\b[^>]*\bdata-ws-tag="[^"]*"[^>]*>/g, (tag) => {
    const read = (name: string) => new RegExp(`\\b${name}="([^"]*)"`).exec(tag)?.[1] ?? null
    const kind = read('data-ws-tag')
    const code = read('data-ws-code')
    if (!kind || !code) return tag
    // A lead chip saved before web patch 680 reads "Open lead L111 Name"; it now reads "Lead L111 Name: open lead".
    const oldLeadTip = kind === 'lead' ? /^Open lead (.+)$/.exec(read('title') ?? '')?.[1] : undefined
    if (oldLeadTip) return tag.replace(/\stitle="[^"]*"/, ` title="Lead ${oldLeadTip}: open lead"`)
    const title = workstreamTagTitleFor({ kind, code, clientId: read('data-ws-client') }, contacts)
    if (!title) return tag
    const titled = ` title="${attributeText(title)}"`
    return /\btitle="[^"]*"/.test(tag) ? tag.replace(/\stitle="[^"]*"/, titled) : tag.replace(/>$/, `${titled}>`)
  })
}

/** The codes in escaped words, as chips. */
function codeChips(words: string): string {
  return codeTextParts(words)
    .map((part) => (typeof part === 'string' ? part : `<span data-ws-tag="${part.target.kind}" data-ws-code="${part.target.code}" role="link" tabindex="0" title="${codeLinkTitle(part.target)}">${part.label}</span>`))
    .join('')
}

/**
 * Makes the task and WorkStream codes written in a note's (cleaned) HTML into links while it is drawn (web patch 625):
 * `Task #ABC1234` and `WS #XYZ7890` (`codeTextParts`) become chips like the tags. The saved note does not change. Words
 * inside a link or a tag chip are left alone. A web address written as plain words is a link too (web patch 638).
 */
export function linkCodesInNoteHtml(html: string): string {
  if (!html.includes('#') && !/https?:|www\./i.test(html)) return html
  let insideLink = 0
  const spans: boolean[] = []
  return html.replace(/<[^>]*>|[^<]+/g, (piece) => {
    if (!piece.startsWith('<')) {
      if (insideLink || spans.includes(true)) return piece
      // An escaped quote, bracket or space ends an address.
      return piece
        .split(/(&(?:quot|lt|gt|nbsp|#39);)/)
        .flatMap((words) => noteTextParts(words))
        .map((part) => (part.href ? `<a href="${part.href.replace(/"/g, '%22')}" target="_blank" rel="noopener noreferrer">${part.text}</a>` : codeChips(part.text)))
        .join('')
    }
    if (/^<a\b/i.test(piece)) insideLink += 1
    else if (/^<\/a\b/i.test(piece)) insideLink = Math.max(0, insideLink - 1)
    else if (/^<span\b/i.test(piece)) spans.push(piece.includes('data-ws-tag'))
    else if (/^<\/span\b/i.test(piece)) spans.pop()
    return piece
  })
}

/** The attributes of a chip in the saved note (see the file comment). */
export function workstreamTagChipAttributes(candidate: WorkstreamTagCandidate): Record<string, string> {
  return {
    'data-ws-tag': candidate.target.kind,
    'data-ws-code': candidate.target.code,
    ...(candidate.target.clientId ? { 'data-ws-client': candidate.target.clientId } : {}),
    role: 'link',
    tabindex: '0',
    title: workstreamTagTitle(candidate),
  }
}

const TAG_KINDS: readonly KRCodeKind[] = ['client', 'contact', 'lead', 'matter', 'user', 'task', 'workstream']

/** The code a chip in a saved note leads to, or null for anything else. */
export function workstreamTagTarget(element: Element | null): KRCodeTarget | null {
  const chip = element?.closest('[data-ws-tag]')
  if (!chip) return null
  const kind = chip.getAttribute('data-ws-tag') as KRCodeKind | null
  const code = chip.getAttribute('data-ws-code')?.trim()
  if (!kind || !TAG_KINDS.includes(kind) || !code) return null
  return { kind, code, clientId: chip.getAttribute('data-ws-client') }
}

/**
 * Follows a chip in a drawn note: a click, or Enter or Space on a focused chip. Pass the note's `onClick` and
 * `onKeyDown` events; anything else is left alone. The event stops here, so the row underneath does not also open.
 *
 * @param follow - What pressing it does; the record panel unless the screen says otherwise (`useFollowNoteTag`).
 * @returns True when a chip was followed.
 */
export function followWorkstreamTag(event: { target: EventTarget | null; type: string; key?: string; preventDefault: () => void; stopPropagation: () => void }, follow: (target: KRCodeTarget, chip: Element) => void = (target) => void openKRCode(target)): boolean {
  if (event.type === 'keydown' && event.key !== 'Enter' && event.key !== ' ') return false
  // Read as an element only when it is one (a text node or the window has no `closest`).
  const node = event.target as Element | null
  const target = workstreamTagTarget(typeof node?.closest === 'function' ? node : null)
  if (!target) return false
  event.preventDefault()
  event.stopPropagation()
  follow(target, node!)
  return true
}

/**
 * The chip's look in a drawn note, by its attribute: a small boxed link in the Communication accent. Added to the
 * class of the element that holds the note's HTML (the thread, the entry dialog, the editor).
 *
 * Web patch 680 (Leads stage C, the requester, Dec 7, 2026): a lead's chip (`data-ws-tag="lead"`) and a non-client
 * contact's (`data-ws-tag="contact"`) have colors of their own (`--kr-theme-workstream-tag-lead-*`, `-tag-contact-*`,
 * personal WorkStream Colors). Their selectors name the attribute twice, so they win over the plain chip's whatever
 * order the classes are written in.
 */
export const WORKSTREAM_TAG_CHIP_STYLES = '[&_[data-ws-tag]]:px-[3px] [&_[data-ws-tag]]:cursor-pointer [&_[data-ws-tag]]:rounded-[3px] [&_[data-ws-tag]]:border [&_[data-ws-tag]]:border-(--kr-theme-communication-accent-strong) [&_[data-ws-tag]]:bg-[color-mix(in_srgb,var(--kr-theme-communication-accent-strong)_14%,transparent)] [&_[data-ws-tag]]:font-semibold [&_[data-ws-tag]]:text-(color:--kr-theme-communication-accent) [&_[data-ws-tag]]:whitespace-nowrap [&_[data-ws-tag]:hover]:underline'
  + ' [&_[data-ws-tag][data-ws-tag=lead]]:border-(--kr-theme-workstream-tag-lead-line) [&_[data-ws-tag][data-ws-tag=lead]]:bg-[color-mix(in_srgb,var(--kr-theme-workstream-tag-lead-line)_16%,transparent)] [&_[data-ws-tag][data-ws-tag=lead]]:text-(color:--kr-theme-workstream-tag-lead-text)'
  + ' [&_[data-ws-tag][data-ws-tag=contact]]:border-(--kr-theme-workstream-tag-contact-line) [&_[data-ws-tag][data-ws-tag=contact]]:bg-[color-mix(in_srgb,var(--kr-theme-workstream-tag-contact-line)_14%,transparent)] [&_[data-ws-tag][data-ws-tag=contact]]:text-(color:--kr-theme-workstream-tag-contact-text)'

/** The same chips on a page or a card in the theme's own colors (the task description, web patch 638). */
export const WORKSTREAM_TAG_CHIP_PAGE_STYLES = '[&_[data-ws-tag]]:px-[3px] [&_[data-ws-tag]]:cursor-pointer [&_[data-ws-tag]]:rounded-[3px] [&_[data-ws-tag]]:border [&_[data-ws-tag]]:border-(--kr-theme-accent) [&_[data-ws-tag]]:bg-[color-mix(in_srgb,var(--kr-theme-accent)_14%,transparent)] [&_[data-ws-tag]]:font-semibold [&_[data-ws-tag]]:text-(color:--kr-theme-accent) [&_[data-ws-tag]]:whitespace-nowrap [&_[data-ws-tag]:hover]:underline'
  // A lead and a non-client contact (web patch 680): their line color, darkened toward the page's text so it reads on a light card.
  + ' [&_[data-ws-tag][data-ws-tag=lead]]:border-(--kr-theme-workstream-tag-lead-line) [&_[data-ws-tag][data-ws-tag=lead]]:bg-[color-mix(in_srgb,var(--kr-theme-workstream-tag-lead-line)_16%,transparent)] [&_[data-ws-tag][data-ws-tag=lead]]:text-[color-mix(in_srgb,var(--kr-theme-workstream-tag-lead-line)_45%,var(--kr-theme-text))]'
  + ' [&_[data-ws-tag][data-ws-tag=contact]]:border-(--kr-theme-workstream-tag-contact-line) [&_[data-ws-tag][data-ws-tag=contact]]:bg-[color-mix(in_srgb,var(--kr-theme-workstream-tag-contact-line)_16%,transparent)] [&_[data-ws-tag][data-ws-tag=contact]]:text-[color-mix(in_srgb,var(--kr-theme-workstream-tag-contact-line)_45%,var(--kr-theme-text))]'
