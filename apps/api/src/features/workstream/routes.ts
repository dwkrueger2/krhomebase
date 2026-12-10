// file: apps/api/src/features/workstream/routes.ts
/**
 * Communications / WorkStream routes (plan `docs/10_WorkStream_Leads_Publishing_Plan.md`, stage 2). They replace
 * the old `/krhomebase/api/workstream/{subgroup}` (list one type, create), `/{subgroup}/{wsid}` (read, change, move,
 * delete), `/workstream/assignees` and `/kr-api-v1/workstream/send-email` (recipients, preview, send):
 *
 *   GET    /v1/workstream                    a client's (and matter's) or a lead's entries, newest first, paged
 *   GET    /v1/workstream/feed               every entry, newest first, paged
 *   GET    /v1/workstream/assignees          staff users who may be assigned
 *   GET    /v1/workstream/email/recipients   a client's email addresses
 *   POST   /v1/workstream/email/preview      the email as it will look
 *   POST   /v1/workstream/email              send it and record an Emails entry
 *   GET    /v1/workstream/{wsid}             one entry
 *   POST   /v1/workstream                    create an entry (one entry for every type chosen; a Task type makes a task)
 *   PATCH  /v1/workstream/{wsid}             change the fields sent (types, task assignees)
 *   POST   /v1/workstream/{wsid}/move        move an entry to another client's .0 matter
 *   DELETE /v1/workstream/{wsid}             delete an entry (super admin)
 *   GET    /v1/workstream/{wsid}/comments    an entry's comments, oldest first (API patch 63)
 *   POST   /v1/workstream/{wsid}/comments    add a comment (a reply) as the signed-in person
 *   PATCH  /v1/workstream/{wsid}/comments/{commentId}  change one's own comment (API patch 64)
 *   DELETE /v1/workstream/{wsid}/comments/{commentId}  delete one's own comment (API patch 64)
 *
 * Who: every staff role (D9); email the old send roles; delete super admin. Rules: `rules.ts`. Writes pass the write
 * gate and are audited (resource `workstream`). The approved list, feed and detail GET routes are open with
 * `workstream:read`; create, update, move, delete and send-email use frame-only `workstream:write` (approved Nov 21,
 * 2026). Frame calls retain the person's roles and signed-in audit identity; server tools cannot use these writes.
 * Other GETs, the email preview and the comment routes (API patch 63) remain closed. The fixed paths are registered before `{wsid}` so they always win.
 */

import {
  ErrorEnvelope,
  successEnvelope,
  WorkstreamAssigneesData,
  WorkstreamCommentBody,
  WorkstreamCommentDeletedData,
  WorkstreamCommentParams,
  WorkstreamCommentSavedData,
  WorkstreamCommentsData,
  WorkstreamCreateBody,
  WorkstreamDeletedData,
  WorkstreamEmailBody,
  WorkstreamEmailPreviewData,
  WorkstreamEmailRecipientsData,
  WorkstreamEmailRecipientsQuery,
  WorkstreamEmailSentData,
  WorkstreamFeedQuery,
  WorkstreamListData,
  WorkstreamListQuery,
  WorkstreamMoveBody,
  WorkstreamParams,
  WorkstreamSavedData,
  WorkstreamUpdateBody,
} from '@krhomebase/contracts'
import type { OpenAPIHono } from '@hono/zod-openapi'
import type { Context } from 'hono'
import { defineRoute } from '../../platform/defineRoute.ts'
import { failure } from '../../platform/envelope.ts'
import { mailerFor } from '../../platform/googleWorkspaceMailer.ts'
import { logLine } from '../../platform/log.ts'
import type { AppEnv } from '../../platform/types.ts'
import { taskQueriesFor, TasksUnavailableError } from '../tasks/queries.ts'
import { createTask, replaceTaskAssignees, tasksOfEntries, type TaskActor } from '../tasks/rules.ts'
import { WorkstreamUnavailableError, workstreamQueriesFor, type WorkstreamQueries } from './queries.ts'
import {
  addComment,
  createActivity,
  deleteActivity,
  deleteComment,
  emailRecipients,
  feedActivities,
  getActivity,
  listActivities,
  listAssignees,
  listComments,
  moveActivity,
  previewEmail,
  sendEmail,
  updateActivity,
  updateComment,
  WORKSTREAM_EMAIL_ROLES,
  WORKSTREAM_ROLES,
  WorkstreamError,
  type WorkstreamActor,
  type WorkstreamTaskPort,
} from './rules.ts'

