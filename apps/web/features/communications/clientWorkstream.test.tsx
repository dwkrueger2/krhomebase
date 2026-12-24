// file: apps/web/features/communications/clientWorkstream.test.tsx
/**
 * The client WorkStream tab (plan 10, stage 4): the ledger row helpers (labels, the entry's own matter, the `.0` for
 * an older entry, the context line, merging a saved entry, the title from the note, next steps), and first draws
 * rendered to text of the ledger (rows, the paging line, empty, loading, failure), a row in both presentations, the
 * detail card and the Add activity dialog. Made-up entries only.
 *
 * Run: pnpm --dir apps/web exec vitest run features/communications/clientWorkstream.test.tsx
 */

import type { Matter, WorkstreamActivity } from '@krhomebase/contracts'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import WorkstreamActivityCards from './components/WorkstreamActivityCards.client'
import { lockedContextMessage } from './components/WorkStreamEntrySelector.client'
import WorkstreamContextLine from './components/WorkstreamContextLine.client'
import { WorkstreamKindCell } from './components/WorkstreamTypeTags.client'
import WorkstreamActivityLedger, { type WorkstreamActivityLedgerProps } from './components/WorkstreamActivityLedger.client'
import WorkstreamSummaryCard from './components/WorkstreamSummaryCard.client'
import WorkstreamComments, { commentTimeLabel } from './components/WorkstreamComments.client'
import ClientWorkstreamTab, { taskProblemSentence } from './components/ClientWorkstreamTab.client'
import CommunicationActivityFilters from './components/CommunicationActivityFilters.client'
import WorkstreamEntryDialog, { workstreamEntryChanged } from './components/WorkstreamEntryDialog.client'
import { convertedLeadCode, generalMatterNumber, isLeadStreamEntry, ledgerContextLine, ledgerRowFromActivity, mergeSavedActivity, nextStepsFromText, rowMatchesFilter, titleFromNote } from './workstreamLedgerRows'

const activity = (extra: Partial<WorkstreamActivity> = {}): WorkstreamActivity => ({
  id: 'wsa_1',
  wsid: 'AB12CD3',
  subgroup: 'Notes',
  clientId: 'cl-306',
  clientNumber: '306',
  clientDisplayName: 'Ann Example',
  leadId: null,
  lcid: null,
  matterId: 'm-306-1',
  matterNumber: '306.1',
  matterTitle: 'Estate plan',
  activityAt: '2026-11-13T15:30:00.000Z',
  title: 'Signed the engagement letter',
  note: 'Signed the engagement letter\nScanned to the file.',
  noteHtml: null,
  nextSteps: ['Send the intake form'],
  documentRecordId: null,
  documentUrl: null,
  documentLabel: null,
  taskId: null,
  assigneeUserId: 'u-dan',
  assigneeUserIds: ['u-dan'],
  assigneeContactId: null,
  assigneeLabel: 'DK - Dan Krueger',
  performedByUserId: 'u-dan',
  performedByLabel: 'Dan Krueger',
  createdAt: '2026-11-13T15:30:00.000Z',
  updatedAt: null,
  ...extra,
  // Every type of the entry (FB-0016): the main one alone unless the test gives the list.
  subgroups: extra.subgroups ?? [extra.subgroup ?? 'Notes'],
})

const matter = (id: string, matterNumber: string, title: string): Matter => ({
  id,
  matterNumber,
  title,
  description: null,
  isGeneralMatter: matterNumber.endsWith('.0'),
  practiceAreaLookupId: 'lk_practice_area_miscellaneous',
  practiceAreaLabel: 'Miscellaneous',
  statusLookupId: 'lk_matter_status_open',
  statusLabel: 'Open',
  openedDate: null,
  closedDate: null,
  primaryAttorneyUserId: null,
  createdAt: '2026-11-01T00:00:00.000Z',
  updatedAt: null,
  notes: [],
})

const noop = () => undefined

