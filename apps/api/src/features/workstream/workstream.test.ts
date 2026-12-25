// file: apps/api/src/features/workstream/workstream.test.ts
/**
 * Communications / WorkStream (plan 10, stage 2) against an in-memory Schema 9.0 with foreign keys on. Made-up
 * records only. Checks: create (D12 default matter, a chosen matter, a lead entry, HTML cleaned, default assignee,
 * refusals), the list (newest first, paging with a cursor, a `.0` filter that also shows entries without a matter,
 * one type, the owner rule), the feed, a change of only the fields sent, a move to another client's `.0`, delete
 * (super admin only), the assignee list (no client accounts), email recipients, the email preview and send (a
 * stand-in mailer: subject tag, inline logo, the Emails entry), and the audit rows (no note text, no matter id).
 * Since Nov 18, 2026 (FB-0016, FB-0017): one entry with several types (saved, listed under each, changed as a set,
 * kept through a move, removed with the entry), the task made for the Task type and its assignees, `taskError`, and
 * migration 002's repairs run on made-up rows with the live ids.
 * Since Nov 30, 2026 (API patch 63): comments (replies): added as the signed-in person, listed oldest first, counted
 * on every entry, audited without their text, refused when empty, and removed with the entry.
 *
 * Run: pnpm --dir apps/api exec vitest run src/features/workstream/workstream.test.ts
 */

import { readFileSync } from 'node:fs'
import type { DatabaseSync } from 'node:sqlite'
import { cleanNoteHtml, ErrorEnvelope, WorkstreamAssigneesData, WorkstreamCommentSavedData, WorkstreamCommentsData, WorkstreamEmailPreviewData, WorkstreamEmailRecipientsData, WorkstreamListData, WorkstreamSavedData } from '@krhomebase/contracts'
import { beforeEach, describe, expect, it } from 'vitest'
import { createApp } from '../../app.ts'
import type { EmailInput, Mailer } from '../../platform/googleWorkspaceMailer.ts'
import { clearSessionCache } from '../../platform/sessionClient.ts'
import { createTestD1, SIGNED_IN_HEADERS, signedInEnv, WORKSTREAM_TYPES_MIGRATION } from '../../../test/fakes.ts'
import { createWorkstreamQueries } from './queries.ts'
import { activityTypes, changedTypes, createActivity, decodeCursor, plainTextFromHtml, sendEmail, type WorkstreamActor } from './rules.ts'

const app = createApp()
let env: { db: D1Database; sqlite: DatabaseSync }
const run = (sql: string, ...values: Array<string | number | null>) => env.sqlite.prepare(sql).run(...values)
const one = (sql: string, ...values: Array<string | number | null>) => env.sqlite.prepare(sql).get(...values) as Record<string, unknown> | undefined

beforeEach(() => {
  env = createTestD1({ fullSchema: true })
  clearSessionCache()
  run(`INSERT INTO individual (id, first_name, last_name, preferred_name) VALUES ('i-admin', 'Ada', 'Admin', NULL), ('i-sam', 'Samuel Staff', 'Staff', NULL), ('i-ann', 'Ann', 'Client', NULL)`)
  run(
    `INSERT INTO user (id, individual_id, email, password_hash, role) VALUES
       ('u-admin', 'i-admin', 'admin@example.com', 'x', 'super_admin'), ('u-sam', 'i-sam', 'sam@example.com', 'x', 'staff'),
       ('u-client', 'i-ann', 'ann@example.com', 'x', 'client')`,
  )
  run(`INSERT INTO employee (id, user_id, staff_code) VALUES ('emp-sam', 'u-sam', 'SAM1')`)
  run(`INSERT INTO lookup (id, category, value, label) VALUES ('lk_matter_status_open', 'matter_status', 'open', 'Open'), ('lk_practice_area_miscellaneous', 'practice_area', 'misc', 'Misc'), ('lk_party_role_primary_client', 'party_role', 'pc', 'Primary Client')`)
  run(`INSERT INTO client (id, client_number, client_type, display_name, individual_id) VALUES ('cl-55', '055', 'individual', 'Ann Client', 'i-ann')`)
  run(`INSERT INTO client (id, client_number, client_type, display_name) VALUES ('cl-66', '066', 'group', 'Other Family'), ('cl-77', '077', 'group', 'No General')`)
  run(`INSERT INTO individual_contact_method (id, individual_id, contact_type, value, is_primary) VALUES ('icm-1', 'i-ann', 'email', 'Ann@Example.com', 1), ('icm-2', 'i-ann', 'email', 'old@example.com', 0)`)
  run(`UPDATE individual_contact_method SET valid_to = '2026-01-01' WHERE id = 'icm-2'`)
  matter('m55-0', '055.0', 'cl-55')
  matter('m55-1', '055.1', 'cl-55')
  matter('m66-0', '066.0', 'cl-66')
  matter('m77-1', '077.1', 'cl-77')
  run(`INSERT INTO lead (id, individual_id, lcid, source, status, urgency) VALUES ('lead-1', 'i-ann', 'L001', 'manual', 'new', 'normal')`)
})

function matter(id: string, number: string, clientId: string) {
  run(`INSERT INTO matter (id, matter_number, title, practice_area_lookup_id, status_lookup_id, created_by_user_id) VALUES (?, ?, ?, 'lk_practice_area_miscellaneous', 'lk_matter_status_open', 'u-admin')`, id, number, `Matter ${number}`)
  run(`INSERT INTO matter_party (id, matter_id, client_id, party_role_lookup_id, is_primary_client) VALUES (?, ?, ?, 'lk_party_role_primary_client', 1)`, `mp-${id}`, id, clientId)
}

async function call(method: 'GET' | 'POST' | 'PATCH' | 'DELETE', path: string, body?: unknown, role = 'super_admin') {
  clearSessionCache()
  const init: RequestInit = { method, headers: { ...SIGNED_IN_HEADERS, 'content-type': 'application/json' } }
  if (body !== undefined) init.body = JSON.stringify(body)
  return app.request(path, init, signedInEnv(role, { krhomebase: env.db }, role === 'super_admin' ? 'u-admin' : 'u-sam'))
}

async function data<T>(res: Response, schema: { parse: (value: unknown) => T }) {
  expect(res.status).toBe(200)
  return schema.parse(((await res.json()) as { data: unknown }).data)
}

async function errorCode(res: Response, status: number) {
  expect(res.status).toBe(status)
  return ErrorEnvelope.parse(await res.json()).error.code
}

