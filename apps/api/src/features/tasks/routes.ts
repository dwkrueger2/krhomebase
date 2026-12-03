// file: apps/api/src/features/tasks/routes.ts
/**
 * Tasks routes (plan `docs/10_WorkStream_Leads_Publishing_Plan.md`, stage 5). They replace the old `GET`, `POST`,
 * `PATCH /krhomebase/api/tasks`:
 *
 *   GET   /v1/tasks                       tasks by due date (no due date last), paged; open ones unless asked
 *   GET   /v1/tasks/{taskId}              one task
 *   POST  /v1/tasks                       create a task with its assignees
 *   PATCH /v1/tasks/{taskId}              change the fields sent
 *   PUT   /v1/tasks/{taskId}/assignees    replace the current assignees
 *
 * Task ids are seven-character public codes (D21). The default assignee follows the creator's Task Settings
 * preference (D20). Who: every staff role (D9, the same as WorkStream). No delete route. Rules: `rules.ts`. Writes pass the write gate
 * and are audited (resource `tasks`). Outside tools may read tasks and notes with `tasks:read`, and create, update,
 * reassign and add notes with frame-only `tasks:write` (approved Nov 21, 2026); frame calls retain the person's roles
 * and signed-in audit identity. Server tools cannot use task writes.
 */

import { DEFAULT_USER_PREFERENCES, ErrorEnvelope, successEnvelope, TaskAssigneesBody, TaskCreateBody, TaskNoteBody, TaskNotesData, TaskParams, TasksData, TaskSavedData, TasksQuery, TaskUpdateBody } from '@krhomebase/contracts'
import type { OpenAPIHono } from '@hono/zod-openapi'
import type { Context } from 'hono'
import { defineRoute } from '../../platform/defineRoute.ts'
import { failure } from '../../platform/envelope.ts'
import { logLine } from '../../platform/log.ts'
import type { AppEnv } from '../../platform/types.ts'
import { PreferencesUnavailableError, preferenceQueriesFor } from '../preferences/queries.ts'
import { loadPreferences } from '../preferences/rules.ts'
import { TasksUnavailableError, taskQueriesFor, type TaskQueries } from './queries.ts'
import { addTaskNote, createTask, getTask, listTaskNotes, listTasks, replaceTaskAssignees, TASK_ROLES, TaskError, updateTask, type TaskActor } from './rules.ts'

const json = <T,>(schema: T) => ({ 'application/json': { schema } })
const error = (description: string) => ({ description, content: json(ErrorEnvelope) })
const STAFF = { roles: TASK_ROLES }
const unavailable503 = error('Tasks cannot be read or saved right now (TASKS_UNAVAILABLE).')
const savedReply = { description: 'The task.', content: json(successEnvelope(TaskSavedData)) }
const LINK_ERRORS = ['TASK_CLIENT_NOT_FOUND', 'TASK_MATTER_NOT_FOUND', 'TASK_MATTER_NOT_FOR_CLIENT', 'TASK_SUPERVISOR_NOT_FOUND']
const ENTRY_CREATE_ERRORS = ['TASK_ENTRY_NOT_FOUND', 'TASK_ENTRY_CLIENT_DIFFERS', 'TASK_ENTRY_NOT_ALLOWED']
const link404 = 'no such client or matter (TASK_CLIENT_NOT_FOUND, TASK_MATTER_NOT_FOUND)'
const link422 = 'the matter is not a primary-client matter of the client (TASK_MATTER_NOT_FOR_CLIENT), or the supervisor is not an active staff user (TASK_SUPERVISOR_NOT_FOUND)'

export const tasksRoute = defineRoute({
  method: 'get',
  path: '/v1/tasks',
  feature: 'tasks',
  summary: 'Tasks by due date (no due date last, then newest recorded) with their current assignees; open ones unless closed ones are asked for; one page at a time.',
  access: STAFF,
  toolAccess: 'tasks:read',
  callNumber: 1,
  errors: ['TASK_STATUS_INVALID', 'TASK_CURSOR_INVALID', 'TASKS_UNAVAILABLE'],
  sideEffects: ['None'],
  request: { query: TasksQuery },
  responses: {
    200: { description: 'One page of tasks.', content: json(successEnvelope(TasksData)) },
    422: error('A status is not a task status (TASK_STATUS_INVALID) or the cursor is not valid (TASK_CURSOR_INVALID).'),
    503: unavailable503,
  },
})

export const taskRoute = defineRoute({
  method: 'get',
  path: '/v1/tasks/{taskId}',
  feature: 'tasks',
  summary: 'One task with its current assignees.',
  access: STAFF,
  toolAccess: 'tasks:read',
  callNumber: 1,
  errors: ['TASK_NOT_FOUND', 'TASKS_UNAVAILABLE'],
  sideEffects: ['None'],
  request: { params: TaskParams },
  responses: { 200: savedReply, 404: error('No task has that id (TASK_NOT_FOUND).'), 503: unavailable503 },
})

