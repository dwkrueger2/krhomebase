'use client'
// file: apps/test/user-settings/EmployeeFileMock.client.tsx
/**
 * Development only (the requester, Dec 8, 2026: "We can move Time Card to the Employee File Contact card"). The
 * proposed Employee File page of User Settings, with the Time Card tab gone:
 *
 * 1. **The person's contact card**, drawn by the real parts of `PersonSummaryCard` (`data-kr-element="person-summary-card"`):
 *    the same shell and the real `IndividualSummaryDetails` (photo column, name, pills, address with its copy buttons,
 *    email, phones, Associated Matters, Related Contacts), given a made-up person instead of the signed-in one. The
 *    requester (Dec 8, 2026): "Make sure the mockup models the current person-summary-card appearance but work in the
 *    button for the time card." So nothing of the card is rebuilt here; only the **Time Card strip** is added at its
 *    foot, under the card's own rule: the pay period, the hours so far, whether the person is clocked in, and **Open my
 *    time card** (today's Time Card page button, which opens Attendance on the person's own card for the current pay
 *    period).
 * 2. **Their documents** (today `EmployeeDocumentsCard` in `mine` mode), here a sample list in the register rows of the
 *    Density Contract.
 *
 * Everything is sample data and local state. The pencil only says what it would do; the photo column is drawn without
 * its camera (the real camera saves a photo), and the sample has no SSN, so the card reads nothing from the API. Open my
 * time card only says what it would do, and Upload is off.
 *
 * @returns The Employee File page of the mockup (`data-kr-id="EmployeeFileMock"`).
 */

import { useState } from 'react'
import KRHomebaseIcon from '@/components/ui/KRHomebaseIcon.client'
import { KRModuleCard } from '@/components/ui/KRModuleCard.client'
import ContactIdentityPhotoColumn from '@/features/contacts/components/ContactIdentityPhotoColumn.client'
import IndividualSummaryDetails from '@/features/contacts/components/IndividualSummaryDetails.client'
import type { KRContactRecord } from '@/features/contacts/types'

/** Color, type, border, and general-esthetic utilities. */
const STYLES = {
  // The same shell as PersonSummaryCard's STYLES.shell.
  card: 'rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface)',
  // The Time Card strip: a band at the foot of the contact card, on the muted surface (the card draws the rule above it).
  timeStrip: 'bg-(--kr-theme-muted-surface)',
  timeIcon: 'size-[16px] text-(color:--kr-theme-accent2)',
  timeTitle: 'text-[12.5px] font-[850] text-(color:--kr-theme-text)',
  timeFact: 'text-[12px] text-(color:--kr-theme-text)',
  timeMuted: 'text-[12px] text-(color:--kr-theme-text-muted)',
  clockedIn: 'rounded-[2px] border border-(--kr-theme-success) text-[11px] font-[800] text-(color:--kr-theme-success)',
  primaryButton:
    'min-h-[24px] px-[8px] py-[2px] rounded-[2px] border border-(--kr-theme-button-primary-background) bg-(--kr-theme-button-primary-background) text-[12px] font-extrabold text-(color:--kr-theme-text-inverse) cursor-pointer hover:bg-(--kr-theme-button-primary-hover-background) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--kr-theme-brand-primary-active)',
  note: 'm-0 text-[11px] text-(color:--kr-theme-text-muted)',
  table: 'w-full min-w-[560px] border-collapse rounded-[2px] border border-(--kr-theme-line) text-[10pt] leading-tight',
  th: 'p-[1px] border-r border-b border-(--kr-theme-line) bg-(--kr-theme-muted-surface) text-left text-[10pt] font-semibold uppercase tracking-[0.04em] text-(color:--kr-theme-text-muted) last:border-r-0',
  thNumber: 'text-center',
  row: 'border-b border-(--kr-theme-line) hover:bg-(--kr-theme-table-row-hover)',
  td: 'p-[1px] border-r border-(--kr-theme-line) last:border-r-0 whitespace-nowrap',
  tdNumber: 'text-right tabular-nums',
  link: 'font-bold text-(color:--kr-theme-brand-primary) underline cursor-not-allowed',
  upload: 'min-h-[24px] px-[8px] py-[2px] rounded-[2px] border border-(--kr-theme-button-primary-background) bg-(--kr-theme-button-primary-background) text-[12px] font-extrabold text-(color:--kr-theme-text-inverse) disabled:cursor-not-allowed disabled:opacity-[0.56]',
  // b1: ' border-red-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b2: ' border-blue-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b3: ' border-green-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b4: ' border-purple-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
} as const

// const b1 = STYLES.b1
// const b2 = STYLES.b2
// const b3 = STYLES.b3
// const b4 = STYLES.b4

/** Padding, spacing, display, and layout utilities. */
const LAYOUT_STYLES = {
  page: 'gap-[8px] grid',
  // The same shell as PersonSummaryCard's LAYOUT_STYLES.shell.
  card: 'min-w-0 overflow-hidden',
  // The strip: icon and facts on the left, the button at the right; wraps under each other on a phone. Its sides match
  // the card's own padding above it (12px, 16px from md).
  timeStrip: 'px-[12px] py-[4px] gap-x-[10px] gap-y-[3px] flex flex-wrap items-center md:px-[16px]',
  timeFacts: 'gap-x-[8px] gap-y-[1px] flex flex-wrap items-center min-w-0',
  timeTitle: 'gap-[4px] inline-flex items-center',
  clockedIn: 'px-[4px] py-[0px]',
  timeAction: 'ml-auto gap-[6px] flex items-center',
  scroller: 'overflow-x-auto',
} as const

