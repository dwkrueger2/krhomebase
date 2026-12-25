// file: apps/web/features/leads/leads.test.tsx
/**
 * Leads screen (plan 10, stage 3): the pure helpers in `leadRows.ts` (directory rows, client leads left out unless
 * converted leads are shown, an individual carrying its lead, the five-result search, the note subject, the sentences
 * after a create and a conversion, paging joins), the create dialog's request body against the contract, and first
 * draws rendered to text of the panel and its Show all directory (from given leads, no API), the Detail tab and the conversion dialog.
 * Every save goes to the live database, so nothing here calls the API. Made-up people only.
 *
 * Run: pnpm --dir apps/web exec vitest run features/leads/leads.test.tsx
 */

import { LeadCreateBody, type Lead, type LeadsData, type WorkstreamActivity } from '@krhomebase/contracts'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { KRContactRecord } from '@/features/contacts/types'
import LeadConvertDialog from '@/features/leads/components/LeadConvertDialog.client'
import { leadConfirmQuestion } from '@/features/leads/components/LeadIndividualConfirmDialog.client'
import { displayNameFromDraft, leadCreateBody } from '@/features/leads/components/LeadCreateDialog.client'
import LeadDetailCard from '@/features/leads/components/LeadDetailCard.client'
import LeadDirectory, { type LeadDirectoryProps } from '@/features/leads/components/LeadDirectory.client'
import LeadsPanel from '@/features/leads/components/LeadsPanel.client'
import NewLeadLines from '@/features/leads/components/NewLeadLines.client'
import {
  appendLeads,
  closingReasonNote,
  conversionMessage,
  createdLeadMessage,
  directoryRows,
  directoryStatusLabel,
  draftFromLead,
  leadForPerson,
  mergeFreshLeads,
  moreLeadsLine,
  newLeads,
  noteTitle,
  searchLeadRows,
  upsertLead,
} from '@/features/leads/leadRows'

const lead = (id: string, lcid: string, individualId: string, displayName: string, extra: Partial<Lead> = {}): Lead => ({
  id,
  lcid,
  individualId,
  displayName,
  firstName: displayName.split(' ')[0] ?? null,
  lastName: displayName.split(' ')[1] ?? null,
  icid: null,
  email: null,
  phone: null,
  source: 'manual',
  status: 'new',
  urgency: 'normal',
  summary: null,
  practiceArea: null,
  assignedToUserId: null,
  assignedToLabel: null,
  publicInquiryId: null,
  receivedAt: '2026-11-10T15:00:00.000Z',
  lastActionAt: null,
  convertedClientId: null,
  convertedClientNumber: null,
  createdAt: '2026-11-10T15:00:00.000Z',
  updatedAt: null,
  ...extra,
})

const contact = (id: string, displayName: string, extra: Partial<KRContactRecord> = {}): KRContactRecord => ({
  id,
  kind: 'individual',
  icid: null,
  typeLabel: 'Individual',
  displayName,
  titlePrefix: null,
  firstName: displayName.split(' ')[0] ?? null,
  middleName: null,
  lastName: displayName.split(' ')[1] ?? null,
  suffix: null,
  preferredName: null,
  dob: null,
  ssn: null,
  ssnLast4: null,
  isMinor: false,
  isAttorney: false,
  email: null,
  phone: null,
  addressLine1: '',
  addressLine2: '',
  city: '',
  state: '',
  postalCode: '',
  status: 'active',
  notes: null,
  isClient: false,
  clientId: null,
  clientNumber: null,
  clientStatus: null,
  createdAt: '2026-11-01T00:00:00.000Z',
  updatedAt: null,
  relatedMatters: [],
  relatedContacts: [],
  ...extra,
})

