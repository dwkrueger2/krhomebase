// file: apps/web/features/tasks/tasks.test.tsx
/**
 * Tasks screen (plan 10, stage 5): the pure helpers in `taskRows.ts` (labels, the display id, the overdue rule,
 * assignee initials, the client and matter cell, paging joins, the "more exist" line, the create and change bodies
 * against the contract), the date groups, order, search and quick dates in `taskGroups.ts` (web patch 626), the error sentences, and first draws rendered to text with `react-dom/server` of the ledger
 * (rows, empty, loading, failure, the "more exist" line), the detail card, the panel from a given first page, and the
 * New task form. Every save goes to the live database, so nothing here calls the
 * API. Made-up people only.
 *
 * Run: pnpm --dir apps/web exec vitest run features/tasks
 */

import { TaskCreateBody, TaskUpdateBody, type Task, type WorkstreamAssignee } from '@krhomebase/contracts'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { TASK_ERROR_SENTENCES } from '@/features/tasks/api.client'
import TaskDetailCard from '@/features/tasks/components/TaskDetailCard.client'
import { TaskDescriptionText } from '@/features/tasks/components/TaskDescription.client'
import TaskCreateCard from '@/features/tasks/components/TaskCreateCard.client'
import TaskLedger, { type TaskLedgerProps } from '@/features/tasks/components/TaskLedger.client'
import TasksPanel from '@/features/tasks/components/TasksPanel.client'
import { typedChanges } from '@/features/tasks/useTaskCard.client'
import { announceTaskChange, onTaskChanged } from '@/features/tasks/taskChanges'
import { addDays, crossesDone, dueChoices, dueGroup, filterTasks, groupTasks, isWholeDate, peopleOn, shortDue } from '@/features/tasks/taskGroups'
import {
  appendTasks,
  assigneeInitials,
  assigneesShortLabel,
  draftFromTask,
  emptyTaskDraft,
  emptyTasksMessage,
  matterChoices,
  moreTasksLine,
  parseBillingValue,
  taskBillingStatusLabel,
  taskClientMatterNumber,
  taskCreateBody,
  taskDisplayId,
  taskDraftProblem,
  taskDueInfo,
  taskPriorityLabel,
  taskDescriptionParts,
  taskStatusLabel,
  taskUpdateBody,
  toggleAssignee,
  upsertTask,
} from '@/features/tasks/taskRows'

const TODAY = '2026-11-13'

const task = (id: string, title: string, extra: Partial<Task> = {}): Task => ({
  id,
  title,
  description: null,
  typeLabel: null,
  status: 'open',
  priority: 'normal',
  clientId: null,
  clientNumber: null,
  clientDisplayName: null,
  matterId: null,
  matterNumber: null,
  matterTitle: null,
  assignees: [],
  assignedByUserId: 'u1',
  supervisorUserId: null,
  supervisorLabel: null,
  billingValue: null,
  billingStatus: 'not_ready',
  billingDescription: null,
  dueDate: null,
  completedAt: null,
  createdByUserId: 'u1',
  createdByLabel: 'Dan Example',
  createdAt: '2026-11-10T15:00:00.000Z',
  updatedAt: null,
  ...extra,
})

const TASKS = [
  task('ABC1234', 'File the deed', {
    dueDate: '2026-11-10',
    priority: 'urgent',
    clientId: 'cl_306',
    clientNumber: '306',
    clientDisplayName: 'Ann Example',
    matterId: 'mat_1',
    matterNumber: '306.1',
    matterTitle: 'Estate plan',
    assignees: [
      { userId: 'u1', label: 'Dan Example', staffCode: 'DE1' },
      { userId: 'u2', label: 'Ann Kim', staffCode: null },
    ],
    supervisorUserId: 'u3',
    supervisorLabel: 'Sam Lead',
    billingValue: 1250,
    billingStatus: 'ready',
    billingDescription: 'Deed recording',
    description: 'Record at the county.\nCall the client after.',
  }),
  task('DEF5678', 'Call the bank', { dueDate: '2026-11-13', status: 'in_progress', clientId: 'cl_307', clientNumber: '307', clientDisplayName: 'Bo Example' }),
  task('GHI9012', 'Old finished task', { dueDate: '2026-10-01', status: 'completed', completedAt: '2026-10-02T12:00:00.000Z' }),
  task('JKL3456', 'Someday', {}),
]