const json = <T,>(schema: T) => ({ 'application/json': { schema } })
const error = (description: string) => ({ description, content: json(ErrorEnvelope) })
const STAFF = { roles: WORKSTREAM_ROLES }
const WRITES = ['Writes workstream_activity', 'Writes audit_log']
/** Create and change also write the other types and, for the Task type, the task (FB-0016, FB-0017). */
const ENTRY_WRITES = ['Writes workstream_activity and workstream_activity_type', 'Writes task and task_assignee (an entry with the Task type)', 'Writes audit_log']
const TASK_ERRORS = ['WORKSTREAM_ASSIGNEE_NOT_FOUND']
const unavailable503 = error('WorkStream cannot be read or saved right now (WORKSTREAM_UNAVAILABLE).')
const notFound404 = error('No entry with that id (WORKSTREAM_NOT_FOUND), or no such client or lead (WORKSTREAM_CLIENT_NOT_FOUND, WORKSTREAM_LEAD_NOT_FOUND).')
const owner422 = error('Owner or matter refused: WORKSTREAM_OWNER_REQUIRED, WORKSTREAM_MATTER_NOT_FOR_CLIENT, WORKSTREAM_LEAD_HAS_NO_MATTER, WORKSTREAM_GENERAL_MATTER_MISSING, WORKSTREAM_ASSIGNEE_CONFLICT, WORKSTREAM_CURSOR_INVALID.')
const listReply = { description: 'One page of entries, newest first.', content: json(successEnvelope(WorkstreamListData)) }
const savedReply = { description: 'The entry.', content: json(successEnvelope(WorkstreamSavedData)) }
const OWNER_ERRORS = ['WORKSTREAM_CLIENT_NOT_FOUND', 'WORKSTREAM_LEAD_NOT_FOUND', 'WORKSTREAM_MATTER_NOT_FOR_CLIENT', 'WORKSTREAM_LEAD_HAS_NO_MATTER', 'WORKSTREAM_GENERAL_MATTER_MISSING']

export const listWorkstreamRoute = defineRoute({
  method: 'get',
  path: '/v1/workstream',
  feature: 'workstream',
  summary: "A client's (optionally one matter's) or a lead's WorkStream entries, every type or one, newest first, one page at a time.",
  access: STAFF,
  toolAccess: 'workstream:read',
  callNumber: 1,
  errors: ['WORKSTREAM_OWNER_REQUIRED', 'WORKSTREAM_CURSOR_INVALID', 'WORKSTREAM_SUBGROUP_INVALID', ...OWNER_ERRORS, 'WORKSTREAM_UNAVAILABLE'],
  sideEffects: ['None'],
  request: { query: WorkstreamListQuery },
  responses: { 200: listReply, 404: notFound404, 422: owner422, 503: unavailable503 },
})

export const workstreamFeedRoute = defineRoute({
  method: 'get',
  path: '/v1/workstream/feed',
  feature: 'workstream',
  summary: 'Every WorkStream entry of every client and lead, newest first, one page at a time (the Communications section).',
  access: STAFF,
  toolAccess: 'workstream:read',
  callNumber: 1,
  errors: ['WORKSTREAM_CURSOR_INVALID', 'WORKSTREAM_SUBGROUP_INVALID', 'WORKSTREAM_UNAVAILABLE'],
  sideEffects: ['None'],
  request: { query: WorkstreamFeedQuery },
  responses: { 200: listReply, 422: owner422, 503: unavailable503 },
})

