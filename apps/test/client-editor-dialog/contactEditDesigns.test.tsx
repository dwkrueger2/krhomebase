// file: apps/test/client-editor-dialog/contactEditDesigns.test.tsx
/**
 * The contact editor's two designs hold the same fields (web patch 657; the requester, Dec 4, 2026: "Both designs must
 * hold every field the editor has today"). Each design is drawn with a made-up person and a made-up business whose
 * every field holds its own value; each value must show in both. Made-up people only. Dates show as typed MM/DD/YYYY
 * in both since the date and time picker family (web patch 662).
 */

import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { draftFromContact } from '@/features/contacts/components/ContactEditDialog.client'
import ContactEditCard from '@/features/contacts/components/ContactEditCard.client'
import ContactEditPasteCard from './ContactEditPasteCard.client'
import type { KRContactRecord } from '@/features/contacts/types'

const base = {
  id: 'a', typeLabel: 'Person', titlePrefix: null, firstName: null, middleName: null, lastName: null, suffix: null, preferredName: null, dob: null, ssn: null, ssnLast4: null,
  isMinor: false, isAttorney: false, status: 'active', isClient: true, clientId: 'cl-1', clientNumber: '0042', clientStatus: 'active', createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z', relatedMatters: [], relatedContacts: [], detailsLoaded: true,
  email: 'one@example.com', phone: '(555) 010-0001', phoneSecondary: '(555) 010-0002', fax: '(555) 010-0003', website: 'https://one.example.com',
  addressLine1: '9 Sample Rd', addressLine2: 'Suite 4', city: 'Plano', state: 'TX', postalCode: '75001', notes: 'A made-up note.',
} as const

const PERSON = { ...base, kind: 'individual', displayName: 'Fyn Lasto', titlePrefix: 'Dr.', firstName: 'Fyn', middleName: 'Mid', lastName: 'Lasto', suffix: 'Jr.', preferredName: 'Finn', dob: '1960-02-03' } as unknown as KRContactRecord
const BUSINESS = {
  ...base, id: 'z', kind: 'entity', typeLabel: 'LLC', displayName: 'Zed Holdings LLC', entitySubtype: 'llc', ein: '12-3456789', stateOfFormation: 'TX', formationDate: '2020-05-06',
  sosFileNumber: 'SOS123', stateTaxpayerNumber: 'STN9', xtNumber: 'XT7', registeredAgentName: 'Reggie Agent', boiConfirmationNumber: 'BOI55',
} as unknown as KRContactRecord

const PERSON_VALUES = ['Fyn', 'Mid', 'Lasto', 'Jr.', 'Finn', '02/03/1960', 'one@example.com', '(555) 010-0001', '(555) 010-0002', '(555) 010-0003', 'https://one.example.com', '9 Sample Rd', 'Suite 4', 'Plano', 'TX', '75001', '0042']
const BUSINESS_VALUES = ['Zed Holdings LLC', '12-3456789', '05/06/2020', 'SOS123', 'STN9', 'BOI55', 'one@example.com', '(555) 010-0001', '(555) 010-0002', '(555) 010-0003', 'https://one.example.com', '9 Sample Rd', 'Suite 4', 'Plano', '75001', '0042']

const noop = (): void => undefined

function both(record: KRContactRecord): [string, string] {
  const draft = draftFromContact(record)
  const legacy = renderToStaticMarkup(<ContactEditCard contact={record} draft={draft} open onClose={noop} onDraftChange={noop} onSave={noop} />)
  const paste = renderToStaticMarkup(
    <ContactEditPasteCard aiOn aiReading={false} aiStatus="" canSave contact={record} dirty={false} draft={draft} marks={{}} pasteStatus="" pasteText="" onClose={noop} onDraftChange={noop} onPasteText={noop} onReadWithAi={noop} onRevert={noop} onRevertAll={noop} onSave={noop} onStopAi={noop} />,
  )
  return [legacy, paste]
}

describe('the two contact editor designs', () => {
  it.each([
    ['a person', PERSON, PERSON_VALUES],
    ['a business', BUSINESS, BUSINESS_VALUES],
  ] as const)('both show every field of %s', (_name, record, values) => {
    const [legacy, paste] = both(record)
    for (const value of values) {
      expect(legacy, `Legacy: ${value}`).toContain(`value="${value}"`)
      expect(paste, `Paste & fill: ${value}`).toContain(`value="${value}"`)
    }
    for (const html of [legacy, paste]) {
      expect(html).toContain('A made-up note.')
      expect(html).toContain('contact-related-records')
    }
  })

  it('the Paste & fill design marks a pasted field and offers its revert', () => {
    const draft = { ...draftFromContact(PERSON), city: 'Dallas' }
    const html = renderToStaticMarkup(
      <ContactEditPasteCard aiOn={false} aiReading={false} aiStatus="" canSave contact={PERSON} dirty draft={draft} marks={{ city: { before: 'Plano', unsure: false } }} pasteStatus="" pasteText="x" onClose={noop} onDraftChange={noop} onPasteText={noop} onReadWithAi={noop} onRevert={noop} onRevertAll={noop} onSave={noop} onStopAi={noop} />,
    )
    expect(html).toContain('title="Revert to &quot;Plano&quot;"')
    expect(html).toContain('Revert all (1)')
    expect(html).toContain('Save Changes')
  })
})