const STAFF: WorkstreamAssignee[] = [
  { id: 'u1', label: 'DK - Dan Example', displayName: 'Dan Example', staffCode: 'DK' },
  { id: 'u2', label: 'AK - Ann Kim', displayName: 'Ann Kim', staffCode: 'AK' },
  { id: 'u3', label: 'SL - Sam Lead', displayName: 'Sam Lead', staffCode: 'SL' },
]

describe('labels and the display id', () => {
  it('reads the plain labels', () => {
    expect(taskStatusLabel('in_progress')).toBe('In progress')
    expect(taskPriorityLabel('urgent')).toBe('Urgent')
    expect(taskBillingStatusLabel('not_billable')).toBe('Not billable')
  })

  it('writes the id as people write it in text (D21)', () => {
    expect(taskDisplayId(TASKS[0]!)).toBe('Task #ABC1234')
  })

  it('shows the matter number, else the client number, else Firm task', () => {
    expect(taskClientMatterNumber(TASKS[0]!)).toBe('306.1')
    expect(taskClientMatterNumber(TASKS[1]!)).toBe('307')
    expect(taskClientMatterNumber(TASKS[3]!)).toBe('Firm task')
  })

  it('shows the entry a description names as one small link: "From WorkStream (#SHZ7GWE.)" (web patch 571)', () => {
    expect(taskDescriptionParts('From WorkStream entry WS #SHZ7GWE.')).toEqual([{ text: 'From WorkStream ' }, { wsid: 'SHZ7GWE', label: '(#SHZ7GWE.)' }])
    expect(taskDescriptionParts('Call first. See WS #AB12CD3 too')).toEqual([{ text: 'Call first. See ' }, { wsid: 'AB12CD3', label: 'WS #AB12CD3' }, { text: ' too' }])
    expect(taskDescriptionParts('No entry here.')).toEqual([{ text: 'No entry here.' }])
  })

  it('makes initials from names and staff labels', () => {
    expect(assigneeInitials('Dan Example')).toBe('DE')
    expect(assigneeInitials('DK - Dan Example')).toBe('DE')
    expect(assigneeInitials('ann@example.com')).toBe('A')
    expect(assigneesShortLabel(TASKS[0]!)).toBe('DE1 AK')
    expect(assigneesShortLabel(TASKS[3]!)).toBe('—')
  })
})

describe('the overdue rule', () => {
  it('flags a past due date on a task that is not completed or cancelled', () => {
    expect(taskDueInfo(TASKS[0]!, TODAY)).toEqual({ label: '11/10/2026', overdue: true })
  })

  it('does not flag a task due today, a closed task, or one with no due date', () => {
    expect(taskDueInfo(TASKS[1]!, TODAY).overdue).toBe(false)
    expect(taskDueInfo(TASKS[2]!, TODAY).overdue).toBe(false)
    expect(taskDueInfo({ ...TASKS[0]!, status: 'cancelled' }, TODAY).overdue).toBe(false)
    expect(taskDueInfo(TASKS[3]!, TODAY)).toEqual({ label: 'No due date', overdue: false })
  })
})

