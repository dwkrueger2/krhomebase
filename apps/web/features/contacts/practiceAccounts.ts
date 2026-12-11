// file: apps/web/features/contacts/practiceAccounts.ts
/**
 * Whose practice account is whose, read from the browser's contact list (web patch 699; API patch 133; plan
 * `docs/19_Practice_Accounts_Plan.md` section 8; the requester, Dec 10, 2026: where does an employee see "their related
 * practice client that's been assigned to them?"). A practice account's contact carries `clientPracticeOwnerUserId`,
 * and a staff member's contact carries `linkedUserId`, so both directions are found without another call.
 *
 *   practiceAccountOf(person, contacts)   a staff member's own practice account, or null
 *   practiceOwnerOf(account, contacts)    the staff member a practice account belongs to, or null
 *
 * Pure: no React, no API.
 */

import type { KRContactRecord } from './types'

/** A practice account as the card shows it: the client account, its number and its name. */
export interface PracticeAccountLink {
  clientId: string
  clientNumber: string
  displayName: string
}

/** The staff member a practice account belongs to: their contact and name. */
export interface PracticeOwnerLink {
  contactId: string
  displayName: string
}

type ContactFields = Pick<KRContactRecord, 'id' | 'kind' | 'displayName' | 'clientId' | 'clientNumber' | 'clientDisplayName' | 'clientIsPractice' | 'clientPracticeOwnerUserId' | 'linkedUserId' | 'isClient'>

/**
 * A staff member's own practice account: the contact whose client account is a practice account owned by the
 * person's user. Null for a contact that is not a user, or a user without one.
 */
export function practiceAccountOf(person: Pick<ContactFields, 'kind' | 'linkedUserId'>, contacts: readonly ContactFields[]): PracticeAccountLink | null {
  const userId = person.kind === 'individual' ? (person.linkedUserId ?? null) : null
  if (!userId) return null
  const account = contacts.find((row) => row.clientIsPractice && row.clientPracticeOwnerUserId === userId && row.clientId)
  if (!account?.clientId) return null
  return { clientId: account.clientId, clientNumber: account.clientNumber ?? '', displayName: account.clientDisplayName || account.displayName }
}

/** The staff member a practice account belongs to, found by their user. Null when it is not one, or nobody owns it. */
export function practiceOwnerOf(account: Pick<ContactFields, 'isClient' | 'clientIsPractice' | 'clientPracticeOwnerUserId'>, contacts: readonly ContactFields[]): PracticeOwnerLink | null {
  const userId = account.isClient && account.clientIsPractice ? (account.clientPracticeOwnerUserId ?? null) : null
  if (!userId) return null
  const owner = contacts.find((row) => row.kind === 'individual' && row.linkedUserId === userId)
  return owner ? { contactId: owner.id, displayName: owner.displayName } : null
}