function ledgerProps(extra: Partial<WorkstreamActivityLedgerProps> = {}): WorkstreamActivityLedgerProps {
  const rows = [ledgerRowFromActivity(activity(), '306'), ledgerRowFromActivity(activity({ wsid: 'EF45GH6', subgroup: 'PhoneCalls', title: 'Called the bank', matterId: null, matterNumber: null, matterTitle: null }), '306')]
  return {
    title: 'Client 306 WorkStream',
    subtitle: 'Client-level history for work, communications, documents, notes, and tasks.',
    contextLabel: 'Client 306 · Matter 306.0 · Matter 306.1',
    rows,
    selectedId: null,
    onSelect: noop,
    presentation: 'SingleLine',
    presentationOverrides: {},
    onToggleRow: noop,
    loading: false,
    error: null,
    onRetry: noop,
    hasMore: false,
    loadingMore: false,
    onLoadMore: noop,
    ...extra,
  }
}

describe('ledger rows', () => {
  it('uses the old labels, the entry\'s own matter, and the client\'s .0 for an older entry without one', () => {
    const row = ledgerRowFromActivity(activity(), '306')
    expect(row).toMatchObject({ id: 'AB12CD3', kindLabel: 'Note', matterNumber: '306.1', actorLabel: 'DK - Dan Krueger', summary: 'Signed the engagement letter Scanned to the file.' })
    expect(ledgerRowFromActivity(activity({ matterNumber: null, clientNumber: null }), '306').matterNumber).toBe('306.0')
    expect(ledgerRowFromActivity(activity({ note: '  ', assigneeLabel: null }), '306')).toMatchObject({ summary: 'No note entered.', actorLabel: 'Dan Krueger' })
    expect(ledgerContextLine(row)).toBe('Client 306 · Matter 306.1 · Note · WSID AB12CD3')
    expect([generalMatterNumber(' 501 '), generalMatterNumber(null)]).toEqual(['501.0', null])
  })

  it('replaces a saved entry in place, puts a new one first, and drops one moved to another client', () => {
    const list = [activity({ wsid: 'A000001' }), activity({ wsid: 'A000002' })]
    expect(mergeSavedActivity(list, activity({ wsid: 'A000002', title: 'Changed' }), 'cl-306').map((entry) => entry.title)).toEqual(['Signed the engagement letter', 'Changed'])
    expect(mergeSavedActivity(list, activity({ wsid: 'NEW0001' }), 'cl-306').map((entry) => entry.wsid)).toEqual(['NEW0001', 'A000001', 'A000002'])
    expect(mergeSavedActivity(list, activity({ wsid: 'A000001', clientId: 'cl-501' }), 'cl-306').map((entry) => entry.wsid)).toEqual(['A000002'])
  })

  it('labels an entry with several types once, with every type (FB-0016)', () => {
    const row = ledgerRowFromActivity(activity({ subgroups: ['Notes', 'Tasks'] }), '306')
    expect(row).toMatchObject({ subgroups: ['Notes', 'Tasks'], kindLabel: 'Note · Task' })
    expect(ledgerContextLine(row)).toBe('Client 306 · Matter 306.1 · Note · Task · WSID AB12CD3')
    expect(renderToStaticMarkup(<WorkstreamActivityCards presentation="SingleLine" row={row} onSelect={noop} onTogglePresentation={noop} />)).toContain('title="Note · Task"')
    expect(taskProblemSentence('TASK_MATTER_NOT_FOR_CLIENT')).toContain('its task on the Tasks screen was not (TASK_MATTER_NOT_FOR_CLIENT)')
  })

  it('takes the first line as the title (160 characters) and one next step per line', () => {
    expect(titleFromNote('  First   line\nsecond')).toBe('First line')
    expect(titleFromNote('x'.repeat(200))).toHaveLength(160)
    expect(nextStepsFromText(' a \n\n b ')).toEqual(['a', 'b'])
  })
})