describe('lists and paging', () => {
  it('joins pages without repeats, in the API order', () => {
    expect(appendTasks(TASKS.slice(0, 2), TASKS.slice(1)).map((item) => item.id)).toEqual(['ABC1234', 'DEF5678', 'GHI9012', 'JKL3456'])
  })

  it('puts a saved task in place, or first when it is new, without re-sorting', () => {
    expect(upsertTask(TASKS, { ...TASKS[1]!, title: 'Called' })[1]?.title).toBe('Called')
    expect(upsertTask(TASKS.slice(1), TASKS[0]!)[0]?.id).toBe('ABC1234')
  })

  it('says when more tasks exist (D10), and words the empty list by filter', () => {
    expect(moreTasksLine(50, true)).toBe('The first 50 tasks were read; more exist.')
    expect(moreTasksLine(50, false)).toBe('')
    expect(emptyTasksMessage('mine', 'open')).toBe('No open tasks are assigned to you.')
    expect(emptyTasksMessage('everyone', 'done')).toBe('No finished tasks match this filter.')
    expect(emptyTasksMessage('mine', 'open', true)).toBe('No open tasks match the search.')
  })

  it('puts the .0 matter first among the choices', () => {
    const matter = (id: string, matterNumber: string, title: string) => ({ id, matterNumber, title }) as Parameters<typeof matterChoices>[0][number]
    expect(matterChoices([matter('m2', '306.2', 'Probate'), matter('m0', '306.0', 'Client General Matters'), matter('m1', '306.1', 'Estate plan')]).map((choice) => choice.label)).toEqual(['306.0 · Client General Matters', '306.1 · Estate plan', '306.2 · Probate'])
  })
})

describe('date groups, search and quick dates (web patch 626)', () => {
  // TODAY, Nov 13, 2026, is a Friday; the week ends on Saturday the 14th.
  it('puts each due date in its group', () => {
    expect([dueGroup('2026-11-12', TODAY), dueGroup(TODAY, TODAY), dueGroup('2026-11-14', TODAY), dueGroup('2026-11-15', TODAY), dueGroup(null, TODAY)]).toEqual(['overdue', 'today', 'week', 'later', 'none'])
    expect(dueGroup('2026-11-16', '2026-11-15')).toBe('week')
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
  })

  it('orders the groups and the rows in them, and leaves empty groups out', () => {
    const groups = groupTasks([task('LOW0001', 'Low', { dueDate: TODAY, priority: 'low' }), task('URG0001', 'Urgent', { dueDate: TODAY, priority: 'urgent' }), ...TASKS.filter((item) => item.status !== 'completed')], TODAY)
    expect(groups.map((group) => group.label)).toEqual(['Overdue', 'Today', 'No date'])
    expect(groups[1]!.tasks.map((item) => item.id)).toEqual(['URG0001', 'DEF5678', 'LOW0001'])
    const done = groupTasks([task('OLD0001', 'Old', { status: 'completed', completedAt: '2026-10-01T00:00:00.000Z' }), task('NEW0001', 'New', { status: 'completed', completedAt: '2026-11-01T00:00:00.000Z' })], TODAY, true)
    expect(done.map((group) => [group.label, group.tasks.map((item) => item.id)])).toEqual([['Done', ['NEW0001', 'OLD0001']]])
    expect(groupTasks([], TODAY, true)).toEqual([])
  })

  it('finds tasks by person, client and every typed word', () => {
    const found = (filter: Partial<Parameters<typeof filterTasks>[1]>) => filterTasks(TASKS, { assigneeUserId: null, clientId: null, text: '', ...filter }).map((item) => item.id)
    expect(found({})).toHaveLength(4)
    expect(found({ assigneeUserId: 'u2' })).toEqual(['ABC1234'])
    expect(found({ clientId: 'cl_307' })).toEqual(['DEF5678'])
    expect(found({ text: 'ann estate' })).toEqual(['ABC1234'])
    expect(found({ text: '#def5678' })).toEqual(['DEF5678'])
    expect(found({ text: 'deed bank' })).toEqual([])
    const lead = task('LEA0001', 'Send the intake form', { entry: { wsid: 'WSL0001', taskCount: 1, leadId: 'lead_1', lcid: 'L007', leadName: 'Lee Lead' } })
    const owned = (owner: 'client' | 'lead' | 'firm' | null) => filterTasks([...TASKS, lead], { assigneeUserId: null, clientId: null, owner, text: '' }).map((item) => item.id)
    expect(owned('client')).toEqual(['ABC1234', 'DEF5678'])
    expect(owned('lead')).toEqual(['LEA0001'])
    expect(owned('firm')).toEqual(['GHI9012', 'JKL3456'])
    expect(owned(null)).toHaveLength(5)
    expect(filterTasks([...TASKS, lead], { assigneeUserId: null, clientId: null, text: 'lee l007' })).toEqual([lead])
    expect(taskClientMatterNumber(lead)).toBe('L007')
    expect(peopleOn(TASKS, 'u1')).toEqual([{ userId: 'u2', label: 'Ann Kim' }])
  })

  it('offers the quick dates and shows a short one', () => {
    expect(dueChoices(TODAY).map((choice) => choice.date)).toEqual(['2026-11-13', '2026-11-14', '2026-11-16'])
    expect(dueChoices('2026-11-16')[2]!.date).toBe('2026-11-23')
    expect(dueChoices('2026-11-15')[2]!.date).toBe('2026-11-16')
    expect([shortDue('2026-11-16', TODAY), shortDue('2027-01-04', TODAY), shortDue(null, TODAY)]).toEqual(['Mon 11/16', '1/4/2027', ''])
    expect([isWholeDate('0002-11-13'), isWholeDate('2026-11-13'), isWholeDate('')]).toEqual([false, true, false])
  })

  it('knows when a change finishes or reopens a task, and tells every listener a saved task', () => {
    expect([crossesDone('open', 'completed'), crossesDone('cancelled', 'waiting'), crossesDone('open', 'waiting'), crossesDone('completed', 'cancelled')]).toEqual([true, true, false, false])
    const heard: string[] = []
    const stop = onTaskChanged((item) => heard.push(item.id))
    announceTaskChange(TASKS[0]!)
    stop()
    announceTaskChange(TASKS[1]!)
    expect(heard).toEqual(['ABC1234'])
  })
})

