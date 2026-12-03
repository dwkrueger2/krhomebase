// file: apps/web/features/tasks/entryTasks.test.tsx
/**
 * Tasks on their WorkStream entry (web patch 630): how a saved task changes the entry on show and its other tasks, the new
 * tasks as they are sent and kept, and first draws of the entry's tasks and of the rows under the editor. Made-up people and
 * records only.
 *
 * Run: pnpm --dir apps/web exec vitest run features/tasks/entryTasks.test.tsx
 */

import { WorkstreamTaskInput, type Task, type WorkstreamActivity } from '@krhomebase/contracts'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import WorkstreamTaskStrip from '@/features/communications/components/WorkstreamTaskStrip.client'
import { draftIsEmpty } from '@/features/communications/workstreamDrafts.client'
import EntryTasks from './components/EntryTasks.client'
import { newTaskInputs, newTaskRow, newTaskRowsKey, taskCountLabel, withSiblingChange, withTaskChange } from './entryTasks'

const task = (id: string, extra: Partial<Task> = {}): Task =>
  ({ id, title: `Task ${id}`, status: 'open', priority: 'normal', dueDate: null, assignees: [], clientId: 'c1', clientNumber: '001', clientDisplayName: 'Ann', matterId: 'm1', matterNumber: '001.1', matterTitle: 'Deed', billingValue: null, billingDescription: null, description: null, supervisorUserId: null, billingStatus: 'not_ready', entry: { wsid: 'ENTRY01', taskCount: 1 }, ...extra }) as unknown as Task
const entry = (tasks: Task[] | undefined, extra: Partial<WorkstreamActivity> = {}): WorkstreamActivity =>
  ({ wsid: 'ENTRY01', title: 'Call', subgroups: ['Notes'], clientId: 'c1', clientNumber: '001', matterId: 'm1', leadId: null, taskId: tasks?.[0]?.id ?? null, tasks, ...extra }) as unknown as WorkstreamActivity

describe('a saved task and its entry', () => {
  it('adds, changes and takes off a task, and keeps the count and the Task type', () => {
    const added = withTaskChange(entry([]), task('AAAAAA1'))
    expect(added.tasks!.map((item) => item.id)).toEqual(['AAAAAA1'])
    expect([added.subgroups, added.taskId]).toEqual([['Notes', 'Tasks'], 'AAAAAA1'])
    const two = withTaskChange(added, task('AAAAAA2'))
    expect(two.tasks!.map((item) => item.entry!.taskCount)).toEqual([2, 2])
    expect(withTaskChange(two, task('AAAAAA1', { status: 'completed' })).tasks![0]!.status).toBe('completed')
    const left = withTaskChange(two, task('AAAAAA1', { entry: null, clientId: null }))
    expect([left.tasks!.map((item) => item.id), left.taskId, left.clientId]).toEqual([['AAAAAA2'], 'AAAAAA2', 'c1'])
  })

  it('leaves another entry, and one from an older server, as they are', () => {
    const other = entry([task('BBBBBB1')])
    expect(withTaskChange(other, task('AAAAAA1', { entry: { wsid: 'ENTRY99', taskCount: 1 } }))).toBe(other)
    const old = entry(undefined)
    expect(withTaskChange(old, task('AAAAAA1'))).toBe(old)
  })

  it('moves the entry and its tasks with a task, but never a lead entry; renames an only task', () => {
    const start = entry([task('AAAAAA1'), task('AAAAAA2')])
    const moved = withTaskChange(start, task('AAAAAA1', { clientId: 'c2', clientNumber: '002', matterId: 'm2' }))
    expect([moved.clientId, moved.clientNumber, moved.tasks![1]!.clientId]).toEqual(['c2', '002', 'c2'])
    expect(withTaskChange(entry([task('AAAAAA1')], { leadId: 'l1', clientId: null }), task('AAAAAA1')).clientId).toBeNull()
    expect(withTaskChange(entry([task('AAAAAA1', { title: 'Call' })]), task('AAAAAA1', { title: 'Call Bo' })).title).toBe('Call Bo')
    expect(withTaskChange(start, task('AAAAAA1', { title: 'Call Bo' })).title).toBe('Call')
  })

  it('tells the other tasks of the entry', () => {
    const saved = task('AAAAAA1', { clientId: 'c2', entry: { wsid: 'ENTRY01', taskCount: 2 } })
    expect(withSiblingChange(task('AAAAAA2'), saved)).toMatchObject({ id: 'AAAAAA2', clientId: 'c2', entry: { taskCount: 2 } })
    const elsewhere = task('CCCCCC1', { entry: null })
    expect(withSiblingChange(elsewhere, saved)).toBe(elsewhere)
  })
})