const LEADS = [
  lead('lead_1', 'L007', 'ind_1', 'Lee Lead', { email: 'lee@example.com', phone: '(555) 010-0007', summary: 'Asked about a will.', status: 'contacted', urgency: 'high', assignedToUserId: 'u1', assignedToLabel: 'DK - Dan Example' }),
  lead('lead_2', 'L006', 'ind_2', 'Cal Client'),
  lead('lead_3', 'L005', 'ind_3', 'Vic Converted', { status: 'won', convertedClientId: 'cl_9', convertedClientNumber: '509' }),
]
const CONTACTS = [
  contact('ind_1', 'Lee Lead', { icid: 'I0101' }),
  contact('ind_2', 'Cal Client', { isClient: true, clientId: 'cl_2', clientNumber: '502' }),
  contact('ind_4', 'Pat Person', { email: 'pat@example.com' }),
  contact('ind_5', 'Old Inactive', { clientStatus: 'inactive' }),
]

describe('directory rows', () => {
  it("lists a client's lead (web patch 679) and leaves out converted leads unless they are shown", () => {
    expect(directoryRows(LEADS, CONTACTS).leadRows.map((row) => row.leadNumber)).toEqual(['L007', 'L006'])
    expect(directoryRows(LEADS, CONTACTS, true).leadRows.map((row) => row.leadNumber)).toEqual(['L007', 'L006', 'L005'])
  })

  it('leaves out Lost and Archived leads too, unless closed leads are shown (web patch 724)', () => {
    const lost = lead('lead_9', 'L009', 'ind_4', 'Pat Person', { status: 'lost' })
    expect(directoryRows([lost, ...LEADS], CONTACTS).leadRows.map((row) => row.leadNumber)).toEqual(['L007', 'L006'])
    expect(directoryRows([lost, ...LEADS], CONTACTS, true).leadRows.map((row) => row.leadNumber)).toEqual(['L009', 'L007', 'L006', 'L005'])
  })

  it('lists open proposals apart: a lead once, and a contact whose proposal has no lead (web patch 724)', () => {
    const out = lead('lead_8', 'L008', 'ind_4', 'Pat Person', { status: 'proposal', proposalClientId: 'cl_8', proposalSentAt: '2026-12-20T15:00:00.000Z' })
    const contacts = [
      ...CONTACTS.filter((item) => item.id !== 'ind_4'),
      contact('ind_4', 'Pat Person', { clientId: 'cl_8', clientStage: 'proposal_sent' }),
      contact('ent_1', 'Example Bakery LLC', { kind: 'entity', clientId: 'cl_7', clientStage: 'proposal_sent', clientProposalSentAt: '2026-12-01T15:00:00.000Z' }),
    ]
    const { leadRows, proposalRows } = directoryRows([out, ...LEADS], contacts)
    expect(leadRows.map((row) => row.leadNumber)).toEqual(['L007', 'L006'])
    expect(proposalRows.map((row) => [row.displayName, row.leadNumber, row.proposalSentAt])).toEqual([
      ['Pat Person', 'L008', '2026-12-20T15:00:00.000Z'],
      ['Example Bakery LLC', null, '2026-12-01T15:00:00.000Z'],
    ])
    expect(directoryStatusLabel(proposalRows[1]!)).toMatch(/^Proposal Sent · \d+ days$/)
  })

  it("gives the feed's new leads: recent, open, without an entry in the list, newest first (web patch 724)", () => {
    const now = new Date('2026-11-20T15:00:00.000Z')
    const newer = lead('lead_9', 'L009', 'ind_4', 'Pat Person', { receivedAt: '2026-11-19T15:00:00.000Z' })
    const old = lead('lead_4', 'L004', 'ind_4', 'Pat Person', { receivedAt: '2026-09-01T15:00:00.000Z' })
    expect(newLeads([...LEADS, old, newer], new Set(['lead_1']), now).map((item) => item.lcid)).toEqual(['L009', 'L006'])
  })

  it('gives each person their open lead, else their newest (web patch 679)', () => {
    const closedNewer = lead('lead_9', 'L009', 'ind_1', 'Lee Lead', { status: 'lost' })
    const openOlder = lead('lead_8', 'L008', 'ind_1', 'Lee Lead', { status: 'new' })
    expect(leadForPerson([closedNewer, openOlder]).get('ind_1')?.lcid).toBe('L008')
    expect(leadForPerson([closedNewer, lead('lead_7', 'L007', 'ind_1', 'Lee Lead', { status: 'archived' })]).get('ind_1')?.lcid).toBe('L009')
  })

  it('labels the status, and a converted lead by its client', () => {
    const rows = directoryRows(LEADS, CONTACTS, true).leadRows
    expect(directoryStatusLabel(rows[0]!)).toBe('Contacted')
    expect(directoryStatusLabel(rows[2]!)).toBe('Client 509')
    expect(directoryStatusLabel(rows[1]!)).toMatch(/ · Client 502$/)
  })

  it('finds five at most, an exact identifier first', () => {
    const { leadRows } = directoryRows(LEADS, CONTACTS)
    expect(searchLeadRows('l', leadRows)).toEqual([])
    expect(searchLeadRows('L007', leadRows)[0]).toMatchObject({ rank: 1100, matchPercent: 100 })
    expect(searchLeadRows('cal', leadRows).map((match) => match.row.displayName)).toEqual(['Cal Client'])
    expect(searchLeadRows('example.com', leadRows).map((match) => match.matchPercent)).toEqual([85])
  })

  it('joins pages without repeats and puts a saved lead in place or first', () => {
    expect(appendLeads(LEADS.slice(0, 2), LEADS.slice(1)).map((item) => item.id)).toEqual(['lead_1', 'lead_2', 'lead_3'])
    const changed = { ...LEADS[1]!, status: 'qualified' as const }
    expect(upsertLead(LEADS, changed)[1]?.status).toBe('qualified')
    expect(upsertLead(LEADS.slice(1), LEADS[0]!)[0]?.id).toBe('lead_1')
  })
})

