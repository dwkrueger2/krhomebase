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
import WorkstreamContextLine from './components/WorkstreamContextLine.client'
import { WorkstreamKindCell } from './components/WorkstreamTypeTags.client'
import WorkstreamActivityLedger, { type WorkstreamActivityLedgerProps } from './components/WorkstreamActivityLedger.client'
import WorkstreamMoreFilters from './components/WorkstreamMoreFilters.client'
import { NO_MORE_FILTERS } from './workstreamFilters'
import WorkstreamSummaryCard from './components/WorkstreamSummaryCard.client'
import WorkstreamComments, { commentTimeLabel } from './components/WorkstreamComments.client'
import { taskProblemSentence } from './components/ClientWorkstreamTab.client'
import WorkstreamEntryDialog, { workstreamEntryChanged } from './components/WorkstreamEntryDialog.client'
import { generalMatterNumber, ledgerContextLine, ledgerRowFromActivity, mergeSavedActivity, nextStepsFromText, rowMatchesFilter, titleFromNote } from './workstreamLedgerRows'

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
    filter: [],
    onFilterChange: noop,
    selectedId: null,
    onSelect: noop,
    presentation: 'SingleLine',
    onPresentationChange: noop,
    presentationOverrides: {},
    onToggleRow: noop,
    loading: false,
    error: null,
    onRetry: noop,
    hasMore: false,
    loadingMore: false,
    onLoadMore: noop,
    onAdd: noop,
    onEmail: noop,
    renderDetail: (row) => <p>Detail of {row.id}</p>,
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
  it('draws the header, the filters, the actions, the rows and the first row\'s detail', () => {
    const html = renderToStaticMarkup(<WorkstreamActivityLedger {...ledgerProps()} />)
    expect(html).toContain('data-kr-id="kr-workstream-activity-ledger"')
    expect(html).toContain('Client 306 WorkStream')
    expect(html).toContain('>All activity</button>')
    expect(html).toContain('>Work in progress</button>')
    expect(html).toContain('+ AddActivity')
    expect(html).toContain('data-kr-element="workstream-email"')
    expect(html).toContain('aria-label="2 visible activities"')
    expect(html).toContain('Called the bank')
    expect(html).toContain('306.0')
    expect(html).toContain('Detail of AB12CD3')
    expect(html).not.toContain('older entries exist')
    // The detail card starts shown, with the tab that slides it out to the right (web patch 554).
    expect(html).toContain('data-kr-state="shown"')
    expect(html).toMatch(/aria-expanded="true"[^>]*data-kr-element="workstream-summary-toggle"/)
  })

  it('says when older entries exist, and shows empty, loading and failed lists', () => {
    expect(renderToStaticMarkup(<WorkstreamActivityLedger {...ledgerProps({ hasMore: true })} />)).toContain('Showing the newest 2; older entries exist.')
    expect(renderToStaticMarkup(<WorkstreamActivityLedger {...ledgerProps({ rows: [] })} />)).toContain('No Workstream activity matches this filter.')
    // FB-0030: More filters follow the SHOW buttons, and All is not lit while one is on.
    const filtered = renderToStaticMarkup(<WorkstreamActivityLedger {...ledgerProps({ moreFilters: <WorkstreamMoreFilters filters={{ ...NO_MORE_FILTERS, matterId: 'm1' }} matters={[{ id: 'm1', number: '107.1', title: 'Deed' }]} staff={[]} onChange={() => {}} />, unfiltered: false })} />)
    expect(filtered).toContain('More filters · 1')
    expect(filtered).toMatch(/aria-pressed="false"[^>]*>All/)
    expect(renderToStaticMarkup(<WorkstreamActivityLedger {...ledgerProps({ loading: true })} />)).toContain('Loading WorkStream...')
    const failed = renderToStaticMarkup(<WorkstreamActivityLedger {...ledgerProps({ error: 'WorkStream cannot be read or saved right now.' })} />)
    expect(failed).toContain('WorkStream cannot be read or saved right now.')
    expect(failed).toContain('Try again')
    expect(renderToStaticMarkup(<WorkstreamActivityLedger {...ledgerProps({ onAdd: undefined, onEmail: undefined })} />)).not.toContain('+ AddActivity')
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
    // The card beside the list has it too.
    expect(renderToStaticMarkup(<WorkstreamSummaryCard billingNoteClientId="cl-306" row={row} onShowInPlace={noop} />)).toContain('data-kr-action="workstream-billing-note"')
    expect(renderToStaticMarkup(<WorkstreamSummaryCard row={row} onShowInPlace={noop} />)).not.toContain('workstream-billing-note')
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
    expect(renderToStaticMarkup(<WorkstreamSummaryCard row={ledgerRowFromActivity(activity(), '306')} onShowInPlace={noop} />)).toContain('Add a comment')
  })

  it('steps the side card aside while an entry is open in its row (web patch 597)', () => {
    const rows = [ledgerRowFromActivity(activity(), '306')]
    const shown = renderToStaticMarkup(<WorkstreamActivityLedger {...ledgerProps({ rows, renderExpanded: () => <p>FULL VIEW</p> })} />)
    expect(shown).toContain('data-kr-element="workstream-summary-panel"')
    const open = renderToStaticMarkup(<WorkstreamActivityLedger {...ledgerProps({ rows, presentationOverrides: { AB12CD3: 'Expanded' }, renderExpanded: () => <p>FULL VIEW</p> })} />)
    expect(open).toContain('<p>FULL VIEW</p>')
    expect(open).not.toContain('data-kr-element="workstream-summary-panel"')
  })

  it('draws the detail card with the matter, next steps and who recorded it', () => {
    const html = renderToStaticMarkup(
      <WorkstreamSummaryCard row={ledgerRowFromActivity(activity(), '306')} onShowInPlace={noop} />,
    )
    expect(html).toContain('data-kr-element="workstream-summary-card"')
    expect(html).toContain('306.1 · Estate plan')
    expect(html).toContain('<li>Send the intake form</li>')
    expect(html).toContain('by Dan Krueger')
    expect(html).toContain('Open full view')
    expect(html).toContain('Edit note')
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
    const html = renderToStaticMarkup(<WorkstreamActivityLedger {...ledgerProps({ filter: ['Tasks', 'Notes'] })} />)
    expect(html).toMatch(/aria-pressed="true" class="[^"]*bg-\(--CommunicationTasksFill\)[^"]*" data-kr-element="workstream-activity-filter" data-kr-workstream-activity-type="Tasks"/)
    expect(html).toMatch(/aria-pressed="true" class="[^"]*bg-\(--CommunicationNotesFill\)[^"]*" data-kr-element="workstream-activity-filter" data-kr-workstream-activity-type="Notes"/)
    expect(html).toMatch(/aria-pressed="false" class="[^"]*" data-kr-element="workstream-activity-filter" data-kr-workstream-activity-type="all"/)
    expect(html).toContain('<svg')
    // The pressed All: its own readable colors, never the muted text beside them.
    const all = renderToStaticMarkup(<WorkstreamActivityLedger {...ledgerProps({ filter: [] })} />)
    const allButton = /<button aria-pressed="true" class="([^"]*)" data-kr-element="workstream-activity-filter" data-kr-workstream-activity-type="all"/.exec(all)?.[1] ?? ''
    expect(allButton).toContain('text-(color:--CommunicationAllText)')
    expect(allButton).not.toContain('text-muted')
  })
})
describe('the entry dialog asks before throwing away a change (web patch 592)', () => {
  const start = { editing: true, editorDirty: false, title: 'Deed call', startTitle: 'Deed call', types: ['PhoneCalls'], startTypes: ['PhoneCalls'], matterId: '', startMatterId: '' }
  it('has nothing to ask while unchanged, or while only viewing', () => {
    expect(workstreamEntryChanged(start)).toBe(false)
    expect(workstreamEntryChanged({ ...start, editing: false, editorDirty: true })).toBe(false)
    expect(workstreamEntryChanged({ ...start, title: 'Deed call  ' })).toBe(false)
  })
  it('asks after a change to the note, the title, the types or the matter of a new entry', () => {
    expect(workstreamEntryChanged({ ...start, editorDirty: true })).toBe(true)
    expect(workstreamEntryChanged({ ...start, title: 'Deed call back' })).toBe(true)
    expect(workstreamEntryChanged({ ...start, types: ['PhoneCalls', 'Tasks'] })).toBe(true)
    expect(workstreamEntryChanged({ ...start, matterId: 'm-2', startMatterId: 'm-1' })).toBe(true)
  })
})
