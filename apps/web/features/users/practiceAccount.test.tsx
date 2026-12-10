// file: apps/web/features/users/practiceAccount.test.tsx
/**
 * A person's practice account on the user card (web patch 698; docs/19, stage 4). Made-up people only.
 *
 * Run: pnpm --dir apps/web exec vitest run features/users/practiceAccount.test.tsx
 */

import type { UserAccount, UsersData } from '@krhomebase/contracts'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import UserPracticeAccount, { suggestedPracticeName } from './components/UserPracticeAccount.client'

const person = (extra: Partial<UserAccount>): UserAccount => ({ id: 'u1', email: 'ann@firm.test', firstName: 'Ann', preferredName: null, accountStatus: 'active', practiceAccount: null, ...extra }) as unknown as UserAccount
const data = (users: UserAccount[]): UsersData => ({ users }) as unknown as UsersData

describe('the practice account on the user card', () => {
  it('suggests the next free reindeer with the first name in the middle', () => {
    expect(suggestedPracticeName(person({}), data([]))).toBe('Rudolph Ann Clause')
    const taken = person({ id: 'u2', practiceAccount: { clientId: 'c1', clientNumber: '901', displayName: 'Rudolph Bo Clause' } })
    expect(suggestedPracticeName(person({ preferredName: 'Annie' }), data([taken]))).toBe('Dasher Annie Clause')
  })

  it('shows the account with the Practice pill, or the button that makes one', () => {
    const has = renderToStaticMarkup(<UserPracticeAccount data={data([])} disabled={false} user={person({ practiceAccount: { clientId: 'c1', clientNumber: '901', displayName: 'Rudolph Ann Clause' } })} onMade={() => {}} />)
    expect(has).toContain('data-kr-element="practice-pill"')
    expect(has).toContain('Rudolph Ann Clause')
    expect(has).not.toContain('user-make-practice-account')
    const none = renderToStaticMarkup(<UserPracticeAccount data={data([])} disabled={false} user={person({})} onMade={() => {}} />)
    expect(none).toContain('data-kr-action="user-make-practice-account"')
  })
})