const create = async (body: Record<string, unknown>, role = 'super_admin') => (await data(await call('POST', '/v1/workstream', body, role), WorkstreamSavedData)).activity

describe('note helpers', () => {
  it('reads HTML as text', () => {
    expect(plainTextFromHtml('<p>One &amp; two</p><p>Three<br>four</p>')).toBe('One & two\nThree\nfour')
  })
  it('keeps a WorkStream tag chip (FB-0027): its data-ws attributes, role and tab stop', () => {
    const chip = '<span data-ws-tag="client" data-ws-code="077" role="link" tabindex="0" title="Open client 077 Ann Example" contenteditable="false">077 Ann Example</span>'
    expect(cleanNoteHtml(`Called ${chip} <span data-ws-tag="client" onclick="x()">x</span>`)).toBe(`Called ${chip} x`)
    expect(plainTextFromHtml(`Called ${chip}`)).toBe('Called 077 Ann Example')
  })
  it('refuses a cursor that is not ours', () => {
    expect(() => decodeCursor('not-a-cursor')).toThrow()
  })
})

describe('POST /v1/workstream', () => {
  it('puts a client entry on the client .0 matter when none is chosen (D12), assigns the recorder, audits without the note', async () => {
    const activity = await create({ subgroup: 'PhoneCalls', clientId: 'cl-55', title: ' Called Ann ', note: 'Secret detail', nextSteps: [' Send letter ', ''] }, 'staff')
    expect(activity).toMatchObject({ clientId: 'cl-55', clientNumber: '055', matterId: 'm55-0', matterNumber: '055.0', title: 'Called Ann', note: 'Secret detail', noteHtml: null, nextSteps: ['Send letter'], assigneeUserId: 'u-sam', performedByUserId: 'u-sam' })
    expect(activity.wsid).toMatch(/^[A-Z0-9]{7}$/)
    const audit = one(`SELECT resource, action, matter_id, client_id, new_json FROM audit_log WHERE target_id = ?`, activity.id)
    expect(audit).toMatchObject({ resource: 'workstream', action: 'CREATE', matter_id: null, client_id: 'cl-55' })
    expect(String(audit?.new_json)).not.toContain('Secret detail')
  })

  it('takes a chosen matter and cleans HTML; refuses another client\'s matter, a missing .0, a lead matter and two assignees', async () => {
    const activity = await create({ subgroup: 'Notes', clientId: 'cl-55', matterId: 'm55-1', title: 'Note', noteHtml: '<p>Plan <b>ok</b><script>x</script><img/src="x"/onerror=alert(1)></p>' })
    expect(activity).toMatchObject({ matterNumber: '055.1', noteHtml: '<p>Plan <b>ok</b></p>', note: 'Plan ok' })
    // A note saved before the stronger cleaner is cleaned when it is read.
    run(`UPDATE workstream_activity SET note_body = '<p>Old</p><img/src="x"/onerror=alert(1)>' WHERE wsid = ?`, activity.wsid)
    expect((await data(await call('GET', `/v1/workstream/${activity.wsid}`), WorkstreamSavedData)).activity).toMatchObject({ noteHtml: '<p>Old</p>', note: 'Old' })
    expect(await errorCode(await call('POST', '/v1/workstream', { subgroup: 'Notes', clientId: 'cl-55', matterId: 'm66-0', title: 'X' }), 422)).toBe('WORKSTREAM_MATTER_NOT_FOR_CLIENT')
    expect(await errorCode(await call('POST', '/v1/workstream', { subgroup: 'Notes', clientId: 'cl-77', title: 'X' }), 422)).toBe('WORKSTREAM_GENERAL_MATTER_MISSING')
    expect(await errorCode(await call('POST', '/v1/workstream', { subgroup: 'Notes', leadId: 'lead-1', matterId: 'm55-0', title: 'X' }), 422)).toBe('WORKSTREAM_LEAD_HAS_NO_MATTER')
    expect(await errorCode(await call('POST', '/v1/workstream', { subgroup: 'Notes', clientId: 'cl-55', title: 'X', assigneeUserId: 'u-sam', assigneeContactId: 'i-ann' }), 422)).toBe('WORKSTREAM_ASSIGNEE_CONFLICT')
    expect(await errorCode(await call('POST', '/v1/workstream', { subgroup: 'Notes', clientId: 'cl-none', title: 'X' }), 404)).toBe('WORKSTREAM_CLIENT_NOT_FOUND')
    expect(await errorCode(await call('POST', '/v1/workstream', { subgroup: 'Notes', clientId: 'cl-55', leadId: 'lead-1', title: 'X' }), 422)).toBe('VALIDATION_FAILED')
  })

  it('records a lead entry with no matter, and refuses a client account', async () => {
    expect(await create({ subgroup: 'Emails', leadId: 'lead-1', title: 'Intro' })).toMatchObject({ leadId: 'lead-1', lcid: 'L001', clientId: null, matterId: null })
    expect((await call('POST', '/v1/workstream', { subgroup: 'Notes', clientId: 'cl-55', title: 'X' }, 'client')).status).toBe(403)
  })
})

describe('GET /v1/workstream and the feed', () => {
  it('lists newest first in pages, filters by type, and a .0 filter also shows entries with no matter', async () => {
    const a = await create({ subgroup: 'Notes', clientId: 'cl-55', title: 'First', activityAt: '2026-11-01T10:00:00.000Z' })
    const b = await create({ subgroup: 'PhoneCalls', clientId: 'cl-55', matterId: 'm55-1', title: 'Second', activityAt: '2026-11-02T10:00:00.000Z' })
    const c = await create({ subgroup: 'Notes', clientId: 'cl-55', title: 'Third', activityAt: '2026-11-03T10:00:00.000Z' })
    run(`UPDATE workstream_activity SET matter_id = NULL WHERE id = ?`, a.id)
    const first = await data(await call('GET', '/v1/workstream?clientId=cl-55&limit=2'), WorkstreamListData)
    expect(first.activities.map((row) => row.title)).toEqual(['Third', 'Second'])
    expect(first.nextCursor).toBeTruthy()
    const second = await data(await call('GET', `/v1/workstream?clientId=cl-55&limit=2&cursor=${first.nextCursor}`), WorkstreamListData)
    expect(second.activities.map((row) => row.title)).toEqual(['First'])
    expect(second.nextCursor).toBeNull()
    const general = await data(await call('GET', '/v1/workstream?clientId=cl-55&matterId=m55-0'), WorkstreamListData)
    expect(general.activities.map((row) => row.wsid)).toEqual([c.wsid, a.wsid])
    const calls = await data(await call('GET', '/v1/workstream?clientId=cl-55&subgroup=PhoneCalls'), WorkstreamListData)
    expect(calls.activities.map((row) => row.wsid)).toEqual([b.wsid])
    const feed = await data(await call('GET', '/v1/workstream/feed?limit=10'), WorkstreamListData)
    expect(feed.activities).toHaveLength(3)
  })

  it('needs one owner and a valid cursor', async () => {
    expect(await errorCode(await call('GET', '/v1/workstream'), 422)).toBe('WORKSTREAM_OWNER_REQUIRED')
    expect(await errorCode(await call('GET', '/v1/workstream?clientId=cl-55&cursor=bad'), 422)).toBe('WORKSTREAM_CURSOR_INVALID')
    expect(await errorCode(await call('GET', '/v1/workstream?leadId=lead-none'), 404)).toBe('WORKSTREAM_LEAD_NOT_FOUND')
  })
})

