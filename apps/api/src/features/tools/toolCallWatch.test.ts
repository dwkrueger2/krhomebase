// file: apps/api/src/features/tools/toolCallWatch.test.ts
/**
 * Watching outside tools (API patch 99, stage 5 of docs/05_Outside_Tools.md, section 4a): the rule, the recording, and
 * the super admin's route. A tool KR Homebase would stop is recorded and still answered: nothing is refused.
 *
 * Only made-up tools, people and addresses are used; `fetch` is a stand-in. Run: `pnpm --dir apps/api run test`.
 */

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { TOOL_GATEWAY_HEADER, TOOL_GATEWAY_VALUE, TOOL_ID_HEADER } from '@krhomebase/contracts'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp } from '../../app.ts'
import { clearSessionCache } from '../../platform/sessionClient.ts'
import { clearToolCallLists, parseToolCallList, readToolCallList, type ToolCallListRead } from '../../platform/toolCallList.ts'
import { clearToolCallWatch, judgeNowOrSaved, judgeToolCalls, openToolCalls, wouldStop } from '../../platform/toolCallWatch.ts'
import { createTestD1, signedInEnv } from '../../../test/fakes.ts'
import { clearPermissionCache } from '../permissions/rules.ts'

type Json = Record<string, any>
const app = createApp()
const DEPLOYED = 'https://krhomebase.example'
const LOCAL = 'http://localhost:3011'
const CONTEXT = 'GET /v1/tools/context'
const listed = (calls: Record<string, number>): ToolCallListRead => ({ state: 'listed', kit: '1.4.0', calls })
const OPEN = new Map([['GET /v1/a', 2], ['GET /v1/b', 1]])

describe('the rule', () => {
  const kinds = (...args: Parameters<typeof judgeToolCalls>) => judgeToolCalls(...args).map((problem) => problem.problem)

  it('finds nothing when every listed number is the number now', () => {
    expect(judgeToolCalls(listed({ 'GET /v1/a': 2, 'GET /v1/b': 1 }), OPEN, 'GET /v1/a')).toEqual([])
  })

  it('names each kind of problem', () => {
    expect(kinds({ state: 'none' }, OPEN)).toEqual(['no_list'])
    expect(kinds({ state: 'not_read', why: 'no answer' }, OPEN)).toEqual(['list_not_read'])
    expect(kinds(listed({ 'GET /v1/a': 1 }), OPEN)).toEqual(['number_changed'])
    // A number that is too high is just as wrong: the tool was built for a KR Homebase that is not this one.
    expect(kinds(listed({ 'GET /v1/b': 2 }), OPEN)).toEqual(['number_changed'])
    expect(kinds(listed({ 'GET /v1/gone': 1 }), OPEN)).toEqual(['call_unknown'])
    expect(kinds(listed({ 'GET /v1/a': 2 }), OPEN, 'GET /v1/b')).toEqual(['call_not_listed'])
    expect(kinds({ state: 'local' }, OPEN, 'GET /v1/b')).toEqual([])
  })

  it('does not count a list that could not be read as a reason to stop', () => {
    expect(wouldStop(judgeToolCalls({ state: 'not_read', why: 'no answer' }, OPEN))).toBe(false)
    expect(wouldStop(judgeToolCalls({ state: 'none' }, OPEN))).toBe(true)
  })

  it('judges a list that could not be read by the last good one, and by nothing else', () => {
    const notRead: ToolCallListRead = { state: 'not_read', why: 'no answer' }
    const kindsOf = (list: ToolCallListRead, saved: ToolCallListRead | null) => judgeNowOrSaved(list, saved, OPEN, 'GET /v1/a').map((problem) => problem.problem)
    expect(kindsOf(notRead, null)).toEqual(['list_not_read'])
    expect(kindsOf(notRead, listed({ 'GET /v1/a': 2 }))).toEqual(['list_not_read'])
    expect(kindsOf(notRead, listed({ 'GET /v1/a': 1 }))).toEqual(['list_not_read', 'number_changed'])
    expect(kindsOf(notRead, listed({ 'GET /v1/b': 1 }))).toEqual(['list_not_read', 'call_not_listed'])
    // A tool that answers is judged by its answer, not by an older good list.
    expect(kindsOf({ state: 'none' }, listed({ 'GET /v1/a': 2 }))).toEqual(['no_list'])
    expect(kindsOf(listed({ 'GET /v1/a': 2 }), listed({ 'GET /v1/a': 1 }))).toEqual([])
  })

  it('knows every call open to tools, by the same names the kit uses', () => {
    const numbers = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'openapi', 'tool-calls.json'), 'utf8')) as Json
    const named = Object.keys(numbers.calls)
    expect(named.length).toBeGreaterThan(5)
    expect([...openToolCalls().keys()].sort()).toEqual(named.filter((call) => !numbers.calls[call].retired).sort())
  })
})

