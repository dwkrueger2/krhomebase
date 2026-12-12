// file: apps/ai-connector/src/connector.test.ts
/**
 * Tests for `krhomebase-ai-connector` (repository patch 159): the pages, the skill files, the MCP server and the
 * ChatGPT Actions, with a stand-in for the `API` binding that records what reached it.
 * Run: `pnpm --dir apps/ai-connector run test`.
 */

import { AI_CONNECTOR_GATEWAY, AI_CONNECTOR_SKILL, AI_CONNECTOR_SKILL_VERSION } from '@krhomebase/contracts'
import { describe, expect, it } from 'vitest'
import { CONNECTOR_TRACK, handleConnectorRequest } from './connector.ts'
import type { ConnectorEnv, RateLimiter } from './forward.ts'
import { crc32, SKILL_FOLDER, storedZip } from './skill.ts'

const ORIGIN = 'https://ai.krhomebase.com'
const KEY = `krai_${'a'.repeat(43)}`

interface Seen {
  method: string
  path: string
  headers: Headers
  body: unknown
}

/** A stand-in API: answers each path with the reply given, and records the requests. */
function fakeEnv(replies: Record<string, { status: number; body: unknown }>, limiter?: RateLimiter) {
  const seen: Seen[] = []
  const env: ConnectorEnv = {
    API: {
      fetch: async (input: RequestInfo | URL, init?: RequestInit) => {
        const request = new Request(input as RequestInfo, init)
        const url = new URL(request.url)
        const text = request.method === 'GET' ? '' : await request.text()
        seen.push({ method: request.method, path: `${url.pathname}${url.search}`, headers: request.headers, body: text ? JSON.parse(text) : undefined })
        const reply = replies[url.pathname] ?? { status: 404, body: { ok: false, error: { code: 'NOT_FOUND', message: 'No.' }, requestId: 'r' } }
        return new Response(JSON.stringify(reply.body), { status: reply.status, headers: { 'content-type': 'application/json', 'set-cookie': 'kr_session=x' } })
      },
    } as unknown as Fetcher,
    AI_RATE_LIMITER: limiter,
  }
  return { env, seen }
}

const call = (env: ConnectorEnv, method: string, path: string, body?: unknown, headers: Record<string, string> = {}) =>
  handleConnectorRequest(new Request(`${ORIGIN}${path}`, { method, headers: { 'content-type': 'application/json', ...headers }, body: body === undefined ? undefined : JSON.stringify(body) }), env)

const rpc = (env: ConnectorEnv, method: string, params?: unknown) =>
  call(env, 'POST', '/mcp', { jsonrpc: '2.0', id: 1, method, ...(params === undefined ? {} : { params }) }, { authorization: `Bearer ${KEY}` })

const ENTRY = { client: '107', type: 'Notes', subject: 'Call about the deed', note: 'Ann called about the deed.', requestKey: 'req-2026-12-10-abc' }
const ENTRY_DONE = { status: 201, body: { ok: true, data: { wsid: 'ABC1234', created: true, clientNumber: '107', clientName: 'Ann Client', matterNumber: '107.0', label: 'AI · Dan\'s GPT' }, requestId: 'r' } }

describe('links and the skill version (docs/25)', () => {
  it('passes the links on, and tells the API the version of a downloaded skill only', async () => {
    const { env, seen } = fakeEnv({ '/v1/ai/workstream-entries': ENTRY_DONE })
    const body = { ...ENTRY, links: [{ address: 'https://example.com/', label: 'Deed' }] }
    await call(env, 'POST', '/actions/workstream-entries', body, { authorization: `Bearer ${KEY}`, 'user-agent': 'krhomebase-skill/1.0.0' })
    await call(env, 'POST', '/actions/workstream-entries', body, { authorization: `Bearer ${KEY}`, 'user-agent': 'ChatGPT-User', 'x-kr-skill-version': '0.0.1' })
    expect(seen[0]?.body).toEqual(body)
    expect(seen.map((one) => one.headers.get('x-kr-skill-version'))).toEqual(['1.0.0', null])
  })

  it('says what called: the skill, MCP or Actions, never what the caller claims', async () => {
    const { env, seen } = fakeEnv({ '/v1/ai/connector': { status: 200, body: { ok: true, data: {}, requestId: 'r' } } })
    const bearer = { authorization: `Bearer ${KEY}` }
    await call(env, 'GET', '/actions/whoami', undefined, { ...bearer, 'user-agent': 'krhomebase-skill/1.1.1' })
    await call(env, 'GET', '/actions/whoami', undefined, { ...bearer, 'user-agent': 'ChatGPT-User', 'x-kr-ai-app': 'skill' })
    await rpc(env, 'tools/call', { name: 'whoami' })
    expect(seen.map((one) => one.headers.get('x-kr-ai-app'))).toEqual(['skill', 'actions', 'mcp'])
  })

  it('describes the links to Claude and ChatGPT', async () => {
    const { env } = fakeEnv({})
    const listed = (await (await rpc(env, 'tools/list')).json()) as { result: { tools: { name: string; inputSchema: { properties: Record<string, unknown> } }[] } }
    expect(listed.result.tools.find((tool) => tool.name === 'log_workstream_entry')?.inputSchema.properties).toHaveProperty('links')
    expect(await (await call(env, 'GET', '/openapi.json')).text()).toContain('"links"')
    expect(AI_CONNECTOR_SKILL).toContain('AI_LINK_NOT_ALLOWED')
  })
})