describe('PATCH, move and DELETE /v1/workstream/{wsid}', () => {
  it('changes only the fields sent', async () => {
    const created = await create({ subgroup: 'Notes', clientId: 'cl-55', title: 'Keep', note: 'Body', nextSteps: ['One'] })
    const changed = await data(await call('PATCH', `/v1/workstream/${created.wsid}`, { subgroup: 'WIP', matterId: 'm55-1' }), WorkstreamSavedData)
    expect(changed.activity).toMatchObject({ subgroup: 'WIP', matterNumber: '055.1', title: 'Keep', note: 'Body', nextSteps: ['One'] })
    const cleared = await data(await call('PATCH', `/v1/workstream/${created.wsid}`, { assigneeUserId: null, noteHtml: '<p>New</p>' }), WorkstreamSavedData)
    expect(cleared.activity).toMatchObject({ assigneeUserId: null, assigneeLabel: null, noteHtml: '<p>New</p>', note: 'New' })
    expect(await errorCode(await call('PATCH', '/v1/workstream/ZZZZZZ9', { title: 'X' }), 404)).toBe('WORKSTREAM_NOT_FOUND')
  })

  it('moves an entry to another client .0 matter, leaving the lead', async () => {
    const created = await create({ subgroup: 'Emails', leadId: 'lead-1', title: 'Lead email' })
    const moved = await data(await call('POST', `/v1/workstream/${created.wsid}/move`, { clientId: 'cl-66' }), WorkstreamSavedData)
    expect(moved.activity).toMatchObject({ clientId: 'cl-66', leadId: null, matterId: 'm66-0' })
    expect(await errorCode(await call('POST', `/v1/workstream/${created.wsid}/move`, { clientId: 'cl-77' }), 422)).toBe('WORKSTREAM_GENERAL_MATTER_MISSING')
  })

  it('lets only a super admin delete', async () => {
    const created = await create({ subgroup: 'Notes', clientId: 'cl-55', title: 'Gone' })
    expect((await call('DELETE', `/v1/workstream/${created.wsid}`, undefined, 'staff')).status).toBe(403)
    expect((await call('DELETE', `/v1/workstream/${created.wsid}`)).status).toBe(200)
    expect(one(`SELECT COUNT(*) AS n FROM workstream_activity`)).toEqual({ n: 0 })
  })
})

describe('assignees and email', () => {
  it('lists active staff users with staff codes, never client accounts', async () => {
    const result = await data(await call('GET', '/v1/workstream/assignees', undefined, 'staff'), WorkstreamAssigneesData)
    expect(result.users.map((user) => user.label)).toEqual(['u-admin - Ada Admin', 'SAM1 - Samuel Staff'])
  })

  it('lists a client\'s current addresses and previews the tagged email', async () => {
    const recipients = await data(await call('GET', '/v1/workstream/email/recipients?clientId=cl-55'), WorkstreamEmailRecipientsData)
    expect(recipients.recipients).toEqual([{ email: 'ann@example.com', label: 'Ann Client', primary: true, receivesBills: true, role: 'Account' }])
    const preview = await data(await call('POST', '/v1/workstream/email/preview', { clientId: 'cl-55', to: [], subject: 'Hello [KR 999.9]', message: 'Hi' }), WorkstreamEmailPreviewData)
    expect(preview.subject).toBe('Hello [KR 055.0]')
    expect(preview.html).toContain('data:image/png;base64,')
  })

  it('answers 503 when the mailbox is not set up', async () => {
    expect(await errorCode(await call('POST', '/v1/workstream/email', { clientId: 'cl-55', to: ['ann@example.com'], subject: 'Hi', message: 'Body' }), 503)).toBe('WORKSTREAM_EMAIL_NOT_CONFIGURED')
  })

  it('sends through the mailer with the logo inline and records an Emails entry on the matter', async () => {
    const sent: EmailInput[] = []
    const mailer: Mailer = { sendInvite: async () => ({ sent: false, provider: 'not_configured' }), sendEmail: async (input) => (sent.push(input), { sent: true, provider: 'google_workspace', messageId: 'gm-1' }) }
    const actor: WorkstreamActor = { userId: 'u-sam', email: 'sam@example.com', role: 'staff', displayName: 'Samuel Staff', requestId: 'req-1' }
    const result = await sendEmail(createWorkstreamQueries(env.db), mailer, actor, { clientId: 'cl-55', matterId: 'm55-1', to: ['Ann@Example.com'], cc: [], subject: 'Docs', message: 'Attached.' }, '2026-11-13T12:00:00.000Z')
    expect(result).toMatchObject({ sent: true, messageId: 'gm-1', to: ['ann@example.com'], subject: 'Docs [KR 055.1]', matterNumber: '055.1', workstreamError: null })
    expect(sent[0]).toMatchObject({ sender: 'firm', headers: { 'X-KR-Doc': 'workstream', 'X-KR-Client': '055', 'X-KR-Matter': '055.1' } })
    expect(sent[0]?.inlineImages?.[0]?.contentId).toBe('krhomebase-logo@kruegerrichard.com')
    expect(one(`SELECT subgroup, matter_id, subject FROM workstream_activity WHERE wsid = ?`, result.workstreamWsid)).toEqual({ subgroup: 'Emails', matter_id: 'm55-1', subject: 'Email to Ann Client: Docs [KR 055.1]' })
    // API patch 116: the note names who it went to.
    expect(String(one(`SELECT note_body FROM workstream_activity WHERE wsid = ?`, result.workstreamWsid)?.note_body)).toContain('To: Ann Client <ann@example.com>')
  })

  it('keeps the date of an entry KR Homebase wrote itself, and lets a typed entry move (API patch 62)', async () => {
    const mailer: Mailer = { sendInvite: async () => ({ sent: false, provider: 'not_configured' }), sendEmail: async () => ({ sent: true, provider: 'google_workspace', messageId: 'gm-2' }) }
    const actor: WorkstreamActor = { userId: 'u-sam', email: 'sam@example.com', role: 'staff', displayName: 'Samuel Staff', requestId: 'req-2' }
    const sentAt = '2026-11-13T12:00:00.000Z'
    const result = await sendEmail(createWorkstreamQueries(env.db), mailer, actor, { clientId: 'cl-55', to: ['ann@example.com'], cc: [], subject: 'Docs', message: 'Attached.' }, sentAt)
    const path = `/v1/workstream/${result.workstreamWsid}`
    expect(await errorCode(await call('PATCH', path, { activityAt: '2026-11-12T09:00:00.000Z' }), 409)).toBe('WORKSTREAM_DATE_LOCKED')
    // The same time again is not a change, and the other fields still change.
    const renamed = await data(await call('PATCH', path, { activityAt: sentAt, nextSteps: ['Call Ann'] }), WorkstreamSavedData)
    expect(renamed.activity).toMatchObject({ activityAt: sentAt, nextSteps: ['Call Ann'] })
    const typed = await create({ subgroup: 'Notes', clientId: 'cl-55', title: 'Email to the title company', note: 'Sent the release.' })
    const moved = await data(await call('PATCH', `/v1/workstream/${typed.wsid}`, { activityAt: '2026-11-12T09:00:00.000Z' }), WorkstreamSavedData)
    expect(moved.activity.activityAt).toBe('2026-11-12T09:00:00.000Z')
  })
})