describe('reading a list', () => {
  beforeEach(() => clearToolCallLists())

  it('takes only a real list', () => {
    expect(parseToolCallList('{"kit":"1.4.0","calls":{"GET /v1/a":1}}')).toEqual(listed({ 'GET /v1/a': 1 }))
    for (const text of ['<html>', 'null', '{}', '{"calls":[]}', '{"calls":{"GET /v1/a":"1"}}', '{"calls":{"GET /v1/a":0}}']) expect(parseToolCallList(text).state).toBe('none')
  })

  it('remembers an answer for 5 minutes and a failure for 1, unless a fresh answer is asked for', async () => {
    let reads = 0
    let status = 200
    const fetcher = async () => (reads++, new Response('{"kit":"1.4.0","calls":{"GET /v1/a":1}}', { status, headers: { 'content-type': 'application/json' } }))
    const read = (now: number, fresh = false) => readToolCallList('https://tool.example.com', { fetcher, now, fresh })
    expect((await read(0)).state).toBe('listed')
    await read(4 * 60_000)
    expect(reads).toBe(1)
    await read(4 * 60_000, true)
    expect(reads).toBe(2)
    status = 500
    expect((await read(10 * 60_000)).state).toBe('not_read')
    await read(10 * 60_000 + 30_000)
    expect(reads).toBe(3)
    await read(10 * 60_000 + 61_000)
    expect(reads).toBe(4)
  })

  it('says "no list" for a tool without the route, and never asks a local address', async () => {
    expect((await readToolCallList('https://tool.example.com', { fetcher: async () => new Response('no', { status: 404 }) })).state).toBe('none')
    const never = vi.fn()
    expect((await readToolCallList('http://localhost:5174', { fetcher: never as any })).state).toBe('local')
    expect(never).not.toHaveBeenCalled()
  })
})

