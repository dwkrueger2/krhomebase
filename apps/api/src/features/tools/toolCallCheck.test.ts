// file: apps/api/src/features/tools/toolCallCheck.test.ts
/**
 * Checking outside tools (API patch 100, stage 6 of docs/05_Outside_Tools.md, section 4a; the requester, Dec 4, 2026):
 * the verdicts, the switch, and what a plugin and a super admin see while KR Homebase stops plugins.
 *
 * Only made-up tools, people and addresses are used; `fetch` is a stand-in. Run: `pnpm --dir apps/api run test`.
 */

import { TOOL_GATEWAY_HEADER, TOOL_GATEWAY_VALUE, TOOL_ID_HEADER } from '@krhomebase/contracts'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp } from '../../app.ts'
import { clearSessionCache } from '../../platform/sessionClient.ts'
import { clearCallCheckMode, decideToolCall, verdictOf, type CheckQueries } from '../../platform/toolCallCheck.ts'
import { clearToolCallLists, type ToolCallListRead } from '../../platform/toolCallList.ts'
import { clearToolCallWatch } from '../../platform/toolCallWatch.ts'
import { createTestD1, signedInEnv } from '../../../test/fakes.ts'
import { clearPermissionCache } from '../permissions/rules.ts'
import type { SavedToolCallList } from './queries.ts'

type Json = Record<string, any>
type Listed = Extract<ToolCallListRead, { state: 'listed' }>
const app = createApp()
const DEPLOYED = 'https://krhomebase.example'
const CONTEXT = 'GET /v1/tools/context'
const OPEN = new Map([['GET /v1/a', 2], ['GET /v1/b', 1]])
const listed = (calls: Record<string, number>): Listed => ({ state: 'listed', kit: '1.4.0', calls })
const json = (value: unknown) => new Response(JSON.stringify(value), { headers: { 'content-type': 'application/json' } })

describe('the verdicts', () => {
  const verdict = (list: ToolCallListRead, kept: Listed | null) => verdictOf(list, kept, OPEN, 'GET /v1/a').verdict
  const notRead: ToolCallListRead = { state: 'not_read', why: 'no answer' }

  it('allows a fine list, stops a list read now that is wrong, and pauses when nothing it may use says it can run', () => {
    expect(verdict(listed({ 'GET /v1/a': 2 }), null)).toBe('allow')
    expect(verdict(listed({ 'GET /v1/a': 1 }), null)).toBe('stop')
    expect(verdict({ state: 'none' }, null)).toBe('stop')
    expect(verdict(notRead, null)).toBe('pause')
    expect(verdict(notRead, listed({ 'GET /v1/a': 1 }))).toBe('pause')
    expect(verdict(notRead, listed({ 'GET /v1/a': 2 }))).toBe('allow')
    expect(verdict({ state: 'local' }, null)).toBe('allow')
  })

  /** Stand-in queries: one kept list per opener, the last good list, and the lists written. */
  function standIn(kept: { opened?: SavedToolCallList; lastGood?: SavedToolCallList }) {
    const saved: string[] = []
    const queries = {
      findCallLists: async () => ({ opened: kept.opened ?? null, lastGood: kept.lastGood ?? null }),
      saveOpenList: async (_toolId: string, openedBy: string) => void saved.push(openedBy),
      saveCallList: async () => {},
      recordWatch: async () => {},
      stopTool: async () => true,
      readCallCheckSetting: async () => null,
    } satisfies CheckQueries
    return { queries, saved }
  }
  const tool = { id: 't1', origin: 'https://tool.example.com' }
  const keep = (calls: Record<string, number>, origin = tool.origin): SavedToolCallList => ({ origin, kit: '1.4.0', calls, readAt: '2026-12-04T00:00:00.000Z' })
  let reads = 0
  let answer: () => Response
  const fetcher = async () => (reads++, answer())
  beforeEach(() => {
    clearToolCallLists()
    reads = 0
    vi.stubGlobal('fetch', fetcher)
  })
  afterEach(() => vi.unstubAllGlobals())
  const decide = (queries: CheckQueries) => decideToolCall(queries, tool, 'u-sam', 'GET /v1/a', 'req-1', { open: OPEN })

  it('judges a call by the list kept for its opener, without reading the tool', async () => {
    const { queries } = standIn({ opened: keep({ 'GET /v1/a': 2 }), lastGood: keep({ 'GET /v1/a': 1 }) })
    expect((await decide(queries)).verdict).toBe('allow')
    expect(reads).toBe(0)
  })

  it('reads the list again before stopping, and lets a tool that was just updated go on', async () => {
    const { queries, saved } = standIn({ opened: keep({ 'GET /v1/a': 1 }) })
    answer = () => json({ kit: '1.4.0', calls: { 'GET /v1/a': 2 } })
    expect(await decide(queries)).toEqual({ verdict: 'allow', problems: [] })
    expect([reads, saved]).toEqual([1, ['u-sam']])
  })

  it('stops when the list read again is wrong too, and pauses when it cannot be read', async () => {
    answer = () => json({ kit: '1.4.0', calls: { 'GET /v1/a': 1 } })
    expect((await decide(standIn({ opened: keep({ 'GET /v1/a': 1 }) }).queries)).verdict).toBe('stop')
    clearToolCallLists()
    answer = () => new Response('broken', { status: 500 })
    const paused = await decide(standIn({ opened: keep({ 'GET /v1/a': 1 }) }).queries)
    expect([paused.verdict, paused.problems.map((problem) => problem.problem)]).toEqual(['pause', ['list_not_read', 'number_changed']])
  })

  it('reads the list when nothing is kept, and does not use a list kept for another address', async () => {
    answer = () => new Response('broken', { status: 500 })
    expect((await decide(standIn({ lastGood: keep({ 'GET /v1/a': 2 }, 'https://old.example.com') }).queries)).verdict).toBe('pause')
    expect(reads).toBe(1)
  })

  it('never judges a tool on a developer\'s computer', async () => {
    const { queries } = standIn({})
    expect(await decideToolCall(queries, { id: 't1', origin: 'http://localhost:5174' }, 'u-sam', 'GET /v1/a', 'req-1', { open: OPEN })).toEqual({ verdict: 'allow', problems: [] })
    expect(reads).toBe(0)
  })
})