describe('pages and files', () => {
  it('serves the setup page with the steps for this address and no script', async () => {
    const { env } = fakeEnv({})
    for (const path of ['/', '/connector', '/connector/']) {
      const reply = await call(env, 'GET', path)
      const html = await reply.text()
      expect(reply.status, path).toBe(200)
      expect(html).toContain(`claude mcp add --transport http krhomebase ${ORIGIN}/mcp`)
      expect(html).toContain(`${ORIGIN}/openapi.json`)
      expect(html).toContain('Download Claude skill')
      expect(html).toContain('<code>ai.krhomebase.com</code>')
      expect(html).not.toContain('mcp-remote')
      expect(html).not.toContain('<script')
    }
  })

  it('reports the API track on the health route', async () => {
    const reply = await call(fakeEnv({}).env, 'GET', '/health-check')
    const body = (await reply.json()) as { status: string; version: string; meta: { track: string; patchNum: string } }
    expect(body.status).toBe('ok')
    expect(body.version).toBe(CONNECTOR_TRACK.version)
    expect(body.meta.track).toBe('api')
    expect(body.meta.patchNum).toBe(CONNECTOR_TRACK.patchNum)
  })

  it('serves the skill as text and as a ZIP holding its folder', async () => {
    const { env } = fakeEnv({})
    for (const path of ['/skill', '/skills', '/skill.md']) expect(await (await call(env, 'GET', path)).text(), path).toBe(AI_CONNECTOR_SKILL)
    const zip = new Uint8Array(await (await call(env, 'GET', '/skill.zip')).arrayBuffer())
    expect([...zip.slice(0, 4)]).toEqual([0x50, 0x4b, 0x03, 0x04])
    expect(new TextDecoder().decode(zip)).toContain(`${SKILL_FOLDER}/SKILL.md`)
    expect(new TextDecoder().decode(zip)).toContain(`skill version ${AI_CONNECTOR_SKILL_VERSION}`)
  })

  it('writes the standard CRC-32 and the same ZIP every time', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926)
    const files = [{ path: 'a/b.txt', bytes: new TextEncoder().encode('hello') }]
    expect(storedZip(files)).toEqual(storedZip(files))
  })

  it('answers 404 for anything else and 405 for GET /mcp, without calling the API', async () => {
    const { env, seen } = fakeEnv({})
    expect((await call(env, 'GET', '/v1/ai/connector')).status).toBe(404)
    expect((await call(env, 'GET', '/mcp')).status).toBe(405)
    expect(seen).toHaveLength(0)
  })
})

