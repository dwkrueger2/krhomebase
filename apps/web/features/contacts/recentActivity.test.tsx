// file: apps/web/features/contacts/recentActivity.test.tsx
/**
 * Clients & Contacts' two tabs (web patch 724, docs/30): the lines of Recent activity, what Mine leaves out, and the five
 * boxes of Show all. Made-up people and entries only.
 *
 * Run: pnpm --dir apps/web exec vitest run features/contacts/recentActivity.test.tsx
 */

import type { WorkstreamActivity } from '@krhomebase/contracts'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import ContactsPanel, { isSignedClient } from './components/ContactsPanel.client'
import { recentContactRows, recentSince } from './recentActivity'
import type { KRContactRecord } from './types'

const contact = (id: string, extra: Partial<KRContactRecord> = {}): KRContactRecord =>
  ({ id, kind: 'individual', displayName: `Person ${id}`, isClient: false, clientId: null, clientNumber: null, createdAt: '2026-01-01 00:00:00', updatedAt: '2026-01-01 00:00:00', ...extra }) as unknown as KRContactRecord
const entry = (clientId: string, activityAt: string, extra: Partial<WorkstreamActivity> = {}): WorkstreamActivity =>
  ({ id: `wsa_${clientId}`, wsid: 'ABC1234', subgroup: 'PhoneCalls', subgroups: ['PhoneCalls', 'Tasks'], clientId, clientNumber: '901', clientDisplayName: 'Made Up', activityAt, title: 'Called back', performedByLabel: 'Ann Kim', ...extra }) as unknown as WorkstreamActivity
const SINCE = '2026-12-01T00:00:00.000Z'

describe('recentContactRows', () => {
  it('gives one line per contact, the newest thing that happened, newest first', () => {
    const contacts = [
      contact('a', { clientId: 'cl_a', isClient: true, updatedAt: '2026-12-03 10:00:00' }),
      contact('b', { clientId: 'cl_b', isClient: true, updatedAt: '2026-12-09 10:00:00' }),
      contact('c', { createdAt: '2026-12-05 10:00:00', updatedAt: '2026-12-05 10:00:30' }),
      contact('d'),
    ]
    const rows = recentContactRows(contacts, [entry('cl_a', '2026-12-08T15:00:00.000Z'), entry('cl_b', '2026-12-02T15:00:00.000Z')], { since: SINCE, whose: 'everyone' })
    expect(rows.map((row) => [row.id, row.kind, row.what, row.who])).toEqual([
      ['b', 'Contact edited', '', ''],
      ['a', 'Phone call · Task', 'Called back', 'Ann Kim'],
      ['c', 'Contact added', '', ''],
    ])
  })

  it('leaves practice accounts and, for Mine, contact changes out', () => {
    const contacts = [contact('a', { updatedAt: '2026-12-03 10:00:00' }), contact('p', { clientIsPractice: true, updatedAt: '2026-12-03 10:00:00' })]
    expect(recentContactRows(contacts, [], { since: SINCE, whose: 'everyone' }).map((row) => row.id)).toEqual(['a'])
    expect(recentContactRows(contacts, [entry('cl_x', '2026-12-04T15:00:00.000Z')], { since: SINCE, whose: 'mine' }).map((row) => [row.id, row.displayName])).toEqual([['account:cl_x', 'Made Up']])
  })

  it('starts the window at midnight', () => {
    expect(recentSince(7, new Date(2026, 11, 24, 18, 30))).toBe(new Date(2026, 11, 17).toISOString())
  })
})

describe('the tabs', () => {
  it('lands on Recent activity', () => {
    const html = renderToStaticMarkup(<ContactsPanel viewer={{ userId: 'u1' }} />)
    expect(html).toContain('data-kr-id="ContactsPanel"')
    expect(html).toContain('contacts-recent-activity')
    expect(html).toContain('>Mine<')
    expect(html).not.toContain('contacts-directory')
  })

  it('counts an account as a client unless its proposal is still open, declined or past', () => {
    expect((['client', null, 'proposal_sent', 'proposal_declined'] as const).map((clientStage) => isSignedClient({ isClient: true, clientStage: clientStage as never }))).toEqual([true, true, false, false])
  })
})
