// file: apps/web/features/contacts/practiceAccounts.test.tsx
/**
 * Whose practice account is whose on the contact card, and the Billing band's owner (web patch 699; API patch 133).
 * Made-up people only.
 *
 * Run: pnpm --dir apps/web exec vitest run features/contacts/practiceAccounts.test.tsx
 */

import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { practiceOwnerWords } from '@/features/billing/components/BillingClientPanel.client'
import ContactPracticeAccount from './components/ContactPracticeAccount.client'
import { practiceAccountOf, practiceOwnerOf } from './practiceAccounts'
import type { KRContactRecord } from './types'

const contact = (extra: Partial<KRContactRecord>): KRContactRecord =>
  ({ id: 'c0', kind: 'individual', displayName: 'Someone', isClient: false, clientId: null, clientNumber: null, clientDisplayName: null, clientIsPractice: false, clientPracticeOwnerUserId: null, linkedUserId: null, ...extra }) as unknown as KRContactRecord

const ann = contact({ id: 'c-ann', displayName: 'Ann Staff', linkedUserId: 'u-ann' })
const rudolph = contact({ id: 'c-rud', displayName: 'Rudolph Ann Clause', isClient: true, clientId: 'cl-901', clientNumber: '901', clientDisplayName: 'Rudolph Ann Clause', clientIsPractice: true, clientPracticeOwnerUserId: 'u-ann' })
const bo = contact({ id: 'c-bo', displayName: 'Bo Staff', linkedUserId: 'u-bo' })
const client = contact({ id: 'c-real', displayName: 'Real Client', isClient: true, clientId: 'cl-120', clientNumber: '120' })
const all = [ann, rudolph, bo, client]

describe('practice accounts on the contact card', () => {
  it("finds a staff member's own practice account, and none for others", () => {
    expect(practiceAccountOf(ann, all)).toEqual({ clientId: 'cl-901', clientNumber: '901', displayName: 'Rudolph Ann Clause' })
    expect(practiceAccountOf(bo, all)).toBeNull()
    expect(practiceAccountOf(client, all)).toBeNull()
  })

  it('finds the staff member a practice account belongs to', () => {
    expect(practiceOwnerOf(rudolph, all)).toEqual({ contactId: 'c-ann', displayName: 'Ann Staff' })
    expect(practiceOwnerOf(client, all)).toBeNull()
  })

  it('draws a line only for staff and practice accounts', () => {
    expect(renderToStaticMarkup(<ContactPracticeAccount contact={client} />)).toBe('')
    const staff = renderToStaticMarkup(<ContactPracticeAccount contact={bo} />)
    expect(staff).toContain('data-kr-element="contact-practice-account"')
    expect(staff).toContain('None yet')
    const account = renderToStaticMarkup(<ContactPracticeAccount contact={rudolph} />)
    expect(account).toContain('data-kr-element="contact-practice-owner"')
    expect(account).toContain('data-kr-element="practice-pill"')
    expect(account).toContain('Practice account of')
  })

  it('says a practice account with no owner is for everyone', () => {
    const santa = renderToStaticMarkup(<ContactPracticeAccount contact={contact({ id: 'c-santa', isClient: true, clientId: 'cl-304', clientNumber: '304', clientIsPractice: true })} />)
    expect(santa).toContain('Practice account for everyone')
    expect(santa).not.toContain('Practice account of')
  })

  it("names the owner in the Billing band, from the record's staff", () => {
    const record = { client: { practiceOwnerUserId: 'u-ann' }, staffOptions: [{ id: 'u-ann', label: 'ANN1 - Ann Staff', staffCode: 'ANN1' }] } as never
    expect(practiceOwnerWords(record)).toBe('Belongs to ANN1 - Ann Staff. ')
    expect(practiceOwnerWords({ client: { practiceOwnerUserId: null }, staffOptions: [] } as never)).toBe('For everyone to use. ')
    expect(practiceOwnerWords({ client: { practiceOwnerUserId: 'u-gone' }, staffOptions: [] } as never)).toBe('')
  })
})