/** The made-up person on the card: an employee who is not a client, with one related contact. */
const SAMPLE_PERSON: KRContactRecord = {
  id: 'mock-employee-pat-example',
  kind: 'individual',
  icid: 'I0999',
  typeLabel: 'Individual',
  displayName: 'Pat Example',
  titlePrefix: null,
  firstName: 'Pat',
  middleName: null,
  lastName: 'Example',
  suffix: null,
  preferredName: null,
  dob: null,
  ssn: null,
  ssnLast4: null,
  isMinor: false,
  isAttorney: false,
  email: 'pat.example@example.com',
  phone: '(555) 010-0100',
  phoneSecondary: '(555) 010-0199',
  addressLine1: '100 Sample Street',
  addressLine2: '',
  city: 'Exampleton',
  state: 'TX',
  postalCode: '75000',
  status: 'active',
  notes: null,
  isClient: false,
  clientId: null,
  clientNumber: null,
  clientStatus: null,
  createdAt: '2025-03-03T00:00:00Z',
  updatedAt: null,
  relatedMatters: [],
  relatedContacts: [{ id: 'mock-related-sam-example', displayName: 'Sam Example', relationship: 'Spouse' }],
  relatedEntities: [],
  photo: null,
}

/** Sample documents (made up). */
const SAMPLE_DOCUMENTS: ReadonlyArray<{ title: string; category: string; status: string; received: string; size: string }> = [
  { title: 'W-4 2026 withholding', category: 'W-4', status: 'Active', received: '01/06/2026', size: '182 KB' },
  { title: 'I-9 employment eligibility', category: 'I-9', status: 'Active', received: '03/03/2025', size: '240 KB' },
  { title: 'Offer letter', category: 'Offer letter', status: 'Active', received: '02/24/2025', size: '96 KB' },
  { title: 'W-4 2025 withholding', category: 'W-4', status: 'Superseded', received: '03/03/2025', size: '178 KB' },
]

/** See the file comment. */
export default function EmployeeFileMock() {
  // What the last mock button would have done.
  const [notice, setNotice] = useState('')
  return (
    <div className={LAYOUT_STYLES.page} data-kr-id="EmployeeFileMock">
      {/* The person's contact card: PersonSummaryCard's shell and real header, with the Time Card strip at its foot */}
      <div className={`${LAYOUT_STYLES.card} ${STYLES.card}`} data-kr-element="person-summary-card">
        <IndividualSummaryDetails
          contact={SAMPLE_PERSON}
          onEdit={() => setNotice('Mockup: the pencil opens the contact editor on your own record, as it does today.')}
          photo={<ContactIdentityPhotoColumn contact={SAMPLE_PERSON} />}
        />

        {/* Time Card strip: moved here from the Time Card tab */}
        <div className={`${LAYOUT_STYLES.timeStrip} ${STYLES.timeStrip}`} data-kr-element="employee-file-time-card-strip">
          <div className={LAYOUT_STYLES.timeFacts}>
            <span className={`${LAYOUT_STYLES.timeTitle} ${STYLES.timeTitle}`}>
              <KRHomebaseIcon className={STYLES.timeIcon} name="attendance" />
              Time Card
            </span>
            <span className={STYLES.timeFact}>Pay period Nov 30 – Dec 13, 2026</span>
            <span className={STYLES.timeMuted}>·</span>
            <span className={STYLES.timeFact}>31.5 h so far (RH 30.0 · PTO 1.5)</span>
            <span className={`${LAYOUT_STYLES.clockedIn} ${STYLES.clockedIn}`}>Clocked in 8:02 AM</span>
          </div>
          <div className={LAYOUT_STYLES.timeAction}>
            <button
              className={STYLES.primaryButton}
              data-kr-action="open-my-time-card"
              onClick={() => setNotice('Mockup: the real button opens Attendance on your own time card for the current pay period, as the Time Card tab does today.')}
              type="button"
            >
              Open my time card
            </button>
          </div>
        </div>
        {notice ? (
          <div className={`${LAYOUT_STYLES.timeStrip} ${STYLES.timeStrip}`}>
            <p className={STYLES.note} role="status">
              {notice}
            </p>
          </div>
        ) : null}
      </div>

      {/* Documents: the person's own employee documents (today EmployeeDocumentsCard, mine mode) */}
      <KRModuleCard
        actions={(
          <button className={STYLES.upload} disabled title="Mockup: nothing is uploaded here" type="button">
            Upload Document
          </button>
        )}
        component="EmployeeFileMock"
        krId="mock-employee-file"
        note="Your own employee documents. Sample rows."
        title="Employee File"
      >
        <div className={LAYOUT_STYLES.scroller}>
          <table className={STYLES.table}>
            <thead>
              <tr>
                <th className={STYLES.th}>Document</th>
                <th className={STYLES.th}>Category</th>
                <th className={STYLES.th}>Status</th>
                <th className={STYLES.th}>Received</th>
                <th className={`${STYLES.th} ${STYLES.thNumber}`}>Size</th>
                <th className={STYLES.th}>File</th>
              </tr>
            </thead>
            <tbody>
              {SAMPLE_DOCUMENTS.map((document) => (
                <tr className={STYLES.row} key={document.title}>
                  <td className={STYLES.td}>{document.title}</td>
                  <td className={STYLES.td}>{document.category}</td>
                  <td className={STYLES.td}>{document.status}</td>
                  <td className={STYLES.td}>{document.received}</td>
                  <td className={`${STYLES.td} ${STYLES.tdNumber}`}>{document.size}</td>
                  <td className={STYLES.td}>
                    <span className={STYLES.link}>Open</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </KRModuleCard>
    </div>
  )
}
