// file: apps/web/features/users/userContactMatches.ts
/**
 * The contacts Add user asks about (docs/17 stage 6, the requester, Dec 6, 2026: "show the matches and let the person
 * choose"). A staff member is often a contact already (a lead, a client's relative, someone added by hand); Add user
 * made a second person for them. Before "Create User?", the contacts that may be the same person are shown with the
 * cards of the "Create contact ...?" question, and the super admin uses one or makes a new contact.
 *
 * Only people are asked about, and only those without an account: a contact that is a user already
 * (`linkedUserId`) cannot be used again (the API refuses it, 409 `USER_PERSON_ALREADY_USER`). The check is the one
 * every create path uses (`findDuplicatesOf`, then `quickBoxQuestion`: the same email or phone first, then a similar
 * name, at most four). Reads the browser's contact list only; it never calls the API.
 */

import { buildContactFuzzyIndexes } from '@/features/contacts/contactSearchIndex'
import { findDuplicatesOf } from '@/features/contacts/newContactForm'
import { quickBoxQuestion } from '@/features/contacts/newContactDraft'
import type { DuplicateWarning } from '@/features/contacts/personDuplicates'
import type { KRContactRecord } from '@/features/contacts/types'

/** What Add user has typed that the check reads. */
export interface UserContactSearch {
  firstName: string
  lastName: string
  email: string
  phone: string
}

/**
 * The contacts that may be the person being added, as the cards of the duplicate question.
 *
 * @param form - The names, email and phone typed in Add user.
 * @param contacts - The browser's contact list.
 * @returns Up to four warnings, the same email or phone first; empty when none.
 */
export function userContactMatches(form: UserContactSearch, contacts: readonly KRContactRecord[]): DuplicateWarning[] {
  const people = contacts.filter((contact) => contact.kind === 'individual' && !contact.linkedUserId)
  if (!people.length) return []
  const found = findDuplicatesOf(
    { kind: 'individual', firstName: form.firstName.trim(), middleName: '', lastName: form.lastName.trim(), legalName: '', email: form.email.trim(), phone: form.phone.trim() },
    people,
    buildContactFuzzyIndexes(people),
  )
  return quickBoxQuestion(found.exact, found.similar).warnings
}
