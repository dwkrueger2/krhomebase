'use client'
// file: apps/web/features/users/components/UserPracticeAccount.client.tsx
/**
 * The person's practice account on the Edit Employee and Edit User card (web patch 698; plan
 * `docs/19_Practice_Accounts_Plan.md`, stage 4; the requester, Dec 9, 2026: "One for each user", named "Reindeer
 * UserFirstName Clause"). The Users page is a super admin's, so the person reading this may make one.
 *
 * With an account: the striped Practice pill and the client number as a code link ("Following a code"). Without one:
 * **Make practice account**, which asks first (`U6ConfirmationDialog`, naming the suggested name) and then calls
 * `POST /api/v1/users/{userId}/practice-account`; the API chooses the number (901 to 999) and the reindeer name again,
 * so the suggestion shown here is only what is expected.
 */

import { useState } from 'react'
import { practiceDisplayName, practiceNameFor, type UserAccount, type UserSavedData, type UsersData } from '@krhomebase/contracts'
import { U6ConfirmationDialog } from '@/components/dialogs/U6ConfirmationDialog.client'
import KRCodeLink from '@/components/ui/KRCodeLink.client'
import { PracticePill } from '@/components/ui/PracticeMark.client'
import { createPracticeAccount, UsersApiError } from '../api.client'

const STYLES = {
  label: 'whitespace-nowrap text-[12px] font-[780] text-(color:--kr-theme-text-muted)',
  name: 'text-[12px] text-(color:--kr-theme-text)',
  button: 'min-h-[24px] cursor-pointer rounded-[3px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) text-[12px] font-bold text-(color:--kr-theme-text) hover:bg-(--kr-theme-muted-surface) disabled:cursor-not-allowed disabled:opacity-60',
} as const

const LAYOUT_STYLES = {
  field: 'gap-x-[3px] inline-flex items-center',
  button: 'px-[6px] py-[2px]',
} as const

export interface UserPracticeAccountProps {
  user: UserAccount
  /** Every user, for the reindeer names already taken. */
  data: UsersData
  /** True while the card saves; also true while the form holds changes (make the account after saving). */
  disabled: boolean
  /** Why the button is off, for its tip. */
  disabledReason?: string | null
  /** The users again after the account was made. */
  onMade: (reply: UserSavedData, message: string) => void
}

/** The suggested name for a person's practice account (the API decides it again). */
export function suggestedPracticeName(user: Pick<UserAccount, 'firstName' | 'preferredName'>, data: Pick<UsersData, 'users'>): string {
  const taken = data.users.map((row) => row.practiceAccount?.displayName.split(' ')[0] ?? '').filter(Boolean)
  return practiceDisplayName(practiceNameFor(user.preferredName || user.firstName, taken))
}

export default function UserPracticeAccount({ data, disabled, disabledReason = null, onMade, user }: UserPracticeAccountProps) {
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | undefined>(undefined)
  const account = user.practiceAccount ?? null
  const suggestion = suggestedPracticeName(user, data)

  async function make(): Promise<void> {
    setBusy(true)
    setError(undefined)
    try {
      const reply = await createPracticeAccount(user.id)
      setAsking(false)
      onMade(reply.saved, `Practice account ${reply.made.clientNumber} ${reply.made.displayName} made.`)
    } catch (caught) {
      setError(caught instanceof UsersApiError ? caught.message : 'The practice account was not made.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <span className={LAYOUT_STYLES.field} data-kr-element="user-practice-account">
      <span className={STYLES.label}>Practice account</span>
      {account ? (
        <>
          <PracticePill />
          <KRCodeLink code={account.clientId} kind="client">{account.clientNumber}</KRCodeLink>
          <span className={STYLES.name}>{account.displayName}</span>
        </>
      ) : (
        <button className={`${LAYOUT_STYLES.button} ${STYLES.button}`} data-kr-action="user-make-practice-account" disabled={disabled || busy || user.accountStatus !== 'active'} title={user.accountStatus !== 'active' ? 'Only an active account gets a practice account.' : (disabledReason ?? `Makes ${suggestion}, a practice client account for this person.`)} type="button" onClick={() => setAsking(true)}>
          Make practice account
        </button>
      )}
      <U6ConfirmationDialog
        busy={busy}
        busyLabel="Making the practice account..."
        confirmLabel="Make it"
        description={`Make ${suggestion} for ${user.preferredName || user.firstName || user.email}? It gets the next practice number (901 to 999). Its emails go only to staff and its payments only to the Stripe sandbox.`}
        error={error}
        open={asking}
        title="Make a practice account?"
        onCancel={() => {
          setAsking(false)
          setError(undefined)
        }}
        onConfirm={() => void make()}
      />
    </span>
  )
}
