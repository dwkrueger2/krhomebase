// file: apps/web/features/tasks/taskCache.test.ts
/**
 * Tasks already read (web patch 631), the question before the workspace is left, and the key of a person's small picture.
 * Made-up records only.
 *
 * Run: pnpm --dir apps/web exec vitest run features/tasks/taskCache.test.ts
 */

import type { Task } from '@krhomebase/contracts'
import { beforeEach, describe, expect, it } from 'vitest'
import { addWorkspaceLeaveGuard, requestWorkspaceLeave } from '@/components/shell/workspaceLeave.client'
import { thumbKey } from '@/components/ui/photoThumbs.client'
import { cachedOpenTasks, clearTaskCache, keepOpenTasks, knownTask, rememberTasks } from './taskCache'
import { announceTaskChange } from './taskChanges'

const task = (id: string, title = id): Task => ({ id, title, status: 'open', dueDate: null, createdAt: '2026-12-01' }) as unknown as Task
beforeEach(clearTaskCache)

describe('tasks already read', () => {
  it('keeps the open list and single tasks, and a saved task replaces both', () => {
    expect([cachedOpenTasks(), knownTask('AAAAAA1')]).toEqual([null, null])
    keepOpenTasks({ tasks: [task('AAAAAA1')], nextCursor: null, canWrite: true, readAt: 1 })
    rememberTasks([task('AAAAAA2')])
    announceTaskChange(task('AAAAAA1', 'New title'))
    expect(cachedOpenTasks()!.tasks.map((item) => item.title)).toEqual(['New title'])
    expect([knownTask('AAAAAA1')!.title, knownTask('AAAAAA2')!.title]).toEqual(['New title', 'AAAAAA2'])
  })
})

describe('leaving the workspace', () => {
  it('asks every form in turn, and moves only after all said Leave', () => {
    const asked: Array<() => void> = []
    let moves = 0
    requestWorkspaceLeave(() => (moves += 1))
    expect(moves).toBe(1)
    const remove = [addWorkspaceLeaveGuard((proceed) => asked.push(proceed)), addWorkspaceLeaveGuard((proceed) => asked.push(proceed))]
    requestWorkspaceLeave(() => (moves += 1))
    expect([asked.length, moves]).toEqual([1, 1])
    asked[0]!()
    expect([asked.length, moves]).toEqual([2, 1])
    asked[1]!()
    expect(moves).toBe(2)
    remove.forEach((takeBack) => takeBack())
  })
})

describe('a small picture', () => {
  it('has another key for a new photo and for a moved circle', () => {
    const crop = { width: 600, height: 800, cropX: 0.5, cropY: 0.4, cropSize: 0.8 }
    const key = thumbKey({ src: '/api/v1/contacts/i1/photo/a1', crop })
    expect(thumbKey({ src: '/api/v1/contacts/i1/photo/a1', crop: { ...crop } })).toBe(key)
    expect(thumbKey({ src: '/api/v1/contacts/i1/photo/a2', crop })).not.toBe(key)
    expect(thumbKey({ src: '/api/v1/contacts/i1/photo/a1', crop: { ...crop, cropX: 0.6 } })).not.toBe(key)
  })
})