describe('MCP', () => {
  it('refuses a call without a Bearer key', async () => {
    const { env, seen } = fakeEnv({})
    const reply = await call(env, 'POST', '/mcp', { jsonrpc: '2.0', id: 1, method: 'initialize' })
    expect(reply.status).toBe(401)
    expect(reply.headers.get('www-authenticate')).toContain('Bearer')
    expect(seen).toHaveLength(0)
  })

  it('initializes with the skill as instructions and the version asked for', async () => {
    const reply = await rpc(fakeEnv({}).env, 'initialize', { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 't', version: '1' } })
    const body = (await reply.json()) as { result: { protocolVersion: string; instructions: string; capabilities: Record<string, unknown> } }
    expect(body.result.protocolVersion).toBe('2025-03-26')
    expect(body.result.instructions).toContain('find_client')
    expect(body.result.instructions).not.toContain('name: krhomebase-workstream')
    expect(Object.keys(body.result.capabilities)).toEqual(['tools', 'prompts'])
  })

  it('answers a notification with 202 and nothing else', async () => {
    const reply = await call(fakeEnv({}).env, 'POST', '/mcp', { jsonrpc: '2.0', method: 'notifications/initialized' }, { authorization: `Bearer ${KEY}` })
    expect(reply.status).toBe(202)
    expect(await reply.text()).toBe('')
  })

  it('lists the three tools with the contracts\' input shapes', async () => {
    const body = (await (await rpc(fakeEnv({}).env, 'tools/list')).json()) as { result: { tools: { name: string; inputSchema: { properties: Record<string, unknown>; required?: string[] } }[] } }
    expect(body.result.tools.map((tool) => tool.name)).toEqual(['find_client', 'log_workstream_entry', 'whoami'])
    const log = body.result.tools.find((tool) => tool.name === 'log_workstream_entry')!
    expect(Object.keys(log.inputSchema.properties)).toEqual(expect.arrayContaining(['client', 'type', 'subject', 'note', 'requestKey']))
    expect(log.inputSchema.required).toEqual(expect.arrayContaining(['client', 'type', 'subject', 'note', 'requestKey']))
  })

  it('forwards a tool call with the key and the connector mark, and never a cookie back', async () => {
    const { env, seen } = fakeEnv({ '/v1/ai/workstream-entries': ENTRY_DONE })
    const reply = await rpc(env, 'tools/call', { name: 'log_workstream_entry', arguments: ENTRY })
    const body = (await reply.json()) as { result: { isError: boolean; structuredContent: { wsid: string } } }
    expect(body.result.isError).toBe(false)
    expect(body.result.structuredContent.wsid).toBe('ABC1234')
    expect(reply.headers.get('set-cookie')).toBeNull()
    expect(seen[0]!.method).toBe('POST')
    expect(seen[0]!.path).toBe('/v1/ai/workstream-entries')
    expect(seen[0]!.headers.get('authorization')).toBe(`Bearer ${KEY}`)
    expect(seen[0]!.headers.get('x-kr-gateway')).toBe(AI_CONNECTOR_GATEWAY)
    expect(seen[0]!.headers.get('cookie')).toBeNull()
    expect(seen[0]!.body).toEqual(ENTRY)
  })

  it('turns a refusal into a tool error with its code and sentence', async () => {
    const { env } = fakeEnv({ '/v1/ai/clients': { status: 403, body: { ok: false, error: { code: 'AI_KEY_OWNER_SIGNED_OUT', message: 'Sign in to KR Homebase first.' }, requestId: 'r' } } })
    const body = (await (await rpc(env, 'tools/call', { name: 'find_client', arguments: { q: 'Ann' } })).json()) as { result: { isError: boolean; content: { text: string }[] } }
    expect(body.result.isError).toBe(true)
    expect(body.result.content[0]!.text).toBe('AI_KEY_OWNER_SIGNED_OUT: Sign in to KR Homebase first.')
  })

  it('refuses an unknown tool and an unknown method', async () => {
    const { env, seen } = fakeEnv({})
    expect(((await (await rpc(env, 'tools/call', { name: 'delete_everything' })).json()) as { error: { code: number } }).error.code).toBe(-32602)
    expect(((await (await rpc(env, 'resources/list')).json()) as { error: { code: number } }).error.code).toBe(-32601)
    expect(seen).toHaveLength(0)
  })

  it('gives the skill as a prompt', async () => {
    const body = (await (await rpc(fakeEnv({}).env, 'prompts/get', { name: 'krhomebase-workstream' })).json()) as { result: { messages: { content: { text: string } }[] } }
    expect(body.result.messages[0]!.content.text).toContain('log_workstream_entry')
  })

  it('stops a caller over the rate before the API is called', async () => {
    const { env, seen } = fakeEnv({}, { limit: async () => ({ success: false }) })
    const reply = await rpc(env, 'tools/list')
    expect(reply.status).toBe(429)
    expect(seen).toHaveLength(0)
  })
})

describe('ChatGPT Actions', () => {
  it('describes the three actions with Bearer sign-in at this address', async () => {
    const doc = (await (await call(fakeEnv({}).env, 'GET', '/openapi.json')).json()) as { servers: { url: string }[]; paths: Record<string, Record<string, { operationId: string }>>; components: { securitySchemes: Record<string, { scheme: string }> } }
    expect(doc.servers[0]!.url).toBe(ORIGIN)
    expect(doc.paths['/actions/whoami']!.get!.operationId).toBe('whoami')
    expect(doc.paths['/actions/clients']!.get!.operationId).toBe('find_client')
    expect(doc.paths['/actions/workstream-entries']!.post!.operationId).toBe('log_workstream_entry')
    expect(doc.components.securitySchemes.krAiKey!.scheme).toBe('bearer')
  })

  it('forwards a search and an entry, passing the API\'s status and envelope back', async () => {
    const { env, seen } = fakeEnv({ '/v1/ai/clients': { status: 200, body: { ok: true, data: { matches: [] }, requestId: 'r' } }, '/v1/ai/workstream-entries': ENTRY_DONE })
    const found = await call(env, 'GET', '/actions/clients?q=Ann%20Client', undefined, { authorization: `Bearer ${KEY}` })
    expect(found.status).toBe(200)
    expect(seen[0]!.path).toBe('/v1/ai/clients?q=Ann%20Client')
    const added = await call(env, 'POST', '/actions/workstream-entries', ENTRY, { authorization: `Bearer ${KEY}` })
    expect(added.status).toBe(201)
    expect(((await added.json()) as { data: { wsid: string } }).data.wsid).toBe('ABC1234')
  })

  it('refuses the wrong method and a body that is not JSON', async () => {
    const { env, seen } = fakeEnv({})
    expect((await call(env, 'GET', '/actions/workstream-entries')).status).toBe(405)
    const bad = await handleConnectorRequest(new Request(`${ORIGIN}/actions/workstream-entries`, { method: 'POST', body: 'not json' }), env)
    expect(bad.status).toBe(400)
    expect(seen).toHaveLength(0)
  })
})