export const createTaskRoute = defineRoute({
  method: 'post',
  path: '/v1/tasks',
  feature: 'tasks',
  summary: "Creates a task with a new seven-character public id and its assignees (when none are given, the caller unless their Task Settings say nobody); the client, matter, supervisor and assignees are checked. A client's task not put on a WorkStream entry gets one of its own.",
  access: STAFF,
  toolAccess: 'tasks:write',
  callNumber: 1,
  toolChannels: ['frame'],
  errors: [...LINK_ERRORS, ...ENTRY_CREATE_ERRORS, 'TASK_GENERAL_MATTER_MISSING', 'TASK_ASSIGNEE_NOT_FOUND', 'TASK_ID_EXHAUSTED', 'TASKS_UNAVAILABLE'],
  sideEffects: ['Writes task', 'Writes task_assignee', "Writes workstream_activity and workstream_activity_type (a task put on an entry, or a client task's new entry)", 'Writes audit_log'],
  request: { body: { content: json(TaskCreateBody), required: true } },
  responses: {
    200: savedReply,
    404: error(`A link was not found: ${link404}, or no WorkStream entry has that id (TASK_ENTRY_NOT_FOUND).`),
    409: error('No free task or WorkStream id after eight tries (TASK_ID_EXHAUSTED).'),
    422: error(`A refused field: ${link422}, the client has no .0 matter for the task's entry (TASK_GENERAL_MATTER_MISSING), an assignee is not an active staff user (TASK_ASSIGNEE_NOT_FOUND), the client or matter is not the entry's (TASK_ENTRY_CLIENT_DIFFERS), or a tool may not change entries (TASK_ENTRY_NOT_ALLOWED).`),
    503: unavailable503,
  },
})

export const updateTaskRoute = defineRoute({
  method: 'patch',
  path: '/v1/tasks/{taskId}',
  feature: 'tasks',
  summary: "Changes a task's fields (only the fields sent; null clears what may be cleared); the completion time follows the status. A task on a WorkStream entry takes its entry to another client or matter; a task without one that is given a client gets one.",
  access: STAFF,
  toolAccess: 'tasks:write',
  callNumber: 1,
  toolChannels: ['frame'],
  errors: ['TASK_NOT_FOUND', ...LINK_ERRORS, 'TASK_GENERAL_MATTER_MISSING', 'TASK_ENTRY_NOT_ALLOWED', 'TASK_ID_EXHAUSTED', 'TASKS_UNAVAILABLE'],
  sideEffects: ['Writes task', "Writes workstream_activity (the task's entry: made, moved or renamed with it)", 'Writes audit_log'],
  request: { params: TaskParams, body: { content: json(TaskUpdateBody), required: true } },
  responses: {
    200: savedReply,
    404: error(`No task has that id (TASK_NOT_FOUND), or ${link404}.`),
    409: error('No free WorkStream id after eight tries (TASK_ID_EXHAUSTED).'),
    422: error(`A refused field: ${link422}, the new client has no .0 matter for the task's entry (TASK_GENERAL_MATTER_MISSING), or a tool may not change entries (TASK_ENTRY_NOT_ALLOWED).`),
    503: unavailable503,
  },
})

export const taskAssigneesRoute = defineRoute({
  method: 'put',
  path: '/v1/tasks/{taskId}/assignees',
  feature: 'tasks',
  summary: "Replaces a task's current assignees: removed users' rows are ended, returning users' rows come back, the first assignee is the task's main assignee.",
  access: STAFF,
  toolAccess: 'tasks:write',
  callNumber: 1,
  toolChannels: ['frame'],
  errors: ['TASK_NOT_FOUND', 'TASK_ASSIGNEE_NOT_FOUND', 'TASKS_UNAVAILABLE'],
  sideEffects: ['Writes task_assignee', 'Writes task', 'Writes audit_log'],
  request: { params: TaskParams, body: { content: json(TaskAssigneesBody), required: true } },
  responses: {
    200: savedReply,
    404: error('No task has that id (TASK_NOT_FOUND).'),
    422: error('An assignee is not an active staff user (TASK_ASSIGNEE_NOT_FOUND).'),
    503: unavailable503,
  },
})

const notesReply = { description: "The task's follow-up notes, newest first.", content: json(successEnvelope(TaskNotesData)) }

export const taskNotesRoute = defineRoute({
  method: 'get',
  path: '/v1/tasks/{taskId}/notes',
  feature: 'tasks',
  summary: "A task's follow-up notes, newest first, with who wrote each (migration 003).",
  access: STAFF,
  toolAccess: 'tasks:read',
  callNumber: 1,
  errors: ['TASK_NOT_FOUND', 'TASKS_UNAVAILABLE'],
  sideEffects: ['None'],
  request: { params: TaskParams },
  responses: { 200: notesReply, 404: error('No task has that id (TASK_NOT_FOUND).'), 503: unavailable503 },
})