export const workstreamAssigneesRoute = defineRoute({
  method: 'get',
  path: '/v1/workstream/assignees',
  feature: 'workstream',
  summary: 'The active staff users an entry may be assigned to, labeled with their staff code.',
  access: STAFF,
  errors: ['WORKSTREAM_UNAVAILABLE'],
  sideEffects: ['None'],
  responses: { 200: { description: 'The users.', content: json(successEnvelope(WorkstreamAssigneesData)) }, 503: unavailable503 },
})

export const workstreamRecipientsRoute = defineRoute({
  method: 'get',
  path: '/v1/workstream/email/recipients',
  feature: 'workstream',
  summary: "A client's current email addresses (a group client's members'), primary first, for the email dialog.",
  access: STAFF,
  errors: ['WORKSTREAM_CLIENT_NOT_FOUND', 'WORKSTREAM_UNAVAILABLE'],
  sideEffects: ['None'],
  request: { query: WorkstreamEmailRecipientsQuery },
  responses: { 200: { description: 'The addresses.', content: json(successEnvelope(WorkstreamEmailRecipientsData)) }, 404: notFound404, 503: unavailable503 },
})

export const workstreamEmailPreviewRoute = defineRoute({
  method: 'post',
  path: '/v1/workstream/email/preview',
  feature: 'workstream',
  summary: 'The client email as it will be sent, with its `[KR <matter>]` subject tag. Nothing is sent or saved.',
  access: { roles: WORKSTREAM_EMAIL_ROLES },
  errors: [...OWNER_ERRORS, 'WORKSTREAM_UNAVAILABLE'],
  sideEffects: ['None'],
  request: { body: { content: json(WorkstreamEmailBody), required: true } },
  responses: { 200: { description: 'The preview.', content: json(successEnvelope(WorkstreamEmailPreviewData)) }, 404: notFound404, 422: owner422, 503: unavailable503 },
})

export const workstreamEmailSendRoute = defineRoute({
  method: 'post',
  path: '/v1/workstream/email',
  feature: 'workstream',
  summary: "Sends a client email from the firm's mailbox and records it as an Emails entry on its matter (the client's .0 when none is chosen).",
  access: { roles: WORKSTREAM_EMAIL_ROLES },
  toolAccess: 'workstream:write',
  callNumber: 1,
  toolChannels: ['frame'],
  errors: [
    'WORKSTREAM_EMAIL_INVALID_RECIPIENT',
    'WORKSTREAM_EMAIL_INVALID_CC',
    'PRACTICE_RECIPIENT_NOT_ALLOWED',
    'WORKSTREAM_EMAIL_SUBJECT_REQUIRED',
    'WORKSTREAM_EMAIL_MESSAGE_REQUIRED',
    'WORKSTREAM_EMAIL_NOT_CONFIGURED',
    'WORKSTREAM_EMAIL_FAILED',
    ...OWNER_ERRORS,
    'WORKSTREAM_UNAVAILABLE',
  ],
  sideEffects: ['Sends an email through Gmail (firm mailbox)', ...WRITES],
  request: { body: { content: json(WorkstreamEmailBody), required: true } },
  responses: {
    200: { description: 'Sent; the entry id, or why it was not recorded.', content: json(successEnvelope(WorkstreamEmailSentData)) },
    404: notFound404,
    422: error('An address, the subject or the message is missing or invalid, or the matter is refused.'),
    502: error('Gmail did not accept the email (WORKSTREAM_EMAIL_FAILED; the reason in `details.reason`).'),
    503: error('The firm mailbox is not set up (WORKSTREAM_EMAIL_NOT_CONFIGURED) or WorkStream is unavailable.'),
  },
})

export const getWorkstreamRoute = defineRoute({
  method: 'get',
  path: '/v1/workstream/{wsid}',
  feature: 'workstream',
  summary: 'One WorkStream entry by its seven-character id.',
  access: STAFF,
  toolAccess: 'workstream:read',
  callNumber: 1,
  errors: ['WORKSTREAM_NOT_FOUND', 'WORKSTREAM_UNAVAILABLE'],
  sideEffects: ['None'],
  request: { params: WorkstreamParams },
  responses: { 200: savedReply, 404: notFound404, 503: unavailable503 },
})