describe('the draft and its request bodies', () => {
  it('leaves assignees out of a new task unless the ticks changed (D20), and fits the contract', () => {
    const draft = { ...emptyTaskDraft(), title: '  Draft the will ', dueDate: '2026-12-01', billingValue: '$1,000' }
    const untouched = taskCreateBody(draft, false)
    expect(() => TaskCreateBody.parse(untouched)).not.toThrow()
    expect(untouched).toEqual({ title: 'Draft the will', status: 'open', priority: 'normal', billingStatus: 'not_ready', dueDate: '2026-12-01', billingValue: 1000 })
    expect(taskCreateBody(draft, true).assigneeUserIds).toEqual([])
    expect(taskCreateBody({ ...draft, assigneeUserIds: ['u2'] }, true).assigneeUserIds).toEqual(['u2'])
  })

  it('sends only the changed fields, with null for an emptied one', () => {
    const saved = TASKS[0]!
    expect(taskUpdateBody(saved, draftFromTask(saved))).toEqual({})
    const changed = { ...draftFromTask(saved), status: 'waiting' as const, description: '', billingValue: '' }
    const body = taskUpdateBody(saved, changed)
    expect(body).toEqual({ status: 'waiting', description: null, billingValue: null })
    expect(() => TaskUpdateBody.parse(body)).not.toThrow()
  })

  it('sends the description as HTML only when it has more than plain words (web patch 638)', () => {
    const saved = TASKS[0]!
    const html = 'File <b>the</b> deed'
    expect(taskUpdateBody(saved, { ...draftFromTask(saved), description: 'File the deed', descriptionHtml: html })).toEqual({ descriptionHtml: html })
    const rich = { ...saved, descriptionHtml: html }
    expect(taskUpdateBody(rich, draftFromTask(rich))).toEqual({})
    expect(taskUpdateBody(rich, { ...draftFromTask(rich), descriptionHtml: '' })).toEqual({ description: saved.description })
    expect(taskUpdateBody(rich, { ...draftFromTask(rich), description: '', descriptionHtml: '' })).toEqual({ description: null })
    expect(taskCreateBody({ ...emptyTaskDraft(), title: 'X', description: 'File the deed', descriptionHtml: html }, false)).toMatchObject({ descriptionHtml: html })
    expect(taskCreateBody({ ...emptyTaskDraft(), title: 'X', description: 'File the deed', descriptionHtml: html }, false)).not.toHaveProperty('description')
    expect(taskDraftProblem({ ...emptyTaskDraft(), title: 'X', descriptionHtml: 'x'.repeat(40001) })).toBe('The description is too long.')
  })

  it('draws a description with its links, tags and codes, and nothing that could run (web patch 638)', () => {
    const plain = renderToStaticMarkup(<TaskDescriptionText task={{ description: 'See https://x.test/a and <b>', descriptionHtml: null }} />)
    expect(plain).toContain('href="https://x.test/a"')
    expect(plain).toContain('&lt;b&gt;')
    const rich = renderToStaticMarkup(<TaskDescriptionText task={{ description: 'x', descriptionHtml: '<b>Bold</b> <a href="https://x.test">Link</a> Task #T4K9QWS<script>bad()</script>' }} />)
    expect(rich).toContain('<b>Bold</b>')
    expect(rich).toContain('data-ws-tag="task"')
    expect(rich).not.toContain('script')
  })

  it('sends a changed client with its matter, and clears both for a firm task', () => {
    const saved = TASKS[0]!
    expect(taskUpdateBody(saved, { ...draftFromTask(saved), clientId: 'cl_307', clientLabel: '307 Bo Example', matterId: null })).toEqual({ clientId: 'cl_307', matterId: null })
    expect(taskUpdateBody(saved, { ...draftFromTask(saved), clientId: null, clientLabel: '', matterId: null })).toEqual({ clientId: null, matterId: null })
    expect(taskUpdateBody(saved, { ...draftFromTask(saved), matterId: 'mat_2' })).toEqual({ matterId: 'mat_2' })
  })

  it('tells what Save Changes on the card would send (web patch 629)', () => {
    const saved = TASKS[0]!
    expect(typedChanges(saved, {})).toMatchObject({ body: {}, dirty: false, problem: '' })
    // Changed back is no longer a change; an amount written another way is the same amount.
    expect(typedChanges(saved, { title: saved.title, billingValue: '$1,250.00' }).dirty).toBe(false)
    expect(typedChanges(saved, { title: 'File the new deed' })).toMatchObject({ body: { title: 'File the new deed' }, dirty: true, problem: '' })
    expect(typedChanges(saved, { clientId: null, clientLabel: '', matterId: null }).body).toEqual({ clientId: null, matterId: null })
    expect(typedChanges(saved, { title: '  ' })).toMatchObject({ dirty: true, problem: 'A title is required.' })
    expect(typedChanges(saved, { billingValue: 'lots' })).toMatchObject({ body: {}, dirty: true, problem: 'The billing value must be a number, 0 or more.' })
  })

  it('adds a new tick last', () => {
    expect(toggleAssignee(['u1'], 'u3', true)).toEqual(['u1', 'u3'])
    expect(toggleAssignee(['u1', 'u3'], 'u1', false)).toEqual(['u3'])
  })

  it('finds the problems the screen can see before saving', () => {
    expect(taskDraftProblem(emptyTaskDraft())).toBe('A title is required.')
    expect(taskDraftProblem({ ...emptyTaskDraft(), title: 'x', billingValue: '-5' })).toBe('The billing value must be a number, 0 or more.')
    expect(parseBillingValue('')).toBeNull()
    expect(parseBillingValue('12.50')).toBe(12.5)
    expect(taskDraftProblem({ ...emptyTaskDraft(), title: 'x' })).toBe('')
  })
})