describe('multi-type lists and reassigning (Nov 13, 2026)', () => {
  it('lists several types at once and refuses an unknown one', async () => {
    await create({ subgroup: 'Notes', clientId: 'cl-55', title: 'N' })
    await create({ subgroup: 'PhoneCalls', clientId: 'cl-55', title: 'P' })
    await create({ subgroup: 'Emails', clientId: 'cl-55', title: 'E' })
    const two = await data(await call('GET', '/v1/workstream/feed?subgroups=Notes,PhoneCalls'), WorkstreamListData)
    expect(two.activities.map((row) => row.title).sort()).toEqual(['N', 'P'])
    expect(await errorCode(await call('GET', '/v1/workstream?clientId=cl-55&subgroups=Notes,Bogus'), 422)).toBe('WORKSTREAM_SUBGROUP_INVALID')
  })

  it('keeps an entry\'s types through a reassign', async () => {
    const created = await create({ subgroup: 'Notes', subgroups: ['Notes', 'WIP'], clientId: 'cl-66', title: 'Two types' })
    const moved = await data(await call('POST', `/v1/workstream/${created.wsid}/move`, { clientId: 'cl-55' }), WorkstreamSavedData)
    expect(moved.activity.subgroups).toEqual(['Notes', 'WIP'])
  })

  it('reassigns an entry to a chosen matter of another client (D16), and refuses a matter of a third client', async () => {
    const created = await create({ subgroup: 'Notes', clientId: 'cl-66', title: 'Internal note' })
    const moved = await data(await call('POST', `/v1/workstream/${created.wsid}/move`, { clientId: 'cl-55', matterId: 'm55-1' }), WorkstreamSavedData)
    expect(moved.activity).toMatchObject({ clientId: 'cl-55', matterNumber: '055.1' })
    expect(await errorCode(await call('POST', `/v1/workstream/${created.wsid}/move`, { clientId: 'cl-55', matterId: 'm66-0' }), 422)).toBe('WORKSTREAM_MATTER_NOT_FOR_CLIENT')
  })
})