export const createWorkstreamRoute = defineRoute({
  method: 'post',
  path: '/v1/workstream',
  feature: 'workstream',
  summary: "Records one WorkStream entry, with every activity type chosen, for a client (on the chosen matter, else the client's .0) or for a lead; the Task type also makes a task on the Tasks screen.",
  access: STAFF,
  toolAccess: 'workstream:write',
  callNumber: 1,
  toolChannels: ['frame'],
  errors: [...OWNER_ERRORS, 'WORKSTREAM_ASSIGNEE_CONFLICT', ...TASK_ERRORS, 'WORKSTREAM_WSID_EXHAUSTED', 'WORKSTREAM_UNAVAILABLE'],
  sideEffects: ENTRY_WRITES,
  request: { body: { content: json(WorkstreamCreateBody), required: true } },
  responses: { 200: savedReply, 404: notFound404, 409: error('No free WorkStream id after eight tries (WORKSTREAM_WSID_EXHAUSTED).'), 422: owner422, 503: unavailable503 },
})

export const updateWorkstreamRoute = defineRoute({
  method: 'patch',
  path: '/v1/workstream/{wsid}',
  feature: 'workstream',
  summary: "Changes the fields sent (types, matter of the same client, subject, note, next steps, time, assignee, the task's assignees); the rest stay as they are. Adding the Task type makes the task.",
  access: STAFF,
  toolAccess: 'workstream:write',
  callNumber: 1,
  toolChannels: ['frame'],
  errors: ['WORKSTREAM_NOT_FOUND', 'WORKSTREAM_MATTER_NOT_FOR_CLIENT', 'WORKSTREAM_LEAD_HAS_NO_MATTER', ...TASK_ERRORS, 'WORKSTREAM_TASK_TYPE_REQUIRED', 'WORKSTREAM_DATE_LOCKED', 'WORKSTREAM_UNAVAILABLE'],
  sideEffects: ENTRY_WRITES,
  request: { params: WorkstreamParams, body: { content: json(WorkstreamUpdateBody), required: true } },
  responses: { 200: savedReply, 404: notFound404, 409: error('A new time for an entry KR Homebase wrote itself, a document or email it sent (WORKSTREAM_DATE_LOCKED, API patch 62).'), 422: owner422, 503: unavailable503 },
})

export const moveWorkstreamRoute = defineRoute({
  method: 'post',
  path: '/v1/workstream/{wsid}/move',
  feature: 'workstream',
  summary: "Moves (reassigns) an entry to a client's matter, the chosen one or else the client's .0; the entry leaves any lead.",
  access: STAFF,
  toolAccess: 'workstream:write',
  callNumber: 1,
  toolChannels: ['frame'],
  errors: ['WORKSTREAM_NOT_FOUND', 'WORKSTREAM_CLIENT_NOT_FOUND', 'WORKSTREAM_MATTER_NOT_FOR_CLIENT', 'WORKSTREAM_GENERAL_MATTER_MISSING', 'WORKSTREAM_UNAVAILABLE'],
  sideEffects: WRITES,
  request: { params: WorkstreamParams, body: { content: json(WorkstreamMoveBody), required: true } },
  responses: { 200: savedReply, 404: notFound404, 422: owner422, 503: unavailable503 },
})

export const deleteWorkstreamRoute = defineRoute({
  method: 'delete',
  path: '/v1/workstream/{wsid}',
  feature: 'workstream',
  summary: 'Deletes a WorkStream entry and its comments (super admin).',
  access: { roles: ['super_admin'] },
  toolAccess: 'workstream:write',
  callNumber: 1,
  toolChannels: ['frame'],
  errors: ['WORKSTREAM_NOT_FOUND', 'WORKSTREAM_UNAVAILABLE'],
  sideEffects: ['Deletes workstream_activity (and its comments)', 'Writes audit_log'],
  request: { params: WorkstreamParams },
  responses: { 200: { description: 'Deleted.', content: json(successEnvelope(WorkstreamDeletedData)) }, 404: notFound404, 503: unavailable503 },
})