describe('watching through the API', () => {
  let d1: ReturnType<typeof createTestD1>
  /** What the made-up tool serves at /tool-calls.json. */
  let served: () => Response
  let listReads = 0
  const json = (value: unknown) => new Response(JSON.stringify(value), { headers: { 'content-type': 'application/json' } })

  function setUp(options: { withoutToolWatchMigration?: boolean } = {}) {
    d1 = createTestD1({ fullSchema: true, ...options })
    d1.sqlite.prepare(`INSERT INTO individual (id, first_name, last_name) VALUES ('i-sam', 'Sam', 'Staff')`).run()
    d1.sqlite.prepare(`INSERT INTO user (id, individual_id, email, password_hash, role, is_active) VALUES ('u-sam', 'i-sam', 'sam@example.com', 'x', 'staff', 1), ('u-admin', NULL, 'admin@example.com', 'x', 'super_admin', 1)`).run()
  }

  beforeEach(() => {
    clearSessionCache()
    clearPermissionCache()
    clearToolCallLists()
    clearToolCallWatch()
    listReads = 0
    served = () => json({ kit: '1.4.0', calls: { [CONTEXT]: 1 } })
    vi.stubGlobal('fetch', async (input: unknown) => {
      if (!new Request(input as Request).url.endsWith('/tool-calls.json')) return new Response('not found', { status: 404 })
      listReads++
      return served()
    })
    setUp()
  })
  afterEach(() => vi.unstubAllGlobals())

  /** One call, with everything it leaves running after the reply finished before this returns. */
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
      base: LOCAL,
      body: { label: 'Viewer', entryUrl: 'https://viewer.example.com/', allowedRoles: ['staff'], permittedUsers: ['sam@example.com'], ...over },
    })
    expect(res.status, JSON.stringify(res.body)).toBe(201)
    return res.body.data as Json
  }

  const use = (clientId: string, base?: string) => call('u-sam', 'GET', '/v1/tools/context', { tool: clientId, base })
  const rows = () => d1.sqlite.prepare('SELECT problem, call_name, listed_number, current_number FROM workspace_tool_watch ORDER BY problem, call_name').all()
  const watch = async () => (await call('u-admin', 'GET', '/v1/tools/call-watch')).body.data as Json

  it('records a tool that is fine as ok', async () => {
    const { tool } = await register()
    expect((await use(tool.clientId)).status).toBe(200)
    expect(rows()).toEqual([{ problem: 'ok', call_name: '', listed_number: null, current_number: null }])
    const { tools, recording } = await watch()
    expect(recording).toBe(true)
    expect(tools[0]).toMatchObject({ toolId: tool.id, state: 'ok', kit: '1.4.0', listedCalls: 1, savedList: { calls: 1 }, problems: [] })
    expect(tools[0].recorded[0]).toMatchObject({ problem: 'ok', call: null })
  })

  it('answers a tool it would stop, and records why', async () => {
    const { tool } = await register()
    served = () => json({ kit: '1.4.0', calls: { [CONTEXT]: 7 } })
    expect((await use(tool.clientId)).status).toBe(200)
    expect(rows()).toEqual([{ problem: 'number_changed', call_name: CONTEXT, listed_number: 7, current_number: 1 }])
    const [item] = (await watch()).tools
    expect(item.state).toBe('would_stop')
    expect(item.problems).toMatchObject([{ problem: 'number_changed', call: CONTEXT, listed: 7, current: 1 }])
  })

  it('answers a tool with no list, and one that makes a call not on its list', async () => {
    const { tool } = await register()
    served = () => new Response('no', { status: 404 })
    expect((await use(tool.clientId)).status).toBe(200)
    expect(rows()).toMatchObject([{ problem: 'no_list' }])

    clearToolCallLists()
    served = () => json({ kit: '1.4.0', calls: {} })
    expect((await use(tool.clientId)).status).toBe(200)
    expect(rows()).toMatchObject([{ problem: 'call_not_listed', call_name: CONTEXT }, { problem: 'no_list' }])
    // Shown as wrong now while the call is still missing from the list, and not once it is there.
    expect((await watch()).tools[0].problems).toMatchObject([{ problem: 'call_not_listed', call: CONTEXT }])
    served = () => json({ kit: '1.4.0', calls: { [CONTEXT]: 1 } })
    expect((await watch()).tools[0]).toMatchObject({ state: 'ok', problems: [] })
  })

  it('says the list was not read when the tool does not answer, without calling that a stop', async () => {
    const { tool } = await register()
    served = () => {
      throw new Error('no network')
    }
    expect((await use(tool.clientId)).status).toBe(200)
    expect(rows()).toMatchObject([{ problem: 'list_not_read' }])
    expect((await watch()).tools[0].state).toBe('not_read')
  })

  const savedRow = () => d1.sqlite.prepare('SELECT origin, kit, calls_json, read_at FROM workspace_tool_call_list').get() as Json | undefined
  const noAnswer = () => new Response('broken', { status: 500 })

  it('keeps the last good list, and judges by it while the list cannot be read', async () => {
    const { tool } = await register()
    await use(tool.clientId)
    expect(savedRow()).toMatchObject({ origin: 'https://viewer.example.com', kit: '1.4.0', calls_json: JSON.stringify({ [CONTEXT]: 1 }) })

    // Not read, and the kept list is fine: it would keep running.
    clearToolCallLists()
    served = noAnswer
    await use(tool.clientId)
    expect(savedRow()).toMatchObject({ calls_json: JSON.stringify({ [CONTEXT]: 1 }) })
    expect((await watch()).tools[0]).toMatchObject({ state: 'not_read', listedCalls: null, savedList: { kit: '1.4.0', calls: 1 } })

    // The kept lists have an old number: it would be paused although the list does not answer (stage 6).
    d1.sqlite.prepare('UPDATE workspace_tool_call_list SET calls_json = ?').run(JSON.stringify({ [CONTEXT]: 7 }))
    d1.sqlite.prepare('UPDATE workspace_tool_open_list SET calls_json = ?').run(JSON.stringify({ [CONTEXT]: 7 }))
    await use(tool.clientId)
    expect(rows()).toMatchObject([{ problem: 'list_not_read' }, { problem: 'number_changed', listed_number: 7 }, { problem: 'ok' }])
    expect((await watch()).tools[0].state).toBe('would_stop')
  })

  it('keeps a newer list over an older one, never the other way around, and never an answer that is no list', async () => {
    const { tool } = await register()
    await use(tool.clientId)
    // Stage 6: a list is read again when the plugin is opened (its health check), not on every call.
    const again = async (calls: unknown) => {
      clearToolCallLists()
      clearToolCallWatch()
      served = () => json({ kit: '1.4.1', calls })
      expect((await call('u-sam', 'GET', `/v1/tools/menu/${tool.clientId}/health`)).status).toBe(200)
    }
    await again({ [CONTEXT]: 1, 'GET /v1/x': 1 })
    expect(savedRow()).toMatchObject({ kit: '1.4.1', calls_json: JSON.stringify({ [CONTEXT]: 1, 'GET /v1/x': 1 }) })
    await again('not a list')
    expect(savedRow()!.calls_json).toContain('GET /v1/x')
    d1.sqlite.prepare(`UPDATE workspace_tool_call_list SET read_at = '2999-01-01T00:00:00.000Z'`).run()
    await again({ [CONTEXT]: 1 })
    expect(savedRow()!.calls_json).toContain('GET /v1/x')
  })

  it('does not use a list kept for another address', async () => {
    const { tool } = await register()
    await use(tool.clientId)
    for (const table of ['workspace_tool_call_list', 'workspace_tool_open_list']) d1.sqlite.prepare(`UPDATE ${table} SET origin = 'https://old.example.com', calls_json = '{"GET /v1/gone":1}'`).run()
    clearToolCallLists()
    served = noAnswer
    await use(tool.clientId)
    expect(rows()).toMatchObject([{ problem: 'list_not_read' }, { problem: 'ok' }])
    expect((await watch()).tools[0]).toMatchObject({ state: 'not_read', savedList: null })
  })

  it('reads the list and writes the same finding once for many calls', async () => {
    const { tool } = await register()
    await use(tool.clientId)
    d1.sqlite.prepare('DELETE FROM workspace_tool_watch').run()
    await use(tool.clientId)
    await use(tool.clientId)
    expect(rows()).toEqual([])
    expect(listReads).toBe(1)
  })

  it('keeps the first-seen time and moves the last-seen time', async () => {
    const { tool } = await register()
    await use(tool.clientId)
    d1.sqlite.prepare(`UPDATE workspace_tool_watch SET first_seen_at = '2026-01-01', last_seen_at = '2026-01-01'`).run()
    clearToolCallWatch()
    await use(tool.clientId)
    const row = d1.sqlite.prepare('SELECT first_seen_at, last_seen_at FROM workspace_tool_watch').get() as Json
    expect(row.first_seen_at).toBe('2026-01-01')
    expect(row.last_seen_at > '2026-12').toBe(true)
  })

  it('watches server calls too', async () => {
    const { tool, clientSecret } = await register({ serverAccessEnabled: true })
    const env = { krhomebase: d1.db, KR_APP_BASE_URL: DEPLOYED }
    const gateway = { [TOOL_GATEWAY_HEADER]: TOOL_GATEWAY_VALUE }
    const token = await request('/v1/tools/token', { method: 'POST', headers: { 'content-type': 'application/json', ...gateway }, body: JSON.stringify({ grantType: 'client_credentials', clientId: tool.clientId, clientSecret }) }, env)
    const res = await request('/v1/tools/context', { headers: { ...gateway, authorization: `Bearer ${token.body.data.accessToken}` } }, env)
    expect(res.status).toBe(200)
    expect(rows()).toMatchObject([{ problem: 'ok' }])
  })

  it('records nothing on a development server', async () => {
    const { tool } = await register()
    expect((await use(tool.clientId, LOCAL)).status).toBe(200)
    expect([rows(), listReads, savedRow()]).toEqual([[], 0, undefined])
  })

  it('works before migration 114: tools are answered, and the route still compares the lists', async () => {
    setUp({ withoutToolWatchMigration: true })
    const { tool } = await register()
    served = () => json({ kit: '1.4.0', calls: { [CONTEXT]: 7 } })
    expect((await use(tool.clientId)).status).toBe(200)
    const data = await watch()
    expect(data.recording).toBe(false)
    expect(data.tools[0]).toMatchObject({ state: 'would_stop', savedList: null, recorded: [] })
  })

  it('removes the rows with the registration', async () => {
    const { tool } = await register()
    await use(tool.clientId)
    expect((await call('u-admin', 'DELETE', `/v1/tools/registrations/${tool.id}`)).status).toBe(200)
    expect([rows(), savedRow()]).toEqual([[], undefined])
  })

  it('opens the route to a super admin only, and to no tool', async () => {
    const { tool } = await register()
    expect((await call('u-sam', 'GET', '/v1/tools/call-watch')).status).toBe(403)
    expect((await call('u-sam', 'GET', '/v1/tools/call-watch', { tool: tool.clientId })).status).toBe(403)
  })
})