describe('several types on one entry and its task (FB-0016, FB-0017; Nov 18, 2026)', () => {
  it('saves one entry with every type chosen, the main one first, and finds it under each type', async () => {
    const activity = await create({ subgroup: 'PhoneCalls', subgroups: ['SentFiles', 'PhoneCalls', 'Notes'], clientId: 'cl-55', title: 'Called and sent' })
    expect(activity.subgroup).toBe('PhoneCalls')
    expect(activity.subgroups).toEqual(['PhoneCalls', 'Notes', 'SentFiles'])
    expect(one(`SELECT COUNT(*) AS n FROM workstream_activity`)).toEqual({ n: 1 })
    expect(one(`SELECT group_concat(subgroup) AS types FROM (SELECT subgroup FROM workstream_activity_type WHERE activity_id = ? ORDER BY subgroup)`, activity.id)).toEqual({ types: 'Notes,SentFiles' })
    for (const type of ['PhoneCalls', 'SentFiles', 'Notes']) {
      const list = await data(await call('GET', `/v1/workstream?clientId=cl-55&subgroup=${type}`), WorkstreamListData)
      expect(list.activities.map((row) => row.wsid)).toEqual([activity.wsid])
    }
    const feed = await data(await call('GET', '/v1/workstream/feed?subgroups=SentFiles,WIP'), WorkstreamListData)
    expect(feed.activities.map((row) => row.wsid)).toEqual([activity.wsid])
    expect((await data(await call('GET', '/v1/workstream?clientId=cl-55&subgroup=Tasks'), WorkstreamListData)).activities).toEqual([])
    expect(one(`SELECT COUNT(*) AS n FROM task`)).toEqual({ n: 0 })
  })

  it('makes a task for the Task type with the chosen assignees, linked both ways', async () => {
    const saved = await data(await call('POST', '/v1/workstream', { subgroup: 'Notes', subgroups: ['Notes', 'Tasks'], clientId: 'cl-55', matterId: 'm55-1', title: 'Follow up', assigneeUserIds: ['u-sam', 'u-admin', 'u-sam'] }), WorkstreamSavedData)
    expect(saved.taskError).toBeNull()
    const { activity } = saved
    expect(activity).toMatchObject({ subgroups: ['Notes', 'Tasks'], assigneeUserId: 'u-sam', assigneeLabel: 'Samuel Staff', assigneeUserIds: ['u-sam', 'u-admin'] })
    expect(activity.taskId).toMatch(/^[A-Z0-9]{7}$/)
    expect(one(`SELECT title, description, status, client_id, matter_id, assigned_to_user_id, created_by_user_id FROM task WHERE id = ?`, activity.taskId)).toEqual({
      title: 'Follow up',
      description: null,
      status: 'open',
      client_id: 'cl-55',
      matter_id: 'm55-1',
      assigned_to_user_id: 'u-sam',
      created_by_user_id: 'u-admin',
    })
    expect(one(`SELECT COUNT(*) AS n FROM task_assignee WHERE task_id = ? AND is_current = 1`, activity.taskId)).toEqual({ n: 2 })
    expect(one(`SELECT workstream_activity_id AS entry FROM task WHERE id = ?`, activity.taskId)).toEqual({ entry: activity.id })
    expect(activity.tasks).toMatchObject([{ id: activity.taskId, title: 'Follow up', entry: { wsid: activity.wsid, taskCount: 1 } }])
  })

  it('assigns the task to the person saving when no assignee is chosen, and to nobody for an empty list', async () => {
    const mine = await create({ subgroup: 'Tasks', clientId: 'cl-55', title: 'Mine' }, 'staff')
    expect(mine.assigneeUserIds).toEqual(['u-sam'])
    const nobody = await create({ subgroup: 'Tasks', clientId: 'cl-55', title: 'Nobody', assigneeUserIds: [] })
    expect(nobody).toMatchObject({ assigneeUserId: null, assigneeUserIds: [] })
    expect(nobody.taskId).toBeTruthy()
  })

  it('refuses a task assignee who is not active staff, before anything is saved', async () => {
    expect(await errorCode(await call('POST', '/v1/workstream', { subgroup: 'Tasks', clientId: 'cl-55', title: 'X', assigneeUserIds: ['u-client'] }), 422)).toBe('WORKSTREAM_ASSIGNEE_NOT_FOUND')
    expect(one(`SELECT COUNT(*) AS n FROM workstream_activity`)).toEqual({ n: 0 })
  })

  it('changes the types as a whole set, adds the task when Task is added, and sends assignees to the task', async () => {
    const created = await create({ subgroup: 'Notes', clientId: 'cl-55', title: 'Note first' })
    expect(created.taskId).toBeNull()
    const added = await data(await call('PATCH', `/v1/workstream/${created.wsid}`, { subgroups: ['Tasks', 'Notes'], assigneeUserIds: ['u-sam'] }), WorkstreamSavedData)
    expect(added.activity).toMatchObject({ subgroup: 'Notes', subgroups: ['Notes', 'Tasks'], assigneeUserIds: ['u-sam'] })
    const taskId = added.activity.taskId
    expect(taskId).toBeTruthy()
    const reassigned = await data(await call('PATCH', `/v1/workstream/${created.wsid}`, { assigneeUserIds: ['u-admin'] }), WorkstreamSavedData)
    expect(reassigned.activity).toMatchObject({ taskId, assigneeUserId: 'u-admin', assigneeUserIds: ['u-admin'] })
    expect(one(`SELECT user_id FROM task_assignee WHERE task_id = ? AND is_current = 1`, taskId)).toEqual({ user_id: 'u-admin' })
    // Taking Task away keeps the task; the entry keeps its link.
    const dropped = await data(await call('PATCH', `/v1/workstream/${created.wsid}`, { subgroups: ['Notes'] }), WorkstreamSavedData)
    expect(dropped.activity).toMatchObject({ subgroups: ['Notes'], taskId })
    expect(one(`SELECT COUNT(*) AS n FROM task`)).toEqual({ n: 1 })
    expect(await errorCode(await call('PATCH', `/v1/workstream/${created.wsid}`, { assigneeUserIds: ['u-sam'] }), 422)).toBe('WORKSTREAM_TASK_TYPE_REQUIRED')
    // The type rows go with the entry.
    run(`INSERT INTO workstream_activity_type (activity_id, subgroup, created_at) VALUES (?, 'WIP', 'now')`, created.id)
    expect((await call('DELETE', `/v1/workstream/${created.wsid}`)).status).toBe(200)
    expect(one(`SELECT COUNT(*) AS n FROM workstream_activity_type`)).toEqual({ n: 0 })
  })

  it('writes several tasks with an entry, in order, each with its own date, priority and people (API patch 82)', async () => {
    const activity = await create({ subgroup: 'Notes', clientId: 'cl-55', title: 'Call', tasks: [{ title: 'File the deed', dueDate: '2026-12-04', priority: 'high', assigneeUserIds: ['u-sam', 'u-admin'] }, {}, { title: 'Nobody yet', assigneeUserIds: [] }] })
    expect(activity.subgroups).toEqual(['Notes', 'Tasks'])
    expect(activity.tasks!.map((task) => [task.title, task.dueDate, task.priority, task.assignees.map((person) => person.userId)])).toEqual([
      ['File the deed', '2026-12-04', 'high', ['u-sam', 'u-admin']],
      ['Call', null, 'normal', ['u-admin']],
      ['Nobody yet', null, 'normal', []],
    ])
    expect(activity.taskId).toBe(activity.tasks![0]!.id)
    const more = await data(await call('PATCH', `/v1/workstream/${activity.wsid}`, { tasks: [{ title: 'Later' }] }), WorkstreamSavedData)
    expect(more.taskError).toBeNull()
    expect(more.activity.tasks!.map((task) => task.title)).toEqual(['File the deed', 'Call', 'Nobody yet', 'Later'])
    const feed = await data(await call('GET', '/v1/workstream/feed'), WorkstreamListData)
    expect(feed.activities[0]!.tasks).toHaveLength(4)
    expect(await errorCode(await call('POST', '/v1/workstream', { subgroup: 'Notes', clientId: 'cl-55', title: 'X', tasks: [{ assigneeUserIds: ['u-client'] }] }), 422)).toBe('WORKSTREAM_ASSIGNEE_NOT_FOUND')
    // A moved entry takes its tasks along; a deleted one leaves them.
    await call('POST', `/v1/workstream/${activity.wsid}/move`, { clientId: 'cl-66' })
    expect(one(`SELECT COUNT(*) AS n FROM task WHERE client_id = 'cl-66' AND matter_id = 'm66-0'`)).toEqual({ n: 4 })
    await call('DELETE', `/v1/workstream/${activity.wsid}`)
    expect(one(`SELECT COUNT(*) AS n FROM task WHERE workstream_activity_id IS NULL`)).toEqual({ n: 4 })
  })

  it('filters by who entered it, who is assigned or mentioned, when, and open tasks (API patch 84)', async () => {
    const byAdmin = await create({ subgroup: 'Notes', clientId: 'cl-55', title: 'By admin', activityAt: '2026-11-01T10:00:00.000Z', assigneeUserId: 'u-sam' })
    const bySam = await create({ subgroup: 'Notes', clientId: 'cl-66', title: 'By Sam', activityAt: '2026-11-20T10:00:00.000Z', noteHtml: '<p>Ask <span data-ws-tag="user" data-ws-code="u-admin" role="link">Ada</span></p>' }, 'staff')
    const tasked = await create({ subgroup: 'Notes', clientId: 'cl-55', title: 'Tasked', activityAt: '2026-11-25T10:00:00.000Z', tasks: [{ title: 'Do', assigneeUserIds: ['u-sam'] }] })
    const titles = async (query: string) => (await data(await call('GET', `/v1/workstream/feed?${query}`), WorkstreamListData)).activities.map((row) => row.title)
    expect(await titles('enteredByUserId=u-sam')).toEqual(['By Sam'])
    expect(await titles('assignedUserId=u-sam')).toEqual(['Tasked', 'By Sam', 'By admin'])
    expect(await titles('mentionsUserId=u-admin')).toEqual(['By Sam'])
    expect(await titles('mentionsUserId=u-sam')).toEqual([])
    expect(await titles('from=2026-11-20T00:00:00.000Z&to=2026-11-25T00:00:00.000Z')).toEqual(['By Sam'])
    expect(await titles('openTasks=true')).toEqual(['Tasked'])
    expect(await titles('enteredByUserId=u-admin&openTasks=true')).toEqual(['Tasked'])
    await call('PATCH', `/v1/tasks/${tasked.taskId}`, { status: 'completed' })
    expect(await titles('openTasks=true')).toEqual([])
    expect((await data(await call('GET', '/v1/workstream?clientId=cl-55&from=2026-11-10T00:00:00.000Z'), WorkstreamListData)).activities.map((row) => row.wsid)).toEqual([tasked.wsid])
    // Older rows keep another time format.
    run(`UPDATE workstream_activity SET activity_at = '2026-11-20 10:00:00' WHERE id IN (?, ?)`, byAdmin.id, bySam.id)
    expect(await titles('from=2026-11-20T00:00:00.000Z&to=2026-11-21T00:00:00.000Z')).toHaveLength(2)
    expect((await call('GET', '/v1/workstream/feed?from=yesterday')).status).toBe(422)
  })

  it("shows only a lead's entries, or only a client's, in the feed (owner, API patch 121)", async () => {
    await create({ subgroup: 'Notes', clientId: 'cl-55', title: 'Client note', activityAt: '2026-11-01T10:00:00.000Z' })
    await create({ subgroup: 'Notes', leadId: 'lead-1', title: 'Lead note', activityAt: '2026-11-02T10:00:00.000Z' })
    const titles = async (query: string) => (await data(await call('GET', `/v1/workstream/feed?${query}`), WorkstreamListData)).activities.map((row) => row.title)
    expect(await titles('owner=lead')).toEqual(['Lead note'])
    expect(await titles('owner=client')).toEqual(['Client note'])
    expect(await titles('owner=lead&subgroups=Emails')).toEqual([])
    expect((await call('GET', '/v1/workstream/feed?owner=firm')).status).toBe(422)
  })

  it("the firm LeadStream holds leads, open proposals and proposal notices, and never a settled client's own entries (API patch 155)", async () => {
    await create({ subgroup: 'Notes', clientId: 'cl-55', title: 'Client note', activityAt: '2026-11-01T10:00:00.000Z' })
    await create({ subgroup: 'Notes', clientId: 'cl-66', title: 'Account of an open proposal', activityAt: '2026-11-02T10:00:00.000Z' })
    await create({ subgroup: 'Notes', leadId: 'lead-1', title: 'Lead note', activityAt: '2026-11-03T10:00:00.000Z' })
    const titles = async (query: string) => (await data(await call('GET', `/v1/workstream/feed?${query}`), WorkstreamListData)).activities.map((row) => row.title)
    // An account saved as 'proposed' by the old default is a client, not a proposal.
    run("UPDATE client SET prospect_status = 'proposed' WHERE id IN ('cl-55', 'cl-66')")
    expect(await titles('owner=leadstream')).toEqual(['Lead note'])
    run("UPDATE client SET proposal_sent_at = '2026-11-02T09:00:00.000Z' WHERE id = 'cl-66'")
    expect(await titles('owner=leadstream')).toEqual(['Lead note', 'Account of an open proposal'])
    expect(await titles('hideOpenProposals=true')).toEqual(['Lead note', 'Client note'])
    // Declined: the account's entries leave, its notice stays.
    await create({ subgroup: 'Notes', clientId: 'cl-66', title: 'Proposal declined', activityAt: '2026-11-04T10:00:00.000Z' })
    run("UPDATE client SET proposal_declined_at = '2026-11-04T10:00:00.000Z' WHERE id = 'cl-66'")
    expect(await titles('owner=leadstream')).toEqual(['Proposal declined', 'Lead note'])
    expect(await titles('proposalNotices=true')).toEqual(['Proposal declined'])
    // With a lead on that account the lead has its own copy, so the account's is left out.
    run("UPDATE lead SET proposal_client_id = 'cl-66' WHERE id = 'lead-1'")
    expect(await titles('owner=leadstream')).toEqual(['Lead note'])
  })

  it('answers the newest entry of each client or lead with latest, page by page (API patch 155)', async () => {
    await create({ subgroup: 'Notes', clientId: 'cl-55', title: 'Older 55', activityAt: '2026-11-01T10:00:00.000Z' })
    await create({ subgroup: 'Emails', clientId: 'cl-55', title: 'Newest 55', activityAt: '2026-11-05T10:00:00.000Z' })
    await create({ subgroup: 'Notes', clientId: 'cl-66', title: 'Only 66', activityAt: '2026-11-02T10:00:00.000Z' })
    await create({ subgroup: 'Notes', leadId: 'lead-1', title: 'Lead note', activityAt: '2026-11-03T10:00:00.000Z' })
    const read = async (query: string) => data(await call('GET', `/v1/workstream/feed?latest=true&${query}`), WorkstreamListData)
    const titles = async (query: string) => (await read(query)).activities.map((row) => row.title)
    expect(await titles('')).toEqual(['Newest 55', 'Lead note', 'Only 66'])
    expect(await titles('owner=client')).toEqual(['Newest 55', 'Only 66'])
    // The other filters are asked first: the newest note of 55 is its older entry.
    expect(await titles('owner=client&subgroups=Notes')).toEqual(['Only 66', 'Older 55'])
    const first = await read('owner=client&limit=1')
    expect(await titles(`owner=client&limit=1&cursor=${encodeURIComponent(first.nextCursor!)}`)).toEqual(['Only 66'])
  })

  it('renames its only task with the entry while both have the same title (API patch 82)', async () => {
    const one1 = await create({ subgroup: 'Tasks', clientId: 'cl-55', title: 'Same' })
    const renamed = await data(await call('PATCH', `/v1/workstream/${one1.wsid}`, { title: 'New name' }), WorkstreamSavedData)
    expect(renamed.activity.tasks!.map((task) => task.title)).toEqual(['New name'])
    await call('PATCH', `/v1/tasks/${renamed.activity.taskId}`, { title: 'Own name' })
    await call('PATCH', `/v1/workstream/${one1.wsid}`, { title: 'Entry name' })
    const apart = await data(await call('PATCH', `/v1/workstream/${one1.wsid}`, { note: 'x' }), WorkstreamSavedData)
    expect(apart.activity.title).toBe('Entry name')
  })

  it('works out the changed types: a whole set keeps the main type when it can, a main type alone keeps the others', () => {
    expect(changedTypes(['Notes'], { subgroups: ['Tasks', 'Notes'] })).toEqual(['Notes', 'Tasks'])
    expect(changedTypes(['Notes', 'Tasks'], { subgroups: ['Tasks'] })).toEqual(['Tasks'])
    expect(changedTypes(['Notes', 'Tasks'], { subgroups: ['Tasks', 'Notes'], subgroup: 'Tasks' })).toEqual(['Tasks', 'Notes'])
    expect(changedTypes(['Notes', 'Tasks'], { subgroup: 'WIP' })).toEqual(['WIP', 'Tasks'])
    expect(changedTypes(['Notes', 'Tasks'], { subgroups: ['Notes', 'Tasks'] })).toBeNull()
    expect(changedTypes(['Notes'], {})).toBeNull()
    expect(activityTypes('PhoneCalls', ['Notes', 'PhoneCalls'])).toEqual(['PhoneCalls', 'Notes'])
  })

  it('reports a task that could not be made in taskError, and the entry stands', async () => {
    const queries = createWorkstreamQueries(env.db)
    const actor: WorkstreamActor = { userId: 'u-admin', email: 'admin@example.com', role: 'super_admin', displayName: 'Ada Admin', requestId: 'req-2' }
    const failing = { create: async () => Promise.reject(Object.assign(new Error('no'), { code: 'TASK_MATTER_NOT_FOR_CLIENT' })), assign: async () => undefined, ofEntries: async () => null }
    const saved = await createActivity(queries, actor, { subgroup: 'Tasks', clientId: 'cl-55', title: 'Stands' }, '2026-11-18T12:00:00.000Z', failing)
    expect(saved.taskError).toBe('TASK_MATTER_NOT_FOR_CLIENT')
    expect(saved.activity).toMatchObject({ title: 'Stands', taskId: null })
    const withoutTasks = await createActivity(queries, actor, { subgroup: 'Tasks', clientId: 'cl-55', title: 'No port' }, '2026-11-18T12:00:00.000Z')
    expect(withoutTasks.taskError).toBe('WORKSTREAM_TASK_UNAVAILABLE')
  })
})