export const listWorkstreamCommentsRoute = defineRoute({
  method: 'get',
  path: '/v1/workstream/{wsid}/comments',
  feature: 'workstream',
  summary: "An entry's comments (the replies to it), oldest first, with each writer's name.",
  access: STAFF,
  // Open to tools for reading (the requester, Dec 3, 2026); adding, changing and deleting a comment stay closed.
  toolAccess: 'workstream:read',
  callNumber: 1,
  errors: ['WORKSTREAM_NOT_FOUND', 'WORKSTREAM_UNAVAILABLE'],
  sideEffects: ['None'],
  request: { params: WorkstreamParams },
  responses: { 200: { description: 'The comments.', content: json(successEnvelope(WorkstreamCommentsData)) }, 404: notFound404, 503: unavailable503 },
})

export const addWorkstreamCommentRoute = defineRoute({
  method: 'post',
  path: '/v1/workstream/{wsid}/comments',
  feature: 'workstream',
  summary: "Adds a comment (a reply) to an entry as the signed-in person; answers the comment and the entry's new comment count.",
  access: STAFF,
  errors: ['WORKSTREAM_NOT_FOUND', 'WORKSTREAM_COMMENT_REQUIRED', 'WORKSTREAM_UNAVAILABLE'],
  sideEffects: ['Writes workstream_activity_comment', 'Writes audit_log'],
  request: { params: WorkstreamParams, body: { content: json(WorkstreamCommentBody), required: true } },
  responses: {
    200: { description: 'The comment and the new count.', content: json(successEnvelope(WorkstreamCommentSavedData)) },
    404: notFound404,
    422: error('The comment is empty (WORKSTREAM_COMMENT_REQUIRED).'),
    503: unavailable503,
  },
})

const commentNotYours403 = error("Someone else wrote the comment; only its writer may change or delete it (WORKSTREAM_COMMENT_NOT_YOURS).")
const commentNotFound404 = error('No entry with that id (WORKSTREAM_NOT_FOUND), or no such comment on it (WORKSTREAM_COMMENT_NOT_FOUND).')

export const updateWorkstreamCommentRoute = defineRoute({
  method: 'patch',
  path: '/v1/workstream/{wsid}/comments/{commentId}',
  feature: 'workstream',
  summary: "Changes the text of one's own comment on an entry; nobody else's (API patch 64).",
  access: STAFF,
  errors: ['WORKSTREAM_NOT_FOUND', 'WORKSTREAM_COMMENT_NOT_FOUND', 'WORKSTREAM_COMMENT_NOT_YOURS', 'WORKSTREAM_COMMENT_REQUIRED', 'WORKSTREAM_UNAVAILABLE'],
  sideEffects: ['Writes workstream_activity_comment', 'Writes audit_log'],
  request: { params: WorkstreamCommentParams, body: { content: json(WorkstreamCommentBody), required: true } },
  responses: {
    200: { description: "The comment as changed and the entry's comment count.", content: json(successEnvelope(WorkstreamCommentSavedData)) },
    403: commentNotYours403,
    404: commentNotFound404,
    422: error('The comment is empty (WORKSTREAM_COMMENT_REQUIRED).'),
    503: unavailable503,
  },
})

export const deleteWorkstreamCommentRoute = defineRoute({
  method: 'delete',
  path: '/v1/workstream/{wsid}/comments/{commentId}',
  feature: 'workstream',
  summary: "Deletes one's own comment on an entry; nobody else's (API patch 64).",
  access: STAFF,
  errors: ['WORKSTREAM_NOT_FOUND', 'WORKSTREAM_COMMENT_NOT_FOUND', 'WORKSTREAM_COMMENT_NOT_YOURS', 'WORKSTREAM_UNAVAILABLE'],
  sideEffects: ['Deletes workstream_activity_comment', 'Writes audit_log'],
  request: { params: WorkstreamCommentParams },
  responses: {
    200: { description: "Deleted, with the entry's new comment count.", content: json(successEnvelope(WorkstreamCommentDeletedData)) },
    403: commentNotYours403,
    404: commentNotFound404,
    503: unavailable503,
  },
})

