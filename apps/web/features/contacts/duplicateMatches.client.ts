'use client'
// file: apps/web/features/contacts/duplicateMatches.client.ts
/**
 * A new contact the API refused because it may already be in KR Homebase (409 `CONTACT_POSSIBLE_DUPLICATE`, web patch
 * 635): reads who the matches are, so the person sees them. Shared by New contact, Add contact and Create Lead.
 */

import { CONTACT_POSSIBLE_DUPLICATE, ContactDuplicateDetails } from '@krhomebase/contracts'
import { LeadsApiError } from '@/features/leads/api.client'
import { ContactApiError, fetchContactDetail } from './contactEdits.client'
import type { PossibleDuplicate } from './newContactForm'
import type { KRContactRecord } from './types'

/** Never keeps the numbers a full record carries. */
export function withoutPrivateNumbers(contact: KRContactRecord): KRContactRecord {
  return { ...contact, ssn: null, dob: null }
}

/**
 * The matches behind a refusal.
 *
 * @param failure - What the create call threw.
 * @param contacts - The browser's contact list; a match it does not hold is read from the API.
 * @returns The matches (empty when none could be read), or null when the failure is something else.
 */
export async function refusedDuplicates(failure: unknown, contacts: readonly KRContactRecord[]): Promise<PossibleDuplicate[] | null> {
  const refused = failure instanceof ContactApiError || failure instanceof LeadsApiError ? failure : null
  if (refused?.code !== CONTACT_POSSIBLE_DUPLICATE) return null
  const parsed = ContactDuplicateDetails.safeParse(refused.details)
  if (!parsed.success) return []
  const matches = await Promise.all(
    parsed.data.matches.slice(0, 5).map(async ({ contactId, reasons }): Promise<PossibleDuplicate | null> => {
      const known = contacts.find((contact) => contact.id === contactId)
      if (known) return { contact: known, reasons }
      return fetchContactDetail(contactId).then((contact) => ({ contact: withoutPrivateNumbers(contact), reasons })).catch(() => null)
    }),
  )
  return matches.filter((match): match is PossibleDuplicate => match !== null)
}

/** The browser's matches, then the ones only the API knew. */
export function joinDuplicates(exact: readonly PossibleDuplicate[], fromApi: readonly PossibleDuplicate[]): PossibleDuplicate[] {
  const listed = new Set(exact.map((match) => match.contact.id))
  return [...exact, ...fromApi.filter((match) => !listed.has(match.contact.id))].slice(0, 50)
}

/** The sentence under the form after a refusal. */
export function refusedDuplicateWords(shown: number): string {
  return shown ? 'Not created: this may already be in KR Homebase. Use one of the matches, or press Create again.' : 'Not created: the same contact may already exist. Refresh the contacts and try again.'
}