describe('comments: the replies to an entry (API patch 63)', () => {
  it('adds comments as the signed-in person, lists them oldest first and counts them on every entry', async () => {
    const entry = await create({ subgroup: 'Notes', clientId: 'cl-55', title: 'Call back' })
    expect(entry.commentCount).toBe(0)
    const first = await data(await call('POST', `/v1/workstream/${entry.wsid}/comments`, { body: '  Called, left a message.  ' }), WorkstreamCommentSavedData)
    expect(first.comment).toMatchObject({ userId: 'u-admin', authorLabel: 'Ada Admin', body: 'Called, left a message.' })
    expect(first.commentCount).toBe(1)
    const second = await data(await call('POST', `/v1/workstream/${entry.wsid}/comments`, { body: 'She called back.' }, 'staff'), WorkstreamCommentSavedData)
    expect(second.comment.authorLabel).toBe('Samuel Staff')
    expect(second.commentCount).toBe(2)
    run(`UPDATE workstream_activity_comment SET created_at = '2026-01-01T00:00:00.000Z' WHERE id = ?`, first.comment.id)
    const listed = await data(await call('GET', `/v1/workstream/${entry.wsid}/comments`), WorkstreamCommentsData)
    expect(listed.comments.map((comment) => comment.body)).toEqual(['Called, left a message.', 'She called back.'])
    const feed = await data(await call('GET', '/v1/workstream/feed'), WorkstreamListData)
    expect(feed.activities.find((row) => row.wsid === entry.wsid)?.commentCount).toBe(2)
    const one = await data(await call('GET', `/v1/workstream/${entry.wsid}`), WorkstreamSavedData)
    expect(one.activity.commentCount).toBe(2)
    const audit = env.sqlite.prepare(`SELECT new_json FROM audit_log WHERE action = 'COMMENT'`).all() as Array<{ new_json: string }>
    expect(audit).toHaveLength(2)
    expect(audit.map((row) => row.new_json).join(' ')).not.toContain('left a message')
  })

  it('refuses an empty comment and an unknown entry, and removes the comments with the entry', async () => {
    const entry = await create({ subgroup: 'Notes', clientId: 'cl-55', title: 'Short' })
    expect(await errorCode(await call('POST', `/v1/workstream/${entry.wsid}/comments`, { body: '   ' }), 422)).toBe('VALIDATION_FAILED')
    expect(await errorCode(await call('POST', '/v1/workstream/ZZZZ999/comments', { body: 'Hi' }), 404)).toBe('WORKSTREAM_NOT_FOUND')
    expect(await errorCode(await call('GET', '/v1/workstream/ZZZZ999/comments'), 404)).toBe('WORKSTREAM_NOT_FOUND')
    await data(await call('POST', `/v1/workstream/${entry.wsid}/comments`, { body: 'Hi' }), WorkstreamCommentSavedData)
    expect((await call('DELETE', `/v1/workstream/${entry.wsid}`)).status).toBe(200)
    expect(one('SELECT COUNT(*) AS total FROM workstream_activity_comment')?.total).toBe(0)
  })
})

