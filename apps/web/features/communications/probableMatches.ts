// file: apps/web/features/communications/probableMatches.ts
/**
 * Matching a probable chip to a record, in the browser only (web patch 687; voice notes stage V3b,
 * `docs/20_Voice_Notes_Plan.md`, decision 4). The AI only names what looks like a record; the contact list never goes to
 * it. Every list is searched whatever kind the AI said, and the name is tried with each spelling the AI offered:
 *
 * - **Contacts** (clients, people, businesses; a lead's person as the lead) through `lib/fuzzy-match`
 *   (`findContactMatches`), with **the thresholds New contact's duplicate check already uses** (`MATCH_OPTIONS`: sure at
 *   0.9, possible at 0.55; the requester, Dec 8, 2026, question 6: "What ever we have been using works well"). The
 *   matcher's own decision says whether a match is sure (`AUTO`), possible (`REVIEW`) or none (blocked or too low).
 * - **Leads** whose person the contact list does not hold, and **staff users**: the same name, letter for letter (case
 *   aside), is sure; every word of the name starting a word of theirs is possible.
 * - **Matters:** the same number is sure.
 *
 * A record of the entry's own client (the account, or a person listed as its related contact) is marked and comes first
 * among equal scores. **Approve auto chips** offers a name only when its best match is sure and no other match for that
 * name is sure too (`autoChipOffers`). Pure functions; tested in `probableMatches.test.ts`.
 */

import { buildContactFuzzyIndexes, findContactMatches, type ContactFuzzyIndexes } from '@/features/contacts/contactSearchIndex'
import type { KRContactRecord } from '@/features/contacts/types'
import type { ProbableName } from './probableChips'
import { contactTagCandidate } from './workstreamContactTag'
import { entryContextPhone } from './workstreamEntryContext'
import type { WorkstreamTagCandidate, WorkstreamTagLead, WorkstreamTagMatter, WorkstreamTagUser } from './workstreamTags'

/** The thresholds of New contact's duplicate check (`newContactForm.ts`, `findPossibleDuplicates`). */
export const MATCH_OPTIONS = { autoThreshold: 0.9, reviewThreshold: 0.55, maxCandidates: 5 } as const

/** How sure a match is: the fuzzy matcher's own words. */
export type ProbableMatchDecision = 'AUTO' | 'REVIEW'

/** One record a probable chip may be. */
export interface ProbableMatch {
  /** The chip it becomes when used. */
  candidate: WorkstreamTagCandidate
  /** 0 to 100. */
  score: number
  decision: ProbableMatchDecision
  /** What makes it that record: "Client 307 · bob@example.com · (555) 010-0123 · Dallas". */
  context: string
  /** A record of the entry's own client. */
  related: boolean
}

/** What the matcher searches (the lists the browser already holds). */
export interface ProbableSources {
  contacts: readonly KRContactRecord[]
  /** Built once per contact-list version by the caller; built here when left out. */
  indexes?: ContactFuzzyIndexes
  leads: readonly WorkstreamTagLead[]
  users?: readonly WorkstreamTagUser[]
  matters?: readonly WorkstreamTagMatter[]
  /** The entry's client account. */
  clientId?: string | null
}

/** Words for comparing names: lower case, single spaces, no punctuation. */
function words(text: string): string {
  return text.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim()
}

/** A plain name compared with a record's name: 100 the same, 60 when every word starts one of theirs, else 0. */
function plainNameScore(name: string, theirs: string): { score: number; decision: ProbableMatchDecision } | null {
  const mine = words(name)
  const other = words(theirs)
  if (!mine || !other) return null
  if (mine === other) return { score: 100, decision: 'AUTO' }
  const otherWords = other.split(' ')
  return mine.split(' ').every((word) => otherWords.some((their) => their.startsWith(word))) ? { score: 60, decision: 'REVIEW' } : null
}

/** "Client 307 · bob@example.com · (555) 010-0123 · Dallas", and "Related to Client 307" for the entry's client's person. */
export function contactContext(contact: KRContactRecord, related: { clientNumber: string | null } | null): string {
  const kind = contact.isClient && contact.clientNumber ? `Client ${contact.clientNumber}` : contact.kind === 'entity' ? ['Business', contact.ecid].filter(Boolean).join(' ') : ['Non-client', contact.icid].filter(Boolean).join(' ')
  const parts = [kind, contact.email, contact.phone ? entryContextPhone(contact.phone) : null, contact.city || null]
  if (related && !(contact.isClient && contact.clientNumber === related.clientNumber)) parts.push(related.clientNumber ? `Related to Client ${related.clientNumber}` : 'Related to this client')
  return parts.filter(Boolean).join(' · ')
}

/**
 * The records a probable chip may be, best first: sure before possible, then the higher score, then the entry's own
 * client's.
 *
 * @param name - The probable chip (its words and the AI's other spellings).
 * @param sources - The lists to search.
 * @param limit - At most this many (3 in Entry Context).
 */