describe('new tasks', () => {
  it('sends only what was written, and fits the contract', () => {
    const rows = [newTaskRow({ title: ' File ', dueDate: '2026-12-04', priority: 'high', assigneeUserIds: ['u1'] }), newTaskRow()]
    expect(newTaskInputs(rows)).toEqual([{ title: 'File', dueDate: '2026-12-04', priority: 'high', assigneeUserIds: ['u1'] }, { priority: 'normal', assigneeUserIds: [] }])
    for (const row of newTaskInputs(rows)) expect(() => WorkstreamTaskInput.parse(row)).not.toThrow()
    expect(rows[0]!.key).not.toBe(rows[1]!.key)
    expect(newTaskRowsKey([newTaskRow()])).toBe(newTaskRowsKey([newTaskRow()]))
  })

  it('keeps a draft that holds only a task title', () => {
    expect(draftIsEmpty({ body: '', html: '', tasks: [{ title: 'File', dueDate: null, priority: 'normal', assigneeUserIds: [] }] })).toBe(false)
    expect(draftIsEmpty({ body: '', html: '', tasks: [{ title: ' ', dueDate: null, priority: 'normal', assigneeUserIds: [] }] })).toBe(true)
  })
})

describe('drawing', () => {
  it('draws each task on its line, folds the finished ones, and marks the current one', () => {
    const tasks = [task('AAAAAA1'), task('AAAAAA2'), task('AAAAAA3', { status: 'completed' })]
    const html = renderToStaticMarkup(<EntryTasks canWrite currentId="AAAAAA2" showAdd tasks={tasks} today="2026-12-02" wsid="ENTRY01" />)
    expect(html.match(/data-kr-element="entry-task"/g)).toHaveLength(2)
    expect(html.match(/data-kr-action="open-entry-task"/g)).toHaveLength(1)
    expect(html).toContain('1 done')
    expect(html).toContain('+ Task')
    expect(taskCountLabel(tasks)).toBe('1/3')
    const reader = renderToStaticMarkup(<EntryTasks canWrite={false} showAdd tasks={tasks} today="2026-12-02" wsid="ENTRY01" />)
    expect(reader).not.toContain('+ Task')
    expect(reader).not.toContain('<select')
  })

  it('draws nothing for an entry without tasks, or from an older server', () => {
    expect(renderToStaticMarkup(<EntryTasks canWrite tasks={[]} wsid="ENTRY01" />)).toBe('')
    expect(renderToStaticMarkup(<EntryTasks canWrite showAdd tasks={undefined} wsid="ENTRY01" />)).toBe('')
  })

  it('draws the rows under the editor; one row cannot be taken away', () => {
    const strip = (count: number) => renderToStaticMarkup(<WorkstreamTaskStrip assigneeOptions={[{ id: 'u1', label: 'DE1 - Dan Example' }]} defaultAssigneeIds={['u1']} rows={Array.from({ length: count }, () => newTaskRow({ assigneeUserIds: ['u1'] }))} onChange={() => {}} />)
    expect(strip(1)).not.toContain('data-kr-action="remove-strip-task"')
    expect(strip(2).match(/data-kr-action="remove-strip-task"/g)).toHaveLength(2)
    expect(strip(2)).toContain('2 tasks')
    expect(strip(1)).toContain('DE1')
  })
})