describe('changing and deleting one\'s own comment (API patch 64)', () => {
  it('lets the writer change and delete their comment, and refuses everyone else, a super admin too', async () => {
    const entry = await create({ subgroup: 'Notes', clientId: 'cl-55', title: 'Follow up' })
    const mine = await data(await call('POST', `/v1/workstream/${entry.wsid}/comments`, { body: 'First try' }, 'staff'), WorkstreamCommentSavedData)
    const admins = await data(await call('POST', `/v1/workstream/${entry.wsid}/comments`, { body: 'Admin note' }), WorkstreamCommentSavedData)
    const path = `/v1/workstream/${entry.wsid}/comments/${mine.comment.id}`
    // Each comment says whether the signed-in person wrote it.
    const asStaff = await data(await call('GET', `/v1/workstream/${entry.wsid}/comments`, undefined, 'staff'), WorkstreamCommentsData)
    expect(asStaff.comments.map((comment) => comment.byViewer)).toEqual([true, false])
    const changed = await data(await call('PATCH', path, { body: '  Second try  ' }, 'staff'), WorkstreamCommentSavedData)
    expect(changed.comment).toMatchObject({ id: mine.comment.id, body: 'Second try', byViewer: true })
    expect(changed.comment.updatedAt).toBeTruthy()
    expect(changed.commentCount).toBe(2)
    expect(one('SELECT note_body FROM workstream_activity_comment WHERE id = ?', mine.comment.id)?.note_body).toBe('Second try')
    // The super admin did not write it: refused, and nothing was written.
    expect(await errorCode(await call('PATCH', path, { body: 'Taken over' }), 403)).toBe('WORKSTREAM_COMMENT_NOT_YOURS')
    expect(await errorCode(await call('DELETE', path), 403)).toBe('WORKSTREAM_COMMENT_NOT_YOURS')
    expect(await errorCode(await call('PATCH', path, { body: '   ' }, 'staff'), 422)).toBe('VALIDATION_FAILED')
    expect(await errorCode(await call('DELETE', `/v1/workstream/${entry.wsid}/comments/wsc_missing`, undefined, 'staff'), 404)).toBe('WORKSTREAM_COMMENT_NOT_FOUND')
    const deleted = (await (await call('DELETE', path, undefined, 'staff')).json()) as { data: { deleted: boolean; commentCount: number } }
    expect(deleted.data).toMatchObject({ deleted: true, commentCount: 1 })
    const left = await data(await call('GET', `/v1/workstream/${entry.wsid}/comments`), WorkstreamCommentsData)
    expect(left.comments.map((comment) => comment.id)).toEqual([admins.comment.id])
    const audit = env.sqlite.prepare(`SELECT action, new_json FROM audit_log WHERE action IN ('COMMENT_EDIT', 'COMMENT_DELETE') ORDER BY created_at`).all() as Array<{ action: string; new_json: string }>
    expect(audit.map((row) => row.action)).toEqual(['COMMENT_EDIT', 'COMMENT_DELETE'])
    expect(audit.map((row) => row.new_json).join(' ')).not.toContain('try')
  })
})