describe('client WorkStream ledger', () => {
  it('draws the header and the rows; its filters and the card are the shared screen parts now (web patch 706)', () => {
    const html = renderToStaticMarkup(<WorkstreamActivityLedger {...ledgerProps()} />)
    expect(html).toContain('data-kr-id="kr-workstream-activity-ledger"')
    expect(html).toContain('Client 306 WorkStream')
    expect(html).toContain('aria-label="2 visible activities"')
    expect(html).toContain('Called the bank')
    expect(html).toContain('306.0')
    expect(html).not.toContain('older entries exist')
    expect(html).not.toContain('>All activity</button>')
    expect(html).not.toContain('workstream-summary-toggle')
    expect(renderToStaticMarkup(<WorkstreamActivityLedger {...ledgerProps({ tourButton: <i>TOUR</i> })} />)).toContain('<i>TOUR</i>')
  })

  it('draws the tab as the Workstream section is: the filter row, the composer, the list, Entry Context (web patch 706)', () => {
    const html = renderToStaticMarkup(<ClientWorkstreamTab clientId="cl-306" clientNumber="306" displayName="Ann Example" matters={[matter('m0', '306.0', 'General')]} />)
    const order = ['data-kr-element="workstream-activity-filter"', 'data-kr-element="workstream-email"', 'data-kr-element="workstream-composer-area"', 'data-kr-id="kr-workstream-activity-ledger"', 'communication-attribution-panel"'].map((marker) => html.indexOf(marker))
    expect(order.every((place) => place > 0)).toBe(true)
    expect([...order].sort((left, right) => left - right)).toEqual(order)
    // One line an entry from the start; no Leads button; no practice band for an ordinary client.
    expect(html).toMatch(/aria-pressed="true"[^>]*data-kr-element="workstream-activity-collapsed-view"/)
    expect(html).not.toContain('workstream-activity-leads-filter')
    expect(html).not.toContain('client-workstream-practice-notice')
    // Lead and Internal stay in their places, greyed, with the reason in their tip; Client is the one lit.
    for (const owner of ['Lead', 'Internal']) expect(html).toMatch(new RegExp(`aria-disabled="true" aria-pressed="false"[^>]*data-kr-client-state="${owner}"[^>]*title="New entries here go to this client and its matters`))
    expect(html).toMatch(/<button aria-pressed="true"[^>]*data-kr-client-state="Client"/)
    expect(lockedContextMessage('Client', 'Cnt:306')).toBe('New entries here go to Client 306 and its matters. For a lead or an internal note, use the Workstream section.')
    expect(lockedContextMessage('Lead')).toContain('go to this lead')
  })

  it('starts a practice account with its entries shown (web patch 706)', () => {
    const html = renderToStaticMarkup(<ClientWorkstreamTab clientId="cl-901" clientNumber="901" displayName="Santa Clause" isPractice matters={[]} />)
    expect(html).toContain('data-kr-element="client-workstream-practice-notice"')
    expect(html).toContain('Its entries show here.')
    expect(html).toContain('More filters · 1')
    // That is this tab's All activity, so it is lit.
    expect(html).toMatch(/aria-pressed="true"[^>]*data-kr-workstream-activity-type="all"/)
  })

  it('says when older entries exist, and shows empty, loading and failed lists', () => {
    expect(renderToStaticMarkup(<WorkstreamActivityLedger {...ledgerProps({ hasMore: true })} />)).toContain('Showing the newest 2; older entries exist.')
    expect(renderToStaticMarkup(<WorkstreamActivityLedger {...ledgerProps({ rows: [] })} />)).toContain('No Workstream activity matches this filter.')
    expect(renderToStaticMarkup(<WorkstreamActivityLedger {...ledgerProps({ rows: [], emptyMessage: 'No entries fit these filters.' })} />)).toContain('No entries fit these filters.')
    expect(renderToStaticMarkup(<WorkstreamActivityLedger {...ledgerProps({ loading: true })} />)).toContain('Loading WorkStream...')
    const failed = renderToStaticMarkup(<WorkstreamActivityLedger {...ledgerProps({ error: 'WorkStream cannot be read or saved right now.' })} />)
    expect(failed).toContain('WorkStream cannot be read or saved right now.')
    expect(failed).toContain('Try again')
  })

  it('draws a row single line or expanded', () => {
    const row = ledgerRowFromActivity(activity(), '306')
    const single = renderToStaticMarkup(<WorkstreamActivityCards presentation="SingleLine" row={row} onSelect={noop} onTogglePresentation={noop} />)
    expect(single).toContain('data-kr-presentation="SingleLine"')
    expect(single).toContain('aria-label="Expand Signed the engagement letter"')
    expect(single).not.toContain('Scanned to the file.</span>')
    const expanded = renderToStaticMarkup(<WorkstreamActivityCards presentation="Expanded" row={row} selected onSelect={noop} onTogglePresentation={noop} />)
    expect(expanded).toContain('aria-label="Collapse Signed the engagement letter"')
    expect(expanded).toContain('aria-pressed="true"')
  })

  it('opens the person of a row, shows an AI entry\'s link count, and carries its WSID for its chips (web patch 706)', () => {
    const row = ledgerRowFromActivity(activity({ assigneeUserId: 'u-dan', aiLinks: [{ kind: 'doc', address: 'https://docs.google.com/document/d/1', host: 'docs.google.com', label: 'Deed draft' }] }), '306')
    expect(row.actorUserId).toBe('u-dan')
    const html = renderToStaticMarkup(<WorkstreamActivityCards presentation="SingleLine" row={row} onOpenPerson={noop} onSelect={noop} onTogglePresentation={noop} />)
    expect(html).toContain('data-kr-wsid="AB12CD3"')
    expect(html).toContain('data-kr-element="workstream-activity-card-person"')
    expect(html).toContain('1 link')
    // Nobody to open: the name is plain words.
    expect(renderToStaticMarkup(<WorkstreamActivityCards presentation="SingleLine" row={row} onSelect={noop} onTogglePresentation={noop} />)).not.toContain('workstream-activity-card-person')
  })

  it('draws an expanded row with the full view in place: the pencil, no pop-up (web patch 596)', () => {
    const row = ledgerRowFromActivity(activity(), '306')
    const inPlace = renderToStaticMarkup(
      <WorkstreamEntryDialog activity={row.activity} assigneeOptions={[]} canDelete={false} clientNumber="306" contacts={[]} inline onClose={noop} onUpdate={async () => undefined} />,
    )
    expect(inPlace).toContain('data-kr-id="workstream-entry-inline-AB12CD3"')
    expect(inPlace).toContain('role="region"')
    expect(inPlace).not.toContain('workstream-summary-edit-dialog')
    expect(inPlace).not.toContain('aria-modal')
    expect(inPlace).toContain('data-kr-element="workstream-edit-pencil"')
    expect(inPlace).toContain('<li>Send the intake form</li>')
    // Billing note (web patch 615): only where a client is given (the client's tab).
    expect(inPlace).not.toContain('workstream-billing-note')
    const billable = renderToStaticMarkup(
      <WorkstreamEntryDialog activity={row.activity} assigneeOptions={[]} billingNoteClientId="cl-306" canDelete={false} clientNumber="306" contacts={[]} inline onClose={noop} onUpdate={async () => undefined} />,
    )
    expect(billable).toContain('data-kr-action="workstream-billing-note"')
    // The pencil's way in: straight to the editor, in place.
    const editing = renderToStaticMarkup(
      <WorkstreamEntryDialog activity={row.activity} assigneeOptions={[]} canDelete={false} clientNumber="306" contacts={[]} inline startEditing onClose={noop} onUpdate={async () => undefined} />,
    )
    expect(editing).toContain('data-kr-element="workstream-edit-editor"')
    expect(editing).not.toContain('workstream-edit-pencil')
    // The row draws what it is given under its line, and keeps the line to the title.
    const card = renderToStaticMarkup(<WorkstreamActivityCards expandedContent={<p>FULL VIEW</p>} presentation="Expanded" row={row} onSelect={noop} onTogglePresentation={noop} />)
    expect(card).toContain('data-kr-element="workstream-activity-card-expanded"')
    expect(card).toContain('<p>FULL VIEW</p>')
    expect(card).not.toContain('Scanned to the file.</span>')
    // Folded, nothing in place.
    expect(renderToStaticMarkup(<WorkstreamActivityCards expandedContent={<p>FULL VIEW</p>} presentation="SingleLine" row={row} onSelect={noop} onTogglePresentation={noop} />)).not.toContain('FULL VIEW')
  })

  it('names the matter once in the full view, on its context line (web patch 597)', () => {
    const row = ledgerRowFromActivity(activity(), '306')
    const inPlace = renderToStaticMarkup(
      <WorkstreamEntryDialog activity={row.activity} assigneeOptions={[]} canDelete={false} clientNumber="306" contacts={[]} inline onClose={noop} onUpdate={async () => undefined} />,
    )
    expect(inPlace).toContain('Matter 306.1 Estate plan')
    // Named once to the eye (the matter is a link since web patch 625, so its tip names it too).
    expect(inPlace.replace(/<[^>]+>/g, '').match(/306\.1/g)).toHaveLength(1)
  })

  it('shows Comments where "Next things to do" was, and keeps older next steps readable (web patch 598)', () => {
    const fresh = renderToStaticMarkup(
      <WorkstreamEntryDialog activity={activity({ nextSteps: [] })} assigneeOptions={[]} canDelete={false} clientNumber="306" contacts={[]} inline onClose={noop} onUpdate={async () => undefined} />,
    )
    expect(fresh).not.toContain('Next things to do')
    expect(fresh).not.toContain('Next steps')
    expect(fresh).toContain('data-kr-element="workstream-comments"')
    expect(fresh).toContain('No comments yet.')
    expect(fresh).toContain('aria-label="Write a comment"')
    expect(fresh).toContain('data-kr-element="workstream-comment-add"')
    // An older entry's steps stay shown; an entry with comments reads them (the spinner while it does).
    const older = renderToStaticMarkup(
      <WorkstreamEntryDialog activity={activity({ commentCount: 2 })} assigneeOptions={[]} canDelete={false} clientNumber="306" contacts={[]} inline onClose={noop} onUpdate={async () => undefined} />,
    )
    expect(older).toContain('>Next steps</p>')
    expect(older).toContain('<li>Send the intake form</li>')
    expect(older).toContain('Comments (2)')
    expect(older).toContain('Loading comments...')
    // The editor has no next steps field now.
    const editing = renderToStaticMarkup(
      <WorkstreamEntryDialog activity={activity()} assigneeOptions={[]} canDelete={false} clientNumber="306" contacts={[]} inline startEditing onClose={noop} onUpdate={async () => undefined} />,
    )
    expect(editing).not.toContain('workstream-editor-next-steps-row')
    expect(editing).not.toContain('data-kr-element="workstream-comments"')
  })

  it('indents the comments and gives only their writer the pencil and wastebasket (web patch 599)', () => {
    const comments = [
      { id: 'wsc_mine', userId: 'u-dan', authorLabel: 'Dan Krueger', body: 'Called back.', createdAt: '2026-11-30T15:00:00.000Z', updatedAt: '2026-11-30T15:05:00.000Z', byViewer: true },
      { id: 'wsc_other', userId: 'u-sam', authorLabel: 'Sam Staff', body: 'Thanks.', createdAt: '2026-11-30T15:10:00.000Z', updatedAt: null, byViewer: false },
    ]
    const html = renderToStaticMarkup(<WorkstreamComments commentCount={2} initialComments={comments} wsid="AB12CD3" />)
    // Indented under the note with a guide line, each comment on the raised surface.
    expect(html).toContain('ml-[16px]')
    expect(html).toContain('border-l-2')
    expect(html).toContain('Comments (2)')
    expect(html.match(/data-kr-element="workstream-comment"/g)).toHaveLength(2)
    expect(html.match(/data-kr-element="workstream-comment-edit"/g)).toHaveLength(1)
    expect(html.match(/data-kr-element="workstream-comment-delete"/g)).toHaveLength(1)
    // The tools sit on the writer's own comment only.
    const mine = html.slice(html.indexOf('data-kr-record-id="wsc_mine"'), html.indexOf('data-kr-record-id="wsc_other"'))
    expect(mine).toContain('aria-label="Edit your comment"')
    expect(mine).toContain('aria-label="Delete your comment"')
    expect(commentTimeLabel(comments[0]!)).toContain('· edited')
    expect(commentTimeLabel(comments[1]!)).not.toContain('edited')
    expect(html).not.toContain('Loading comments...')
  })

  it('marks a row that has comments, folded or expanded, and the side card counts them (web patch 598)', () => {
    const commented = ledgerRowFromActivity(activity({ commentCount: 3 }), '306')
    const folded = renderToStaticMarkup(<WorkstreamActivityCards presentation="SingleLine" row={commented} onSelect={noop} onTogglePresentation={noop} />)
    expect(folded).toContain('data-kr-element="workstream-comment-badge"')
    expect(folded).toContain('title="3 comments"')
    const expanded = renderToStaticMarkup(<WorkstreamActivityCards presentation="Expanded" row={commented} onSelect={noop} onTogglePresentation={noop} />)
    expect(expanded).toContain('title="3 comments"')
    const none = renderToStaticMarkup(<WorkstreamActivityCards presentation="SingleLine" row={ledgerRowFromActivity(activity(), '306')} onSelect={noop} onTogglePresentation={noop} />)
    expect(none).not.toContain('workstream-comment-badge')
    const card = renderToStaticMarkup(<WorkstreamSummaryCard row={commented} onShowInPlace={noop} />)
    expect(card).toContain('3 comments')
    expect(card).toContain('Read comments')
    expect(renderToStaticMarkup(<WorkstreamSummaryCard row={ledgerRowFromActivity(activity(), '306')} onShowInPlace={noop} />)).not.toContain('workstream-summary-comments')
  })

  it('draws the detail card with the matter, next steps and who recorded it', () => {
    const html = renderToStaticMarkup(
      <WorkstreamSummaryCard row={ledgerRowFromActivity(activity(), '306')} onShowInPlace={noop} />,
    )
    expect(html).toContain('data-kr-element="workstream-summary-card"')
    expect(html).toContain('306.1 · Estate plan')
    expect(html).toContain('<li>Send the intake form</li>')
    expect(html).toContain('by Dan Krueger')
    // The feed's own tools (web patch 706); Reassign and + Task only where the screen handles them.
    for (const tool of ['reply', 'open', 'edit']) expect(html).toContain(`data-kr-element="communication-entry-${tool}"`)
    expect(html).not.toContain('communication-entry-reassign')
    expect(renderToStaticMarkup(<WorkstreamSummaryCard row={ledgerRowFromActivity(activity({ tasks: [] }), '306')} onAddTask={noop} onReassign={noop} onShowInPlace={noop} />)).toMatch(/communication-entry-add-task.*communication-entry-reassign/)
    expect(html).not.toContain('workstream-summary-task')
    // An entry with a task names it (FB-0017).
    const withTask = renderToStaticMarkup(
      <WorkstreamSummaryCard row={ledgerRowFromActivity(activity({ subgroups: ['Notes', 'Tasks'], taskId: 'T4K9QWS' }), '306')} onShowInPlace={noop} />,
    )
    expect(withTask).toContain('>Task #T4K9QWS</button>')
  })

  it('names the first type by priority in full and the others as letters, every type on hover (web patch 571)', () => {
    const row = ledgerRowFromActivity(activity({ subgroups: ['Notes', 'Tasks', 'Emails', 'PhoneCalls'] }), '306')
    expect(row.subgroups).toEqual(['PhoneCalls', 'Emails', 'Notes', 'Tasks'])
    const cell = renderToStaticMarkup(<WorkstreamKindCell className="kind" types={row.subgroups} />)
    expect(cell).toContain('title="Phone call · Email Note · Note · Task"')
    expect(cell).toContain('>Phone Call</span>')
    expect(cell.match(/data-kr-workstream-activity-type="(\w+)"/g)).toEqual(['data-kr-workstream-activity-type="Emails"', 'data-kr-workstream-activity-type="Notes"', 'data-kr-workstream-activity-type="Tasks"'])
    expect(cell).toContain('>E</span>')
    const note = renderToStaticMarkup(<WorkstreamKindCell className="kind" types={['ReceivedFiles', 'WIP']} />)
    expect(note).toContain('>Received</span>')
    expect(note).toContain('>W</span>')
    expect([rowMatchesFilter(row, []), rowMatchesFilter(row, ['Tasks']), rowMatchesFilter(row, ['WIP']), rowMatchesFilter(row, ['WIP', 'Notes'])]).toEqual([true, true, false, true])
  })

  it('draws the context line with the client and the task as code links and the types as chips', () => {
    const row = ledgerRowFromActivity(activity({ subgroups: ['Notes', 'Tasks'], taskId: 'T4K9QWS' }), '306')
    const html = renderToStaticMarkup(<WorkstreamContextLine className="line" row={row} />)
    expect(html).toContain('data-kr-code-kind="client"')
    expect(html).toContain('>Client 306</button>')
    expect(html).toContain('data-kr-code-kind="task"')
    expect(html).toContain('>Task #T4K9QWS</button>')
    expect(html).toContain('data-kr-element="workstream-type-tags"')
    expect(html).toContain('WSID AB12CD3')
  })

  it('draws the SHOW buttons with the shared type buttons: icons, several at once, one color set each (web patch 596)', () => {
    const html = renderToStaticMarkup(<CommunicationActivityFilters collapsedView selectedActivityTypes={['Tasks', 'Notes']} onChangeActivityTypes={noop} onToggleCollapsedView={noop} />)
    expect(html).toMatch(/aria-pressed="true" class="[^"]*bg-\(--CommunicationTasksFill\)[^"]*" data-kr-element="workstream-activity-filter" data-kr-workstream-activity-type="Tasks"/)
    expect(html).toMatch(/aria-pressed="true" class="[^"]*bg-\(--CommunicationNotesFill\)[^"]*" data-kr-element="workstream-activity-filter" data-kr-workstream-activity-type="Notes"/)
    expect(html).toMatch(/aria-pressed="false" class="[^"]*" data-kr-element="workstream-activity-filter" data-kr-workstream-activity-type="all"/)
    expect(html).toContain('<svg')
    // The pressed All: its own readable colors, never the muted text beside them.
    const all = renderToStaticMarkup(<CommunicationActivityFilters collapsedView selectedActivityTypes={[]} onChangeActivityTypes={noop} onToggleCollapsedView={noop} />)
    const allButton = /<button aria-pressed="true" class="([^"]*)" data-kr-element="workstream-activity-filter" data-kr-workstream-activity-type="all"/.exec(all)?.[1] ?? ''
    expect(allButton).toContain('text-(color:--CommunicationAllText)')
    expect(allButton).not.toContain('text-muted')
  })
})