describe('sentences and small helpers', () => {
  it('makes the note subject from the first non-blank line, 160 characters at most', () => {
    expect(noteTitle('\n  Called back  \nLeft a message')).toBe('Called back')
    expect(noteTitle('x'.repeat(200))).toHaveLength(160)
  })

  it('says whether a create made a lead or found the person\'s lead', () => {
    expect(createdLeadMessage({ lead: LEADS[0]!, created: true })).toBe('Created L007 for Lee Lead.')
    expect(createdLeadMessage({ lead: LEADS[0]!, created: false })).toBe('This person already has open lead L007.')
  })

  it('asks about a new lead for a client, and names a closed earlier lead (web patch 679)', () => {
    const client = { isClient: true, clientNumber: '502' }
    expect(leadConfirmQuestion(client)).toContain('502')
    const earlier = leadConfirmQuestion({ isClient: false, clientNumber: null }, { lcid: 'L004', status: 'lost' })
    expect(earlier).toContain('Their earlier lead L004 is Lost; a new lead gets its own code.')
  })

  it('makes the closing reason note only when a reason was typed (web patch 679)', () => {
    expect(closingReasonNote('Lost', '  chose another firm ')).toBe('Closed as Lost: chose another firm')
    expect(closingReasonNote('Archived', '   ')).toBeNull()
  })

  it('reports a conversion with the client, its .0 matter and where its notes stay (docs/28)', () => {
    const data = { lead: LEADS[0]!, clientId: 'cl_1', clientNumber: '501', generalMatterNumber: '501.0', matterId: 'mat_1', matterNumber: '501.0', newAccount: true, movedWorkstreamEntries: 0 }
    expect(conversionMessage(data)).toBe('Lead L007 is now client 501 (501.0). Its notes stay in the LeadStream.')
    // A client's lead (web patch 679): no new account, the chosen matter named.
    expect(conversionMessage({ ...data, newAccount: false, matterNumber: '501.2' })).toBe('Lead L007 is won for client 501 (501.2). Its notes stay in the LeadStream.')
  })

  it('says when older leads exist (D10)', () => {
    expect(moreLeadsLine(100, true)).toContain('Older leads exist')
    expect(moreLeadsLine(100, false)).toBe('')
  })

  it('drafts the edit fields from the lead, with no follow-up date', () => {
    expect(draftFromLead(LEADS[0]!)).toEqual({ firstName: 'Lee', lastName: 'Lead', email: 'lee@example.com', phone: '(555) 010-0007', matterType: '', urgency: 'high', status: 'contacted', assignedToUserId: 'u1', summary: 'Asked about a will.' })
  })
})