describe('migration 002 repairs (FB-0016, FB-0017)', () => {
  /** The file's repair statements (after the table and before its log row), run again on rows made to match. */
  function repairs(): string {
    const sql = readFileSync(WORKSTREAM_TYPES_MIGRATION, 'utf8')
    return sql.slice(sql.indexOf('-- 2a.'), sql.indexOf('-- Last statement'))
  }

  function entry(id: string, wsid: string, subgroup: string, note: string, steps = '[]') {
    run(
      `INSERT INTO workstream_activity (id, wsid, client_id, matter_id, subgroup, activity_at, subject, note_body, note_format, next_steps_json, assignee_user_id, performed_by_user_id, created_at, updated_at)
       VALUES (?, ?, 'cl-55', 'm55-0', ?, '2026-11-17T14:04:30.000Z', 'Follow up', ?, 'plain', ?, 'u-sam', 'u-sam', '2026-11-17T14:04:30.000Z', '2026-11-17T14:04:30.000Z')`,
      id,
      wsid,
      subgroup,
      note,
      steps,
    )
  }

  it('merges each copy into the entry it copied and makes the task for the Task type', () => {
    entry('wsa_43e99431-0ad4-40e0-b7d7-370bd3ce5c6b', 'HI43VF2', 'PhoneCalls', 'Same')
    entry('wsa_afbd67f7-6c6d-4627-a368-630ed0de1abb', 'FVY4EAM', 'SentFiles', 'Same')
    entry('wsa_026446a6-c710-49a3-9192-cadf05d89d41', 'SHZ7GWE', 'Notes', 'Davis', '["Call back"]')
    entry('wsa_278dd46c-4102-487c-9684-557f8d25b9a0', 'X9OI5W6', 'Tasks', 'Davis')
    env.sqlite.exec(repairs())
    expect(env.sqlite.prepare(`SELECT w.wsid, w.subgroup, t.subgroup AS other, w.task_id FROM workstream_activity w LEFT JOIN workstream_activity_type t ON t.activity_id = w.id ORDER BY w.wsid`).all()).toEqual([
      { wsid: 'HI43VF2', subgroup: 'PhoneCalls', other: 'SentFiles', task_id: null },
      { wsid: 'SHZ7GWE', subgroup: 'Notes', other: 'Tasks', task_id: 'T4K9QWS' },
    ])
    expect(one(`SELECT title, description, status, client_id, matter_id, assigned_to_user_id, created_by_user_id FROM task WHERE id = 'T4K9QWS'`)).toEqual({
      title: 'Follow up',
      description: 'From WorkStream entry WS #SHZ7GWE.',
      status: 'open',
      client_id: 'cl-55',
      matter_id: 'm55-0',
      assigned_to_user_id: 'u-sam',
      created_by_user_id: 'u-sam',
    })
    expect(one(`SELECT user_id, is_current FROM task_assignee WHERE task_id = 'T4K9QWS'`)).toEqual({ user_id: 'u-sam', is_current: 1 })
    expect(env.sqlite.prepare('PRAGMA foreign_key_check').all()).toEqual([])
  })

  it('leaves a pair alone when the copy has changed (another note)', () => {
    entry('wsa_43e99431-0ad4-40e0-b7d7-370bd3ce5c6b', 'HI43VF2', 'PhoneCalls', 'Same')
    entry('wsa_afbd67f7-6c6d-4627-a368-630ed0de1abb', 'FVY4EAM', 'SentFiles', 'Changed since')
    env.sqlite.exec(repairs())
    expect(one(`SELECT COUNT(*) AS n FROM workstream_activity`)).toEqual({ n: 2 })
    expect(one(`SELECT COUNT(*) AS n FROM workstream_activity_type`)).toEqual({ n: 0 })
    expect(one(`SELECT COUNT(*) AS n FROM task`)).toEqual({ n: 0 })
  })
})