describe('LeadStream on a client (docs/28, web patch 723)', () => {
  const fromLead = activity({ id: 'wsa_9', wsid: 'LD00001', clientId: null, clientNumber: null, clientDisplayName: null, matterId: null, matterNumber: null, matterTitle: null, leadId: 'lead_7', lcid: 'L007' })

  it('knows an entry that stayed with the lead, and shows the lead in place of a matter', () => {
    expect(isLeadStreamEntry(fromLead)).toBe(true)
    expect(isLeadStreamEntry(activity())).toBe(false)
    // An entry written for a client while a proposal is out is a WorkStream entry, whatever lead it names.
    expect(isLeadStreamEntry(activity({ leadId: 'lead_7', lcid: 'L007' }))).toBe(false)
    expect(ledgerRowFromActivity(fromLead, '306').matterNumber).toBe('L007')
  })

  it("reads the lead's code from the client's first entry only", () => {
    expect(convertedLeadCode(activity({ title: 'Lead L114 converted to a client' }))).toBe('L114')
    expect(convertedLeadCode(activity({ title: 'Lead L114 converted to a client soon' }))).toBeNull()
    expect(convertedLeadCode({ ...fromLead, title: 'Lead L114 converted to a client' })).toBeNull()
  })

  it('keeps a saved lead entry only in the list of the client whose lead it is', () => {
    expect(mergeSavedActivity([fromLead], { ...fromLead, title: 'Changed' }, 'cl-306').map((entry) => entry.title)).toEqual(['Changed'])
    expect(mergeSavedActivity([], fromLead, 'cl-306')).toEqual([])
  })

  it('draws the toggle with its count, pressed when shown and off when there is nothing', () => {
    const draw = (shown: boolean, count: number) => renderToStaticMarkup(<CommunicationActivityFilters collapsedView leadStream={{ shown, count, onToggle: noop }} selectedActivityTypes={[]} onChangeActivityTypes={noop} onToggleCollapsedView={noop} />)
    expect(draw(true, 3)).toMatch(/<button aria-pressed="true"[^>]*>LeadStream 3</)
    expect(draw(false, 3)).toMatch(/<button aria-pressed="false"[^>]*>LeadStream 3</)
    expect(draw(true, 0)).toMatch(/<button aria-pressed="false"[^>]*disabled=""[^>]*>LeadStream</)
  })
})

describe('the entry dialog asks before throwing away a change (web patch 592)', () => {
  const start = { editing: true, editorDirty: false, title: 'Deed call', startTitle: 'Deed call', types: ['PhoneCalls'], startTypes: ['PhoneCalls'] }
  it('has nothing to ask while unchanged, or while only viewing', () => {
    expect(workstreamEntryChanged(start)).toBe(false)
    expect(workstreamEntryChanged({ ...start, editing: false, editorDirty: true })).toBe(false)
    expect(workstreamEntryChanged({ ...start, title: 'Deed call  ' })).toBe(false)
  })
  it('asks after a change to the note, the title, or the types', () => {
    expect(workstreamEntryChanged({ ...start, editorDirty: true })).toBe(true)
    expect(workstreamEntryChanged({ ...start, title: 'Deed call back' })).toBe(true)
    expect(workstreamEntryChanged({ ...start, types: ['PhoneCalls', 'Tasks'] })).toBe(true)
  })
})