/** Maps a WorkStream refusal or a database failure to its reply; anything else is thrown on. */
function workstreamFailure(c: Context<AppEnv>, caught: unknown) {
  if (caught instanceof WorkstreamError) return failure(c, caught.status, caught.code, caught.message, caught.details)
  if (caught instanceof WorkstreamUnavailableError) {
    console.error(JSON.stringify({ requestId: c.get('requestId'), area: 'WORKSTREAM', message: caught.message }))
    return failure(c, 503, 'WORKSTREAM_UNAVAILABLE', 'WorkStream is not available right now.')
  }
  throw caught
}

/** Registers one route. Typed loosely on purpose, as Matters' and Teams': every route shares the shape. */
function handle(app: OpenAPIHono<AppEnv>, route: ReturnType<typeof defineRoute>, tag: string, work: (q: WorkstreamQueries, actor: WorkstreamActor, c: Context<AppEnv>) => Promise<unknown>) {
  app.openapi(route, (async (c: Context<AppEnv>) => {
    const queries = workstreamQueriesFor(c.env)
    const session = c.get('session')
    const serverTool = c.get('tool')?.channel === 'server'
    if (!queries || (!session && !serverTool)) return failure(c, 503, 'WORKSTREAM_UNAVAILABLE', 'WorkStream is not available right now.')
    try {
      const actor: WorkstreamActor = { userId: session?.userId ?? '', email: session?.email ?? null, role: session?.role ?? null, displayName: session?.displayName || session?.email || session?.userId || 'Outside tool', requestId: c.get('requestId') }
      const tool = c.get('tool')
      const found = await work(queries, actor, c)
      // Docs/21 stage B: an entry's time entries are billing; an outside tool sees them only with billing:read.
      const data = tool && !tool.scopes.includes('billing:read') ? withoutTimeEntries(found) : found
      logLine(`WORKSTREAM:${tag}`, c.get('requestId'), { route: route.path })
      return c.json({ ok: true as const, data, requestId: c.get('requestId') }, 200)
    } catch (caught) {
      return workstreamFailure(c, caught)
    }
  }) as any)
}

/** The reply with every entry's `timeEntries` taken out (entries are the objects carrying `wsid` and `subgroups`). */
export function withoutTimeEntries(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(withoutTimeEntries)
  if (!value || typeof value !== 'object') return value
  const out: Record<string, unknown> = {}
  const isEntry = 'wsid' in value && 'subgroups' in value
  for (const [key, item] of Object.entries(value)) {
    if (isEntry && key === 'timeEntries') continue
    out[key] = withoutTimeEntries(item)
  }
  return out
}

const valid = <T,>(c: Context<AppEnv>, part: 'param' | 'query' | 'json') => (c.req as any).valid(part) as T

/**
 * The Tasks rules for an entry's tasks (FB-0017; API patch 82), run as the same person: a task is made, reassigned and
 * read with the Tasks area's own checks and audit rows. An outside tool sees an entry's tasks only with `tasks:read`.
 * Undefined without the database binding.
 */
function taskPortFor(c: Context<AppEnv>, actor: WorkstreamActor, now: string): WorkstreamTaskPort | undefined {
  const queries = taskQueriesFor(c.env)
  if (!queries) return undefined
  const taskActor: TaskActor = { userId: actor.userId, email: actor.email ?? '', role: actor.role ?? '', requestId: actor.requestId }
  return {
    async create({ wsid, ...input }) {
      // The assignees are always given, so the creator's Task Settings default is never asked.
      const saved = await createTask(queries, taskActor, { ...input, workstreamWsid: wsid }, now, async () => false)
      return saved.task.id
    },
    async ofEntries(activityIds) {
      const tool = c.get('tool')
      if (tool && !tool.scopes.includes('tasks:read')) return null
      try {
        return await tasksOfEntries(queries, activityIds)
      } catch (caught) {
        throw caught instanceof TasksUnavailableError ? new WorkstreamUnavailableError(caught) : caught
      }
    },
    async assign(taskId, assigneeUserIds) {
      await replaceTaskAssignees(queries, taskActor, taskId, { userIds: assigneeUserIds }, now)
    },
  }
}