describe('error sentences', () => {
  it('has a plain sentence for every Tasks route code', () => {
    for (const code of ['TASKS_UNAVAILABLE', 'TASK_NOT_FOUND', 'TASK_STATUS_INVALID', 'TASK_CURSOR_INVALID', 'TASK_CLIENT_NOT_FOUND', 'TASK_MATTER_NOT_FOUND', 'TASK_MATTER_NOT_FOR_CLIENT', 'TASK_SUPERVISOR_NOT_FOUND', 'TASK_ASSIGNEE_NOT_FOUND', 'TASK_ID_EXHAUSTED', 'VALIDATION_FAILED']) {
      expect(TASK_ERROR_SENTENCES[code], code).toMatch(/\.$/)
    }
  })
})

describe('first draws', () => {
  const ledger = (extra: Partial<TaskLedgerProps> = {}) =>
    renderToStaticMarkup(<TaskLedger emptyMessage="No open tasks are assigned to you." error="" hasMore={false} loading={false} canWrite readCount={4} selectedId="ABC1234" staff={STAFF} tasks={TASKS} today={TODAY} view="open" onChangeFields={() => {}} onChangePeople={() => {}} onLoadMore={() => {}} onRetry={() => {}} onSelect={() => {}} onStaffWanted={() => {}} onToggleRow={() => {}} {...extra} />)

  it('draws the rows with the overdue date marked', () => {
    const html = ledger()
    expect(html).toContain('data-kr-id="tasks-ledger"')
    // The ID is the row's tip, not a column (web patch 627).
    expect(html).toContain('Task #ABC1234: click to open')
    expect(html).not.toContain('data-kr-code-kind="task"')
    expect(html.match(/role="columnheader"/g)).toHaveLength(7)
    expect(html).toContain('File the deed')
    expect(html).toContain('306.1')
    expect(html).toContain('Urgent')
    expect(html).toContain('In progress')
    expect(html).toContain('DE1 AK')
    expect(html.match(/data-kr-element="task-overdue"/g)).toHaveLength(1)
    expect(html).toContain('Overdue: due 11/10/2026')
    expect(html).not.toContain('Load more tasks')
  })

  it('changes a task in its row for a writer, and draws plain text for a reader (web patch 626)', () => {
    const html = ledger()
    for (const marker of ['tasks-group-overdue', 'tasks-group-today', 'tasks-group-none', 'task-row-status', 'task-row-priority']) expect(html).toContain(`data-kr-element="${marker}"`)
    expect(html.match(/data-kr-action="complete-task"/g)).toHaveLength(4)
    expect(html.match(/checked=""/g)).toHaveLength(1)
    const reader = ledger({ canWrite: false })
    expect(reader).not.toContain('<select')
    expect(reader).not.toContain('data-kr-action="task-row-due"')
    expect(reader.match(/disabled=""/g)).toHaveLength(4)
  })

  it('draws the empty, loading and failure states', () => {
    expect(ledger({ tasks: [] })).toContain('No open tasks are assigned to you.')
    expect(ledger({ loading: true })).toContain('Loading tasks...')
    const failed = ledger({ error: 'Tasks cannot be read or saved right now. Try again in a moment.' })
    expect(failed).toContain('Tasks cannot be read or saved right now.')
    expect(failed).toContain('Try again')
    expect(ledger({ error: 'Failed.', tasks: [] })).not.toContain('No open tasks')
  })

  it('says when more tasks exist and offers Load more tasks', () => {
    const html = ledger({ hasMore: true })
    expect(html).toContain('The first 4 tasks were read; more exist.')
    expect(html).toContain('Load more tasks')
  })

  it('draws the detail card: changed where it stands by a writer, plain words for a reader (web patch 629)', () => {
    const html = renderToStaticMarkup(<TaskDetailCard canWrite initialStaff={STAFF} task={TASKS[0]!} today={TODAY} />)
    expect(html).toContain('data-kr-id="task-detail-card"')
    // No frame or title of its own (web patch 626): the record panel names the task.
    expect(html).not.toContain('KRModuleCard')
    expect(html).toContain('11/10/2026 (overdue)')
    expect(html).toContain('306 Ann Example')
    expect(html).toContain('306.1 · Estate plan')
    // The client, the matter and each person are links to the record panel (web patch 625).
    expect(html.replace(/<[^>]+>/g, '')).toContain('Dan Example, Ann Kim')
    expect(html.match(/data-kr-code-kind="user"/g)).toHaveLength(3)
    expect(html).toContain('data-kr-code-kind="client"')
    expect(html).toContain('data-kr-code-kind="matter"')
    expect(html).toContain('Sam Lead')
    expect(html).toContain('$1,250.00')
    expect(html).toContain('Ready')
    for (const action of ['complete-task', 'task-row-due', 'change-task-client', 'change-task-people', 'change-task-supervisor', 'edit-task-description']) expect(html).toContain(`data-kr-action="${action}"`)
    expect(html).toContain('>File the deed</textarea>')
    // Save Changes keeps its place and shows only when something differs.
    expect(html).toMatch(/class="[^"]*invisible[^"]*" data-kr-action="save-task"/)
    const plain = renderToStaticMarkup(<TaskDetailCard canWrite={false} task={TASKS[3]!} today={TODAY} />)
    expect(plain).toContain('No task description.')
    expect(plain).toContain('None (firm task)')
    expect(plain).not.toMatch(/<(textarea|select|input|button[^>]*data-kr-action)/)
  })

  it('draws the panel from a given first page, with New task for a writer', () => {
    const viewer = { userId: 'u1', displayName: 'Dan Example', email: 'dan@example.com', role: 'attorney' }
    const html = renderToStaticMarkup(<TasksPanel initialData={{ tasks: TASKS, nextCursor: 'next', viewer: { canWrite: true } }} viewer={viewer} />)
    expect(html).toContain('data-kr-id="TasksPanel"')
    expect(html).toContain('Mine')
    expect(html).toContain('Everyone')
    expect(html).toContain('+ New task')
    expect(html).toContain('Load more tasks')
    // The card is in the record panel, not here (web patch 626), and its place is empty until a row is clicked.
    expect(html).not.toContain('data-kr-id="task-detail-card"')
    expect(html).toContain('data-kr-element="tasks-panel-slot"></div>')
    // Mine: only the viewer's tasks, worked out in the browser.
    expect(html).toContain('File the deed')
    expect(html).not.toContain('Call the bank')
    // Clients, leads or firm tasks; not on the Tasks tab of one client, which shows only its tasks (web patch 634).
    expect(html).toContain('data-kr-element="tasks-owner"')
    const tab = renderToStaticMarkup(<TasksPanel client={{ clientId: 'cl_307', clientNumber: '307', displayName: 'Bo Example' }} initialData={{ tasks: TASKS, nextCursor: null, viewer: { canWrite: true } }} viewer={viewer} />)
    expect(tab).not.toContain('data-kr-element="tasks-owner"')
    expect(tab).toContain('Call the bank')
    expect(tab).not.toContain('File the deed')
    expect(emptyTasksMessage('everyone', 'open', false, 'lead')).toBe('No open lead tasks match this filter.')
    const reader = renderToStaticMarkup(<TasksPanel initialData={{ tasks: [], nextCursor: null, viewer: { canWrite: false } }} />)
    expect(reader).not.toContain('+ New task')
    expect(reader).not.toContain('>Mine<')
    expect(reader).toContain('No open tasks match this filter.')
  })

  it('draws New task with the Task Settings note and nothing ticked', () => {
    const html = renderToStaticMarkup(<TaskCreateCard initialStaff={STAFF} onCreated={() => {}} />)
    expect(html).toContain('data-kr-id="task-create-card"')
    expect(html).toMatch(/class="[^"]*invisible[^"]*" data-kr-action="create-task"/)
    expect(html).toContain('Create task')
    expect(html).toContain('your Task Settings decide')
    expect(html).toContain('title="DK - Dan Example"')
    expect(html).not.toContain('checked=""')
    expect(html).toContain('Choose a client first')
  })
})
