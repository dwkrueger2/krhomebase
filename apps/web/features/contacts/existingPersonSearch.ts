// file: apps/web/features/contacts/existingPersonSearch.ts
/**
 * The contact editor's Lead mode search for a person already saved (web patch 679; the requester, Dec 7, 2026: "the
 * contact-create-editor does not allow to pick Lead from existing contact"). Pure: it reads the browser's contact list
 * only, never the API.
 *
 * A person matches when every word typed is found in their name, or the words are their email, their ICID or their
 * client number, or the digits typed (four or more) are in their phone. Clients are included: a client may be a lead.
 * Businesses are left out, because a lead belongs to a person. Past contacts marked inactive are left out.
 */

import type { KRContactRecord } from './types'

/** Results shown at most. */
export const EXISTING_PERSON_LIMIT = 6

/** Lower case, accents and extra spaces removed, for comparing names. */
function plain(text: string | null | undefined): string {
  return (text ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * People whose name, email, ICID, client number or phone match what was typed, best first: a name that starts with the
 * words, then the rest by name.
 *
 * @param contacts - The data store's contacts.
 * @param query - What the person typed (two characters at least).
 * @param limit - Results at most (six).
 * @returns The matching individual contacts.
 */
export function findExistingPeople(contacts: readonly KRContactRecord[], query: string, limit = EXISTING_PERSON_LIMIT): KRContactRecord[] {
  const typed = plain(query)
  if (typed.length < 2) return []
  const words = typed.split(' ')
  const digits = query.replace(/\D/g, '')
  const matches: { contact: KRContactRecord; starts: boolean }[] = []
  for (const contact of contacts) {
    if (contact.kind !== 'individual' || contact.clientStatus === 'inactive') continue
    const name = plain(contact.displayName)
    const byName = words.every((word) => name.includes(word))
    const byCode = typed === plain(contact.email) || typed === plain(contact.icid) || typed === plain(contact.clientNumber)
    const byPhone = digits.length >= 4 && digits.length === query.replace(/[\s()+.-]/g, '').length && (contact.phone ?? '').replace(/\D/g, '').includes(digits)
    if (byName || byCode || byPhone) matches.push({ contact, starts: name.startsWith(words[0] ?? '') })
  }
  return matches
    .sort((left, right) => Number(right.starts) - Number(left.starts) || left.contact.displayName.localeCompare(right.contact.displayName, undefined, { sensitivity: 'base' }))
    .slice(0, limit)
    .map((match) => match.contact)
}