export function registerWorkstream(app: OpenAPIHono<AppEnv>) {
  const now = () => new Date().toISOString()
  // Fixed paths first, so `feed`, `assignees` and `email` are never read as a `{wsid}`.
  handle(app, workstreamFeedRoute, 'feed', (q, actor, c) => feedActivities(q, valid<WorkstreamFeedQuery>(c, 'query'), taskPortFor(c, actor, now())))
  handle(app, workstreamAssigneesRoute, 'assignees', (q) => listAssignees(q))
  handle(app, workstreamRecipientsRoute, 'email-recipients', (q, actor, c) => emailRecipients(q, valid<WorkstreamEmailRecipientsQuery>(c, 'query').clientId, actor.userId))
  handle(app, workstreamEmailPreviewRoute, 'email-preview', (q, actor, c) => previewEmail(q, actor, valid<WorkstreamEmailBody>(c, 'json')))
  handle(app, workstreamEmailSendRoute, 'email-send', (q, actor, c) => sendEmail(q, mailerFor(c.env as never), actor, valid<WorkstreamEmailBody>(c, 'json'), now()))
  handle(app, listWorkstreamRoute, 'list', (q, actor, c) => listActivities(q, valid<WorkstreamListQuery>(c, 'query'), taskPortFor(c, actor, now())))
  handle(app, createWorkstreamRoute, 'create', (q, actor, c) => {
    const at = now()
    return createActivity(q, actor, valid<WorkstreamCreateBody>(c, 'json'), at, taskPortFor(c, actor, at))
  })
  handle(app, getWorkstreamRoute, 'get', (q, actor, c) => getActivity(q, valid<WorkstreamParams>(c, 'param').wsid, taskPortFor(c, actor, now())))
  handle(app, updateWorkstreamRoute, 'update', (q, actor, c) => {
    const at = now()
    return updateActivity(q, actor, valid<WorkstreamParams>(c, 'param').wsid, valid<WorkstreamUpdateBody>(c, 'json'), at, taskPortFor(c, actor, at))
  })
  handle(app, moveWorkstreamRoute, 'move', (q, actor, c) => {
    const at = now()
    const body = valid<WorkstreamMoveBody>(c, 'json')
    return moveActivity(q, actor, valid<WorkstreamParams>(c, 'param').wsid, body.clientId, at, body.matterId, taskPortFor(c, actor, at))
  })
  handle(app, deleteWorkstreamRoute, 'delete', (q, actor, c) => deleteActivity(q, actor, valid<WorkstreamParams>(c, 'param').wsid))
  handle(app, listWorkstreamCommentsRoute, 'comments', (q, actor, c) => listComments(q, actor, valid<WorkstreamParams>(c, 'param').wsid))
  handle(app, addWorkstreamCommentRoute, 'comment-add', (q, actor, c) => addComment(q, actor, valid<WorkstreamParams>(c, 'param').wsid, valid<WorkstreamCommentBody>(c, 'json').body, now()))
  handle(app, updateWorkstreamCommentRoute, 'comment-edit', (q, actor, c) => {
    const params = valid<WorkstreamCommentParams>(c, 'param')
    return updateComment(q, actor, params.wsid, params.commentId, valid<WorkstreamCommentBody>(c, 'json').body, now())
  })
  handle(app, deleteWorkstreamCommentRoute, 'comment-delete', (q, actor, c) => {
    const params = valid<WorkstreamCommentParams>(c, 'param')
    return deleteComment(q, actor, params.wsid, params.commentId)
  })
}
