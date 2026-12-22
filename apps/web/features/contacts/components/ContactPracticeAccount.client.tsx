'use client'
// file: apps/web/features/contacts/components/ContactPracticeAccount.client.tsx
/**
 * The practice account line at the bottom of the contact card's left column (web patch 699; API patch 133; plan
 * `docs/19_Practice_Accounts_Plan.md` section 8). The requester, Dec 10, 2026: put it in `contact-identity-details`
 * "underneath of The social security number but put it at the bottom So it's lined up with the bottom of this
 * container So there's a natural separation between the SSN and the practice account", drawn as on the super admin's
 * Edit User card (`UserPracticeAccount`): the label, the striped Practice pill, the client number as a code link and
 * the name.
 *
 * Shown on:
 *   - a staff member's own contact (the contact has a user): their practice account, or "None yet" (a super admin
 *     makes one in Firm Settings, Users). So each employee sees theirs on User Settings, Employee File, and anyone
 *     sees it on the person's contact card.
 *   - a practice account's own contact: "Practice account of" the staff member it belongs to, as a code link; with no
 *     owner, "Practice account for everyone" (Santa Clause, client 304; web patch 708, the requester, Dec 14, 2026:
 *     "304 was supposed to be available for everyone to see").
 * Nothing on any other contact. Read from the browser's contact list only (`practiceAccounts.ts`); no API call.
 */

import KRCodeLink from '@/components/ui/KRCodeLink.client'
import { PracticePill } from '@/components/ui/PracticeMark.client'
import { useOptionalDataStore } from '../DataStoreProvider.client'
import { practiceAccountOf, practiceOwnerOf } from '../practiceAccounts'
import type { KRContactRecord } from '../types'

const LAYOUT_STYLES = {
  // mt-auto: the line sits at the bottom of the left column, apart from the SSN and the billing button above it.
  row: 'mt-auto pt-[6px] gap-x-[4px] gap-y-[2px] flex flex-wrap items-center',
} as const

const STYLES = {
  label: 'whitespace-nowrap text-[12px] font-[780] text-(color:--kr-theme-text-muted)',
  name: 'text-[12px] text-(color:--kr-theme-text)',
  none: 'text-[11px] text-(color:--kr-theme-text-muted)',
} as const

// Utility comment (AGENTS_05):
// b1: ' border-red-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className

/**
 * Draws the practice account line for one contact, or nothing.
 *
 * @param contact - The contact on the card.
 * @returns `<div data-kr-element="contact-practice-account">`, or null.
 */
export default function ContactPracticeAccount({ contact }: { contact: KRContactRecord }) {
  const contacts = useOptionalDataStore()?.contacts ?? []

  // A practice account's own card: whose it is.
  if (contact.isClient && contact.clientIsPractice) {
    const owner = practiceOwnerOf(contact, contacts)
    const shared = !contact.clientPracticeOwnerUserId
    return (
      <div className={LAYOUT_STYLES.row} data-kr-element="contact-practice-owner">
        <span className={STYLES.label}>{shared ? 'Practice account for everyone' : 'Practice account of'}</span>
        <PracticePill />
        {owner ? (
          <KRCodeLink code={owner.contactId} kind="contact" title={`Open ${owner.displayName}`}>
            {owner.displayName}
          </KRCodeLink>
        ) : shared ? null : (
          <span className={STYLES.none}>a staff member not in the contact list</span>
        )}
      </div>
    )
  }

  // A staff member's card: their own practice account.
  if (contact.kind !== 'individual' || !contact.linkedUserId) return null
  const account = practiceAccountOf(contact, contacts)
  return (
    <div className={LAYOUT_STYLES.row} data-kr-element="contact-practice-account">
      <span className={STYLES.label}>Practice account</span>
      {account ? (
        <>
          <PracticePill />
          <KRCodeLink code={account.clientId} kind="client">
            {account.clientNumber}
          </KRCodeLink>
          <span className={STYLES.name}>{account.displayName}</span>
        </>
      ) : (
        <span className={STYLES.none}>None yet. A super admin makes one in Firm Settings, Users.</span>
      )}
    </div>
  )
}