describe('create body', () => {
  const draft = { firstName: 'Ann', middleName: '', lastName: 'Example', preferredName: '', email: 'ann@example.com', phone: '', notes: 'Asked about probate.' }

  it('sends only the existing person\'s id with the notes as the inquiry, and fits the contract (web patch 669: a new person is made in the contact editor)', () => {
    const existing = leadCreateBody({ id: 'ind_4' }, draft)
    expect(() => LeadCreateBody.parse(existing)).not.toThrow()
    expect(existing).toEqual({ individualId: 'ind_4', inquirySummary: 'Asked about probate.', source: 'manual', status: 'new', urgency: 'normal' })
    expect(leadCreateBody({ id: 'ind_4' }, { notes: ' ' }).inquirySummary).toBeUndefined()
  })

  it('uses the preferred name for the display name', () => {
    expect(displayNameFromDraft({ ...draft, preferredName: 'Annie' })).toBe('Annie')
    expect(displayNameFromDraft({ ...draft, middleName: 'B' })).toBe('Ann B Example')
  })
})

describe('first draws', () => {
  const data = (extra: Partial<LeadsData> = {}): LeadsData => ({ leads: LEADS, nextCursor: null, viewer: { canWrite: true, canCreate: true }, ...extra })

  const directory = (extra: Partial<LeadDirectoryProps> = {}) => {
    const { leadRows, proposalRows } = directoryRows(LEADS, CONTACTS)
    return renderToStaticMarkup(<LeadDirectory canAddLead filter="leads" hasMore={false} leadRows={leadRows} loadedCount={LEADS.length} loading={false} loadingMore={false} onAddLead={() => {}} onFilterChange={() => {}} onLoadMore={() => {}} onSelectRow={() => {}} onShowClosedChange={() => {}} proposalRows={proposalRows} showClosed={false} {...extra} />)
  }

  it("lands on Recent activity, the Workstream's panel in its LeadStream mode (web patch 724)", () => {
    const html = renderToStaticMarkup(<LeadsPanel initialData={data()} />)
    expect(html).toContain('data-kr-id="LeadsPanel"')
    expect(html).toContain('Recent activity')
    expect(html).toContain('Show all')
    expect(html).toContain('data-kr-id="communications-module-panel"')
    expect(html).not.toContain('workstream-activity-leads-filter')
    expect(html).not.toContain('Lead directory')
  })

  it('draws new leads as lines, six at most', () => {
    expect(renderToStaticMarkup(<NewLeadLines leads={[]} onOpen={() => {}} />)).toBe('')
    const html = renderToStaticMarkup(<NewLeadLines leads={Array.from({ length: 8 }, (_, index) => ({ ...LEADS[0]!, id: `lead_${index}` }))} onOpen={() => {}} />)
    expect(html.match(/leadstream-new-lead-row/g)).toHaveLength(6)
    expect(html).toContain('2 more on Show all')
    expect(html).toContain('Asked about a will.')
  })

  it('draws the directory with its two boxes, and Load more only while older leads were left out', () => {
    const html = directory({ hasMore: true })
    expect(html).toContain('Show Proposals Sent')
    expect(html).not.toContain('Individuals')
    expect(html).toContain('Lead directory')
    expect(html).toContain('Lee Lead')
    expect(html).not.toContain('Vic Converted')
    expect(html).toContain('Load more leads')
    expect(html).toContain('Older leads exist')
    expect(html).toContain('Add Lead')
  })

  it('hides Add Lead and Load more when the viewer may not create and no more leads exist', () => {
    const html = directory({ canAddLead: false })
    expect(html).not.toContain('Load more leads')
    expect(html).not.toMatch(/>Add Lead</)
  })

  const note: WorkstreamActivity = {
    id: 'wsa_1', wsid: 'ABC1234', subgroup: 'Notes', subgroups: ['Notes'], clientId: null, clientNumber: null, clientDisplayName: null, leadId: 'lead_1', lcid: 'L007', matterId: null, matterNumber: null, matterTitle: null,
    activityAt: '2026-11-12T16:00:00.000Z', title: 'Called back', note: 'Called back\nLeft a message', noteHtml: null, nextSteps: [], documentRecordId: null, documentUrl: null, documentLabel: null, taskId: null,
    assigneeUserId: null, assigneeUserIds: [], assigneeContactId: null, assigneeLabel: null, performedByUserId: 'u1', performedByLabel: 'Dan Example', createdAt: '2026-11-12T16:00:00.000Z', updatedAt: null,
  }

  it('draws the Detail tab with the facts, Convert to client and the Workstream notes', () => {
    const html = renderToStaticMarkup(<LeadDetailCard canCreate canWrite initialNotes={[note]} lead={LEADS[0]!} onConvert={() => {}} onEdit={() => {}} />)
    expect(html).toContain('L007 · Lee Lead')
    expect(html).toContain('Contacted')
    expect(html).toContain('DK - Dan Example')
    expect(html).toContain('Edit Lead')
    expect(html).toContain('data-kr-action="convert-lead"')
    expect(html).toContain('Add note')
    expect(html).toContain('Dan Example · Nov 12, 2026')
    expect(html).not.toContain('Open contact')
    // An older server sends no tasks; with them, each note has its tasks and + Task (web patch 634).
    expect(html).not.toContain('data-kr-action="new-entry-task"')
    expect(renderToStaticMarkup(<LeadDetailCard canCreate canWrite initialNotes={[{ ...note, tasks: [] }]} lead={LEADS[0]!} onConvert={() => {}} onEdit={() => {}} />)).toContain('+ Task')
  })

  it('draws a converted lead without Convert, with Open client', () => {
    const html = renderToStaticMarkup(<LeadDetailCard canCreate canWrite={false} initialNotes={[]} lead={LEADS[2]!} onConvert={() => {}} onEdit={() => {}} onOpenContact={() => {}} />)
    expect(html).toContain('Converted: client 509.')
    expect(html).not.toContain('data-kr-action="convert-lead"')
    expect(html).toContain('Open client')
    expect(html).not.toContain('Add note')
    expect(html).toContain('No notes have been added to this lead yet.')
  })

  it('asks before converting, with an optional client number', () => {
    const html = renderToStaticMarkup(<LeadConvertDialog busy={false} error="" lead={LEADS[0]!} open onCancel={() => {}} onConfirm={() => {}} />)
    expect(html).toContain('Convert lead to client')
    expect(html).toContain('Make Lee Lead (L007) a client?')
    expect(html).toContain('Client number')
    expect(html).toContain('Leave blank for the next free number.')
  })

  it("converts a client's lead into their account: no client number, the matter is chosen (web patch 679)", () => {
    const client = CONTACTS[1]!
    const html = renderToStaticMarkup(<LeadConvertDialog busy={false} contact={client} error="" lead={LEADS[1]!} open onCancel={() => {}} onConfirm={() => {}} />)
    expect(html).toContain('Convert L006 for Client 502')
    expect(html).toContain('No account is opened')
    expect(html).toContain('Mark won')
    expect(html).not.toContain('Client number')
  })
})