export const addTaskNoteRoute = defineRoute({
  method: 'post',
  path: '/v1/tasks/{taskId}/notes',
  feature: 'tasks',
  summary: 'Adds a follow-up note to a task, written by the caller; answers every note, newest first.',
  access: STAFF,
  toolAccess: 'tasks:write',
  callNumber: 1,
  toolChannels: ['frame'],
  errors: ['TASK_NOT_FOUND', 'TASKS_UNAVAILABLE'],
  sideEffects: ['Writes task_note', 'Writes audit_log'],
  request: { params: TaskParams, body: { content: json(TaskNoteBody), required: true } },
  responses: { 200: notesReply, 404: error('No task has that id (TASK_NOT_FOUND).'), 503: unavailable503 },
})

/** Maps a refusal or a database failure to its reply; anything else is thrown on. */
function taskFailure(c: Context<AppEnv>, caught: unknown) {
  if (caught instanceof TaskError) return failure(c, caught.status, caught.code, caught.message)
  if (caught instanceof TasksUnavailableError) {
    console.error(JSON.stringify({ requestId: c.get('requestId'), area: 'TASKS', message: caught.message }))
    return failure(c, 503, 'TASKS_UNAVAILABLE', 'Tasks are not available right now.')
  }
  throw caught
}

/** Registers one route. Typed loosely on purpose, as Leads' and Workstream's: every route shares the shape. */
function handle(app: OpenAPIHono<AppEnv>, route: ReturnType<typeof defineRoute>, tag: string, work: (q: TaskQueries, actor: TaskActor, c: Context<AppEnv>) => Promise<unknown>) {
  app.openapi(route, (async (c: Context<AppEnv>) => {
    const queries = taskQueriesFor(c.env)
    const session = c.get('session')
    const serverTool = c.get('tool')?.channel === 'server'
    if (!queries || (!session && !serverTool)) return failure(c, 503, 'TASKS_UNAVAILABLE', 'Tasks are not available right now.')
    try {
      const actor: TaskActor = { userId: session?.userId ?? '', email: session?.email ?? '', role: session?.role ?? '', requestId: c.get('requestId'), mayChangeEntries: !c.get('tool') || Boolean(c.get('tool')?.scopes.includes('workstream:write')) }
      const data = await work(queries, actor, c)
      logLine(`TASKS:${tag}`, c.get('requestId'), { route: route.path })
      return c.json({ ok: true as const, data, requestId: c.get('requestId') }, 200)
    } catch (caught) {
      return taskFailure(c, caught)
    }
  }) as any)
}

/**
 * The creator's Task Settings preference `assignCreatorByDefault` (D20), read through the preferences area's own
 * queries. When the preferences cannot be read (no binding, or the table missing) the default (true) is used, so a
 * task can still be created; the failure is logged.
 */
async function assignCreatorByDefault(c: Context<AppEnv>, actor: TaskActor): Promise<boolean> {
  const queries = preferenceQueriesFor(c.env)
  if (!queries) return DEFAULT_USER_PREFERENCES.assignCreatorByDefault
  try {
    return (await loadPreferences(queries, actor.userId)).preferences.assignCreatorByDefault
  } catch (caught) {
    if (!(caught instanceof PreferencesUnavailableError)) throw caught
    logLine('TASKS:preferences-unavailable', actor.requestId, { fallback: DEFAULT_USER_PREFERENCES.assignCreatorByDefault })
    return DEFAULT_USER_PREFERENCES.assignCreatorByDefault
  }
}

const valid = <T,>(c: Context<AppEnv>, part: 'param' | 'query' | 'json') => (c.req as any).valid(part) as T

export function registerTasks(app: OpenAPIHono<AppEnv>) {
  const now = () => new Date().toISOString()
  handle(app, tasksRoute, 'list', (q, actor, c) => listTasks(q, actor, valid<TasksQuery>(c, 'query')))
  handle(app, createTaskRoute, 'create', (q, actor, c) => createTask(q, actor, valid<TaskCreateBody>(c, 'json'), now(), () => assignCreatorByDefault(c, actor)))
  handle(app, taskRoute, 'get', (q, _actor, c) => getTask(q, valid<TaskParams>(c, 'param').taskId))
  handle(app, updateTaskRoute, 'update', (q, actor, c) => updateTask(q, actor, valid<TaskParams>(c, 'param').taskId, valid<TaskUpdateBody>(c, 'json'), now()))
  handle(app, taskAssigneesRoute, 'assignees', (q, actor, c) => replaceTaskAssignees(q, actor, valid<TaskParams>(c, 'param').taskId, valid<TaskAssigneesBody>(c, 'json'), now()))
  handle(app, taskNotesRoute, 'notes', (q, _actor, c) => listTaskNotes(q, valid<TaskParams>(c, 'param').taskId))
  handle(app, addTaskNoteRoute, 'add-note', (q, actor, c) => addTaskNote(q, actor, valid<TaskParams>(c, 'param').taskId, valid<TaskNoteBody>(c, 'json'), now()))
}