export function probableMatches(name: Pick<ProbableName, 'text' | 'variants' | 'kind'>, sources: ProbableSources, limit = 3): ProbableMatch[] {
  const spellings = [name.text, ...name.variants].map((spelling) => spelling.trim()).filter(Boolean)
  if (!spellings.length) return []
  const found = new Map<string, ProbableMatch>()
  const keep = (match: ProbableMatch) => {
    const earlier = found.get(match.candidate.key)
    if (!earlier || match.score > earlier.score || (match.decision === 'AUTO' && earlier.decision !== 'AUTO')) found.set(match.candidate.key, match)
  }

  // The entry's client: its account, and the people listed as its related contacts.
  const client = sources.clientId ? sources.contacts.find((contact) => contact.clientId === sources.clientId && contact.isClient) ?? null : null
  const clientNumber = client?.clientNumber ?? null
  const relatedIds = new Set<string>()
  for (const contact of sources.contacts) {
    if (sources.clientId && contact.clientId === sources.clientId) for (const person of contact.relatedContacts ?? []) relatedIds.add(person.id)
  }
  const isRelated = (contact: KRContactRecord) => !!sources.clientId && (contact.clientId === sources.clientId || relatedIds.has(contact.id))

  // Matters: the number, exactly.
  if (name.kind === 'matter' || /^\d+(?:\.\d+)?$/.test(name.text.trim())) {
    for (const matter of sources.matters ?? []) {
      if (!spellings.includes(matter.number)) continue
      keep({
        candidate: { kind: 'matter', key: `matter:${matter.id}`, label: matter.number, meta: matter.label ?? 'Matter', target: { kind: 'matter', code: matter.id, clientId: matter.clientId ?? null }, matter },
        score: 100,
        decision: 'AUTO',
        context: ['Matter', matter.number, matter.label].filter(Boolean).join(' · '),
        related: !!sources.clientId && matter.clientId === sources.clientId,
      })
    }
  }

  // Contacts, through the fuzzy matcher.
  if (sources.contacts.length) {
    const indexes = sources.indexes ?? buildContactFuzzyIndexes(sources.contacts)
    const leadByPerson = new Map(sources.leads.map((lead) => [lead.individualId, lead]))
    for (const spelling of spellings) {
      for (const match of findContactMatches(spelling, sources.contacts, indexes, MATCH_OPTIONS)) {
        if (match.result.decision === 'NO_MATCH') continue
        const related = isRelated(match.contact)
        keep({
          candidate: contactTagCandidate(match.contact, leadByPerson),
          score: Math.round(match.score * 100),
          decision: match.result.decision,
          context: contactContext(match.contact, related ? { clientNumber } : null),
          related,
        })
      }
    }
  }

  // Leads the contact list does not hold, and staff users: the name itself.
  const listed = new Set(sources.contacts.map((contact) => contact.id))
  for (const lead of sources.leads) {
    if (listed.has(lead.individualId)) continue
    const best = spellings.map((spelling) => plainNameScore(spelling, lead.displayName)).filter((score) => score !== null).sort((left, right) => right.score - left.score)[0]
    if (!best) continue
    keep({
      candidate: { kind: 'person', key: `lead:${lead.id}`, label: [lead.lcid, lead.displayName].filter(Boolean).join(' '), meta: 'Lead', target: { kind: 'lead', code: lead.lcid ?? lead.id }, lead: { id: lead.id, lcid: lead.lcid, displayName: lead.displayName } },
      ...best,
      context: ['Lead', lead.lcid, lead.email, lead.phone ? entryContextPhone(lead.phone) : null].filter(Boolean).join(' · '),
      related: false,
    })
  }
  for (const user of sources.users ?? []) {
    const best = spellings.map((spelling) => plainNameScore(spelling, user.displayName)).filter((score) => score !== null).sort((left, right) => right.score - left.score)[0]
    if (!best) continue
    keep({
      candidate: { kind: 'client', key: `user:${user.id}`, label: user.displayName, meta: user.staffCode ? `User · ${user.staffCode}` : 'User', target: { kind: 'user', code: user.id } },
      ...best,
      context: ['Staff', user.staffCode].filter(Boolean).join(' · '),
      related: false,
    })
  }

  return [...found.values()]
    .sort((left, right) => Number(right.decision === 'AUTO') - Number(left.decision === 'AUTO') || right.score - left.score || Number(right.related) - Number(left.related) || left.candidate.label.localeCompare(right.candidate.label))
    .slice(0, limit)
}

/** A probable chip offered in Approve auto chips, with the one record it surely is. */
export interface AutoChipOffer {
  name: ProbableName
  match: ProbableMatch
}

/**
 * The probable chips Approve auto chips offers (answer B): the best match is sure (`AUTO`) and no other match for the
 * same name is sure too (two sure matches are a choice for the person, in Entry Context).
 */
export function autoChipOffers(names: readonly ProbableName[], sources: ProbableSources): AutoChipOffer[] {
  const indexes = sources.indexes ?? (sources.contacts.length ? buildContactFuzzyIndexes(sources.contacts) : undefined)
  return names.flatMap((name) => {
    const matches = probableMatches(name, { ...sources, indexes }, 3)
    const sure = matches.filter((match) => match.decision === 'AUTO')
    return sure.length === 1 ? [{ name, match: sure[0]! }] : []
  })
}