describe('leads read again behind the scenes (web patch 676)', () => {
  const older = lead('lead_1', 'L001', 'ind_1', 'Ann Example', { updatedAt: '2026-12-07T10:00:00.000Z' })
  const open = lead('lead_2', 'L002', 'ind_2', 'Bo Example', { updatedAt: '2026-12-07T10:00:00.000Z' })

  it('keeps the same list when nothing changed, so nothing redraws', () => {
    const current = [older, open]
    expect(mergeFreshLeads(current, [{ ...older }, { ...open }])).toBe(current)
  })

  it('replaces a changed lead, puts a new one first, and leaves the lead being edited alone', () => {
    const changed = { ...older, updatedAt: '2026-12-07T10:05:00.000Z', status: 'contacted' as Lead['status'] }
    const editedElsewhere = { ...open, updatedAt: '2026-12-07T10:06:00.000Z' }
    const added = lead('lead_3', 'L003', 'ind_3', 'Cy Example', { updatedAt: '2026-12-07T10:07:00.000Z' })
    const merged = mergeFreshLeads([older, open], [added, changed, editedElsewhere], 'lead_2')
    expect(merged.map((item) => item.id)).toEqual(['lead_3', 'lead_1', 'lead_2'])
    expect(merged[1]).toBe(changed)
    expect(merged[2]).toBe(open)
  })
})