describe('stopping plugins through the API', () => {
  let d1: ReturnType<typeof createTestD1>
  /** What the made-up tool serves at /tool-calls.json. */
  let served: () => Response

  function setUp(options: { withoutToolCheckMigration?: boolean } = {}) {
    d1 = createTestD1({ fullSchema: true, ...options })
    d1.sqlite.prepare(`INSERT INTO individual (id, first_name, last_name) VALUES ('i-sam', 'Sam', 'Staff')`).run()
    d1.sqlite.prepare(`INSERT INTO user (id, individual_id, email, password_hash, role, is_active) VALUES ('u-sam', 'i-sam', 'sam@example.com', 'x', 'staff', 1), ('u-admin', NULL, 'admin@example.com', 'x', 'super_admin', 1)`).run()
  }

  beforeEach(() => {
    clearSessionCache()
    clearPermissionCache()
    clearToolCallLists()
    clearToolCallWatch()
    clearCallCheckMode()
    served = () => json({ kit: '1.4.0', calls: { [CONTEXT]: 1 } })
    vi.stubGlobal('fetch', async (input: unknown) => {
      const url = new Request(input as Request).url
      if (url.endsWith('/tool-calls.json')) return served()
      if (url.endsWith('/health-check')) return json({ status: 'ok', version: '1.0.0', meta: { compatibility: { toolKit: '1.5.0' } } })
      return new Response('not found', { status: 404 })
    })
    setUp()
  })
  afterEach(() => vi.unstubAllGlobals())

  async function request(path: string, init: RequestInit, env: unknown) {
    const waiting: Promise<unknown>[] = []
    const context = { waitUntil: (work: Promise<unknown>) => void waiting.push(work), passThroughOnException: () => {}, props: {} }
    const res = await app.request(path, init, env as Env, context as any)
    await Promise.all(waiting)
    return { status: res.status, body: (await res.json()) as Json }
  }

  function call(userId: 'u-sam' | 'u-admin', method: string, path: string, options: { body?: unknown; tool?: string; base?: string } = {}) {
    clearSessionCache()
    const admin = userId === 'u-admin'
    return request(
      path,
      {
        method,
        headers: {
          cookie: `kr_session=test-${userId}`,
          ...(options.body === undefined ? {} : { 'content-type': 'application/json' }),
          ...(options.tool ? { [TOOL_ID_HEADER]: options.tool } : {}),
        },
        body: options.body === undefined ? undefined : JSON.stringify(options.body),
      },
      signedInEnv(admin ? 'super_admin' : 'staff', { krhomebase: d1.db, KR_APP_BASE_URL: options.base ?? DEPLOYED }, userId, admin ? 'admin@example.com' : 'sam@example.com'),
    )
  }

  async function register(over: Record<string, unknown> = {}) {
    const res = await call('u-admin', 'POST', '/v1/tools/registrations', {
      base: 'http://localhost:3011',
      body: { label: 'Viewer', entryUrl: 'https://viewer.example.com/', allowedRoles: ['staff'], permittedUsers: ['sam@example.com'], ...over },
    })
    expect(res.status, JSON.stringify(res.body)).toBe(201)
    return res.body.data as Json
  }

  const use = (clientId: string) => call('u-sam', 'GET', '/v1/tools/context', { tool: clientId })
  const open = (clientId: string) => call('u-sam', 'GET', `/v1/tools/menu/${clientId}/health`)
  const setMode = async (mode: 'watch' | 'stop') => {
    const res = await call('u-admin', 'PUT', '/v1/tools/call-check', { body: { mode } })
    expect(res.status, JSON.stringify(res.body)).toBe(200)
  }
  const toolRow = (id: string) => d1.sqlite.prepare('SELECT status, stopped_at, stopped_because FROM workspace_tool WHERE id = ?').get(id) as Json

  it('keeps the switch, opens it to a super admin only, and refuses Stop before migration 115', async () => {
    expect((await call('u-admin', 'GET', '/v1/tools/call-watch')).body.data).toMatchObject({ mode: 'watch', checkReady: true })
    await setMode('stop')
    expect((await call('u-admin', 'GET', '/v1/tools/call-watch')).body.data.mode).toBe('stop')
    expect(d1.sqlite.prepare(`SELECT COUNT(*) AS n FROM audit_log WHERE resource = 'tools' AND target_id = 'lk_kr_tool_call_check'`).get()).toEqual({ n: 1 })
    expect((await call('u-sam', 'PUT', '/v1/tools/call-check', { body: { mode: 'watch' } })).status).toBe(403)

    setUp({ withoutToolCheckMigration: true })
    clearCallCheckMode()
    const refused = await call('u-admin', 'PUT', '/v1/tools/call-check', { body: { mode: 'stop' } })
    expect([refused.status, refused.body.error.code]).toEqual([409, 'TOOL_CALL_CHECK_NOT_READY'])
    expect((await call('u-admin', 'GET', '/v1/tools/call-watch')).body.data.checkReady).toBe(false)
  })

  it('reads the list when a person opens the plugin, keeps it as theirs, and lets a fine plugin run', async () => {
    const { tool } = await register()
    await setMode('stop')
    const opened = await open(tool.clientId)
    expect(opened.body.data).toMatchObject({ state: 'ok', calls: null })
    expect(d1.sqlite.prepare('SELECT opened_by FROM workspace_tool_open_list').all()).toEqual([{ opened_by: 'u-sam' }])
    expect((await use(tool.clientId)).status).toBe(200)
  })

  it('shuts a plugin down when its calls changed, refuses it from then on, and a super admin turns it back on', async () => {
    const { tool } = await register()
    await setMode('stop')
    served = () => json({ kit: '1.4.0', calls: { [CONTEXT]: 7 } })
    const res = await use(tool.clientId)
    expect([res.status, res.body.error.details.reason]).toEqual([403, 'tool_stopped'])
    const row = toolRow(tool.id)
    expect(row.status).toBe('disabled')
    expect(JSON.parse(row.stopped_because)).toMatchObject([{ problem: 'number_changed', call: CONTEXT, listed: 7, current: 1 }])
    expect(d1.sqlite.prepare(`SELECT COUNT(*) AS n FROM workspace_tool_audit WHERE method = 'STOPPED_BY_KR_HOMEBASE'`).get()).toEqual({ n: 1 })

    served = () => json({ kit: '1.4.0', calls: { [CONTEXT]: 1 } })
    expect((await use(tool.clientId)).body.error.details.reason).toBe('tool_stopped')
    const shown = (await call('u-admin', 'GET', `/v1/tools/registrations/${tool.id}`)).body.data.tool
    expect(shown).toMatchObject({ status: 'disabled', stoppedBecause: [{ problem: 'number_changed' }] })
    expect(shown.stoppedAt).toBeTruthy()

    expect((await call('u-admin', 'PATCH', `/v1/tools/registrations/${tool.id}`, { base: 'http://localhost:3011', body: { status: 'active' } })).status).toBe(200)
    expect(toolRow(tool.id)).toEqual({ status: 'active', stopped_at: null, stopped_because: null })
    clearToolCallLists()
    expect((await use(tool.clientId)).status).toBe(200)
  })

  it('does not stop a plugin updated after the person opened it: the list is read again first', async () => {
    const { tool } = await register()
    await setMode('stop')
    served = () => json({ kit: '1.4.0', calls: { [CONTEXT]: 7 } })
    await call('u-admin', 'PUT', '/v1/tools/call-check', { body: { mode: 'watch' } })
    clearCallCheckMode()
    await open(tool.clientId)
    await setMode('stop')
    // The person's kept list is old; the plugin now serves the right one.
    clearToolCallLists()
    served = () => json({ kit: '1.4.1', calls: { [CONTEXT]: 1 } })
    expect((await use(tool.clientId)).status).toBe(200)
    expect(toolRow(tool.id).status).toBe('active')
    expect(d1.sqlite.prepare(`SELECT kit FROM workspace_tool_open_list WHERE opened_by = 'u-sam'`).get()).toEqual({ kit: '1.4.1' })
  })

  it('pauses a plugin whose list cannot be read and has nothing kept, and lets it run once the list answers', async () => {
    const { tool } = await register()
    await setMode('stop')
    served = () => new Response('broken', { status: 500 })
    const opened = await open(tool.clientId)
    expect(opened.body.data.calls).toMatchObject({ state: 'paused', problems: [{ problem: 'list_not_read' }] })
    const res = await use(tool.clientId)
    expect([res.status, res.body.error.details.reason]).toEqual([403, 'tool_calls_not_read'])
    expect(toolRow(tool.id).status).toBe('active')

    clearToolCallLists()
    served = () => json({ kit: '1.4.0', calls: { [CONTEXT]: 1 } })
    expect((await use(tool.clientId)).status).toBe(200)
  })

  it('tells the frame when opening finds the plugin\'s calls changed', async () => {
    const { tool } = await register()
    await setMode('stop')
    served = () => new Response('no', { status: 404 })
    expect((await open(tool.clientId)).body.data.calls).toMatchObject({ state: 'stopped', problems: [{ problem: 'no_list' }] })
    expect(toolRow(tool.id).status).toBe('disabled')
  })

  it('reads the list when the server gets a token, and refuses the token of a plugin whose calls changed', async () => {
    const { tool, clientSecret } = await register({ serverAccessEnabled: true })
    await setMode('stop')
    const env = { krhomebase: d1.db, KR_APP_BASE_URL: DEPLOYED }
    const gateway = { [TOOL_GATEWAY_HEADER]: TOOL_GATEWAY_VALUE }
    const ask = () => request('/v1/tools/token', { method: 'POST', headers: { 'content-type': 'application/json', ...gateway }, body: JSON.stringify({ grantType: 'client_credentials', clientId: tool.clientId, clientSecret }) }, env)
    expect((await ask()).status).toBe(200)
    expect(d1.sqlite.prepare('SELECT opened_by FROM workspace_tool_open_list').all()).toEqual([{ opened_by: 'server' }])
    clearToolCallLists()
    served = () => json({ kit: '1.4.0', calls: { [CONTEXT]: 7 } })
    const refused = await ask()
    expect([refused.status, refused.body.error.details.reason]).toEqual([403, 'tool_stopped'])
  })

  it('refuses nothing while it only watches, and records what it would do', async () => {
    const { tool } = await register()
    served = () => json({ kit: '1.4.0', calls: { [CONTEXT]: 7 } })
    expect((await open(tool.clientId)).body.data.calls).toBeNull()
    expect((await use(tool.clientId)).status).toBe(200)
    expect(toolRow(tool.id).status).toBe('active')
    expect(d1.sqlite.prepare(`SELECT problem FROM workspace_tool_watch`).all()).toEqual([{ problem: 'number_changed' }])
  })
})
