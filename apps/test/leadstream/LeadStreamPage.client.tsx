'use client'
// file: apps/test/leadstream/LeadStreamPage.client.tsx
/**
 * Development only (web patch 723): the page `/test/leadstream`, for docs/28. It draws the real components of three
 * topics with made-up people: a client's WorkStream with the LeadStream toggle, a lead with a proposal out, the contact
 * card's groups, and the editor's Relationships list. Nothing is read. The proposal buttons are real, but their account
 * does not exist, so the API refuses them; nothing saves.
 *
 * @returns The page (`data-kr-id="TestLeadStream"`).
 */

import { useState, type ReactNode } from 'react'
import type { Lead, WorkstreamActivity } from '@krhomebase/contracts'
import CommunicationActivityFilters from '@/features/communications/components/CommunicationActivityFilters.client'
import communicationColors from '@/features/communications/components/Communications.module.css'
import WorkstreamActivityCards from '@/features/communications/components/WorkstreamActivityCards.client'
import { isLeadStreamEntry, ledgerRowFromActivity } from '@/features/communications/workstreamLedgerRows'
import ContactDetailCard from '@/features/contacts/components/ContactDetailCard.client'
import ContactEditRelationships from '@/features/contacts/components/ContactEditRelationships.client'
import { editableLinks } from '@/features/contacts/relatedLinks'
import type { KRContactDraft, KRContactRecord } from '@/features/contacts/types'
import LeadDetailCard from '@/features/leads/components/LeadDetailCard.client'
import ProposalActions from '@/features/proposals/components/ProposalActions.client'
import { contactProposalTarget, leadProposalTarget } from '@/features/proposals/proposalWords'
import { useTestFavicon } from '@test/route/useTestFavicon.client'

/** Color, type, border, and general-esthetic utilities. */
const STYLES = {
  page: 'min-h-screen bg-(--kr-theme-shell-surface) font-(family-name:--kr-theme-font-body) text-(color:--kr-theme-text)',
  heading: 'm-0 text-[13px] font-[850] text-(color:--kr-theme-text)',
  card: 'rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface)',
  stream: 'bg-(--kr-theme-communication-surface) text-(color:--kr-theme-communication-text)',
} as const

/** Padding, spacing, display, and layout utilities. */
const LAYOUT_STYLES = {
  page: 'p-[8px] gap-[10px] grid',
  part: 'gap-[4px] grid min-w-0',
  card: 'p-[8px]',
} as const

const DAY = 86_400_000
const ago = (days: number) => new Date(Date.now() - days * DAY).toISOString()

const entry = (wsid: string, title: string, days: number, extra: Partial<WorkstreamActivity>): WorkstreamActivity =>
  ({
    id: wsid, wsid, subgroup: 'Notes', subgroups: ['Notes'], clientId: 'cl_sample', clientNumber: '501', clientDisplayName: 'Lee Lead', leadId: null, lcid: null, matterId: 'm', matterNumber: '501.0', matterTitle: 'General Matter',
    activityAt: ago(days), title, note: `${title}\nMade-up note.`, noteHtml: null, nextSteps: [], documentRecordId: null, documentUrl: null, documentLabel: null, taskId: null, assigneeUserId: null, assigneeUserIds: [], assigneeContactId: null, assigneeLabel: null,
    performedByUserId: 'u', performedByLabel: 'Dan Example', createdAt: ago(days), updatedAt: null, ...extra,
  }) as WorkstreamActivity
const onLead = { clientId: null, clientNumber: null, clientDisplayName: null, matterId: null, matterNumber: null, matterTitle: null, leadId: 'lead_sample', lcid: 'L114', leadDisplayName: 'Lee Lead' } as Partial<WorkstreamActivity>
const ENTRIES = [
  entry('SAMPLE1', 'Signed the engagement letter', 1, {}),
  entry('SAMPLE2', 'Lead L114 converted to a client', 2, {}),
  entry('SAMPLE3', 'Called about the proposal', 5, { ...onLead, subgroup: 'PhoneCalls', subgroups: ['PhoneCalls'] }),
  entry('SAMPLE4', 'Asked about a will at the seminar', 9, onLead),
]

const LEAD = {
  id: 'lead_sample', lcid: 'L115', individualId: 'ind_sample', displayName: 'Pat Prospect', firstName: 'Pat', lastName: 'Prospect', icid: 'I0001', email: 'pat@example.com', phone: '(555) 010-0001', source: 'manual', status: 'proposal', urgency: 'normal',
  summary: 'Made-up lead.', practiceArea: null, assignedToUserId: null, assignedToLabel: null, publicInquiryId: null, convertedClientId: null, convertedClientNumber: null, proposalClientId: 'cl_none', proposalClientNumber: '502', proposalSentAt: ago(3), receivedAt: ago(9), lastActionAt: null, createdAt: ago(9), updatedAt: null,
} as unknown as Lead

