// file: apps/web/features/contacts/clientRelease.test.tsx
/**
 * FB-0028 (web patch 600): the Danger Zone's client release section and the client-state words. Rendered to text;
 * made-up names only.
 *
 * Run: pnpm --dir apps/web exec vitest run features/contacts/clientRelease.test.tsx
 */
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import ClientReleaseSection from './components/ClientReleaseSection.client'
import { currentClientState } from './components/ContactIdentityDetails.client'
import type { KRContactRecord } from './types'

const contact = (extra: Partial<KRContactRecord> = {}): KRContactRecord => ({
  id: 'ind-1', kind: 'individual', typeLabel: 'Individual', displayName: 'Tim Example', titlePrefix: null, firstName: null, middleName: null,
  lastName: null, suffix: null, preferredName: null, dob: null, ssn: null, ssnLast4: null, isMinor: false, isAttorney: false, email: null,
  phone: null, addressLine1: '', addressLine2: '', city: '', state: '', postalCode: '', status: 'active', notes: null, isClient: false,
  clientId: null, clientNumber: null, clientStatus: null, createdAt: '2026-11-01T00:00:00.000Z', updatedAt: null, relatedMatters: [],
  relatedContacts: [], ...extra,
})

describe('client release (FB-0028)', () => {
  it('draws nothing for a contact with no client account', () => {
    expect(renderToStaticMarkup(<ClientReleaseSection contact={contact()} />)).toBe('')
  })

  it('offers the check for a contact with a client account, before anything is released', () => {
    const html = renderToStaticMarkup(<ClientReleaseSection contact={contact({ clientId: 'cl-308', clientNumber: '308', clientStatus: 'inactive' })} />)
    expect(html).toContain('data-kr-element="contact-client-release"')
    expect(html).toContain('Check client account')
    expect(html).not.toContain('data-kr-action="release-client-account"')
  })

  it('reads a closed account as a Past Client and no account as a Non Client', () => {
    expect(currentClientState(contact({ clientId: 'cl-308', clientNumber: '308', clientStatus: 'inactive' }))).toBe('past-client')
    expect(currentClientState(contact())).toBe('non-client')
  })
})