const person = (extra: Partial<KRContactRecord>): KRContactRecord =>
  ({
    id: 'ind_sample', kind: 'individual', typeLabel: 'Person', displayName: 'Pat Prospect', titlePrefix: null, firstName: 'Pat', middleName: null, lastName: 'Prospect', suffix: null, preferredName: null, dob: null, ssn: null, ssnLast4: null, isMinor: false, isAttorney: false,
    email: 'pat@example.com', phone: '(555) 010-0001', addressLine1: '', addressLine2: '', city: '', state: '', postalCode: '', status: 'active', notes: null, isClient: true, clientId: 'cl_none', clientNumber: '502', clientStatus: 'active', clientStage: 'proposal_sent', clientProposalSentAt: ago(3),
    createdAt: ago(9), updatedAt: ago(1), relatedMatters: [],
    relatedContacts: [
      { id: 'r1', displayName: 'Jane Prospect', relationship: 'Parent', type: 'parent' },
      { id: 'r2', displayName: 'Sam Prospect', relationship: 'Spouse', type: 'spouse' },
      { id: 'r3', displayName: 'Cal Counts', relationship: 'Advisor · CPA', type: 'advisor', occupation: 'cpa' },
      { id: 'r4', displayName: 'Tess Talks', relationship: 'Advisor · Therapist', type: 'advisor', occupation: 'therapist' },
      { id: 'r5', displayName: 'Old Link', relationship: 'Related contact', type: 'related_contact' },
    ],
    relatedEntities: [
      { id: 'e1', displayName: 'Job Test LLC', ecid: 'EC1', clientNumber: null, role: 'Employer', type: 'employer' },
      { id: 'e2', displayName: 'Acme Test LLC', ecid: 'EC2', clientNumber: '077', role: 'Point of contact', type: null },
    ],
    ...extra,
  }) as KRContactRecord
const PERSON = person({})
const BUSINESS = person({ id: 'ent_sample', kind: 'entity', typeLabel: 'Entity', displayName: 'Top Test LLC', firstName: null, lastName: null, isClient: false, clientId: null, clientNumber: null, clientStatus: null, clientStage: null, relatedContacts: [{ id: 'r6', displayName: 'Bob Example', relationship: 'Employee', type: 'employee' }], relatedEntities: [{ id: 'e3', displayName: 'Sub Test LLC', ecid: 'EC4', clientNumber: null, role: 'Subsidiary', type: 'subsidiary' }] })

function Part({ children, title }: { children: ReactNode; title: string }) {
  return (
    <section className={LAYOUT_STYLES.part}>
      <h2 className={STYLES.heading}>{title}</h2>
      {children}
    </section>
  )
}

/** Draws the page (see the file comment). */
export default function LeadStreamPage() {
  useTestFavicon()
  const [shown, setShown] = useState(true)
  const [message, setMessage] = useState('')
  const [person, setPerson] = useState<KRContactDraft>({ relatedLinks: editableLinks(PERSON) } as KRContactDraft)
  const [business, setBusiness] = useState<KRContactDraft>({ relatedLinks: editableLinks(BUSINESS) } as KRContactDraft)
  const leadCount = ENTRIES.filter(isLeadStreamEntry).length
  const card = (contact: KRContactRecord) => {
    const target = contactProposalTarget(contact)
    return <ContactDetailCard actionMessage={message} contact={contact} proposalActions={target ? (buttonClassName) => <ProposalActions buttonClassName={buttonClassName} target={target} onSaved={setMessage} /> : undefined} />
  }
  return (
    <main className={`${LAYOUT_STYLES.page} ${STYLES.page}`} data-kr-id="TestLeadStream" data-kr-theme-scope="krhomebase">
      <Part title="A client's WorkStream, with the LeadStream toggle">
        <div className={`${STYLES.stream} ${communicationColors.panelColors ?? ''}`}>
          <CommunicationActivityFilters collapsedView leadStream={{ shown, count: leadCount, onToggle: () => setShown(!shown) }} selectedActivityTypes={[]} onChangeActivityTypes={() => {}} onToggleCollapsedView={() => {}} />
          {ENTRIES.filter((activity) => shown || !isLeadStreamEntry(activity)).map((activity) => <WorkstreamActivityCards key={activity.wsid} presentation="SingleLine" row={ledgerRowFromActivity(activity, '501')} onSelect={() => {}} onTogglePresentation={() => {}} />)}
        </div>
      </Part>
      <Part title="A lead with a proposal out">
        <LeadDetailCard canCreate canWrite initialNotes={[]} lead={LEAD} proposal={leadProposalTarget(LEAD, null)} onConvert={() => {}} onEdit={() => {}} onProposalSaved={setMessage} />
      </Part>
      <Part title="Contact cards: a person in Proposal Sent, and a business">
        {card(PERSON)}
        {card(BUSINESS)}
      </Part>
      <Part title="The editor's Relationships: the person, then the business">
        <div className={`${LAYOUT_STYLES.card} ${STYLES.card}`}><ContactEditRelationships contact={PERSON} draft={person} onDraftChange={setPerson} onEditRelatedContact={() => {}} /></div>
        <div className={`${LAYOUT_STYLES.card} ${STYLES.card}`}><ContactEditRelationships contact={BUSINESS} draft={business} onDraftChange={setBusiness} /></div>
      </Part>
    </main>
  )
}
